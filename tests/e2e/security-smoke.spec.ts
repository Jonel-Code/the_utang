import { Transaction } from "#/models/index.ts";
import { expect, test } from "./fixtures.ts";
import { gotoHydrated } from "./robots/hydration.ts";

test.describe("Security Smoke E2E", () => {
	test("unauthenticated visits to /app and /app/peers redirect to /login with redirect query", async ({
		alice,
	}) => {
		await alice.auth.expectRedirectToLogin("/app");
		expect(alice.page.url()).toContain("redirect=");

		await alice.auth.expectRedirectToLogin("/app/peers");
		expect(alice.page.url()).toContain("redirect=");
	});

	test("legacy ?as=<otherUserId> query param is ignored and cross-user slips are completely isolated", async ({
		alice,
		bob,
		request,
		createUserContext,
		seedUser,
		connectPeers,
	}) => {
		const aliceUser = await seedUser({
			name: "Alice Rivera",
			handle: "alice",
			email: "alice@example.test",
			password: "Password123!",
		});
		const bobUser = await seedUser({
			name: "Bob Chen",
			handle: "bob",
			email: "bob@example.test",
			password: "Password123!",
		});
		const charlieUser = await seedUser({
			name: "Charlie Park",
			handle: "charlie",
			email: "charlie@example.test",
			password: "Password123!",
		});

		// Connect ONLY Bob and Charlie (Alice is unconnected)
		await connectPeers(bobUser.id, charlieUser.id);

		const charlie = await createUserContext();
		await Promise.all([
			alice.auth.login({
				identifier: aliceUser.email,
				password: aliceUser.password,
			}),
			bob.auth.login({
				identifier: bobUser.email,
				password: bobUser.password,
			}),
			charlie.auth.login({
				identifier: charlieUser.email,
				password: charlieUser.password,
			}),
		]);

		// Bob creates a private slip with Charlie
		await bob.ledger.createSlip({
			type: "credit",
			friend: "Charlie Park",
			amount: 75,
			note: "Private Bob Charlie tab",
		});

		// Alice tries to impersonate Bob via legacy ?as=<bobId>
		await gotoHydrated(alice.page, `/app?as=${bobUser.id}`);
		await expect(
			alice.page.getByRole("heading", { name: "With friends" }),
		).toBeVisible();
		await alice.auth.expectSignedInAs("alice");
		await expect(alice.page.getByText("Private Bob Charlie tab")).toBeHidden();
		await alice.ledger.expectTotals({ credits: 0, borrowed: 0, net: 0 });

		// Alice has 0 connected peers and cannot select Bob or Charlie in NewEntryDialog
		await alice.ledger.openNewSlipDialog();
		const dialog = alice.ledger.newSlipDialog();
		await expect(
			dialog.getByRole("button", { name: "Connect a friend first" }),
		).toBeVisible();
		await expect(dialog.getByText(/bob chen/i)).toBeHidden();
		await expect(dialog.getByText(/charlie park/i)).toBeHidden();
		await dialog.getByRole("button", { name: "Close dialog" }).click();

		// Unauthenticated HTTP request to /app must never expose private ledger data
		const anonRes = await request.get("/app", { maxRedirects: 0 });
		const anonBody = await anonRes.text();
		expect(anonBody).not.toContain("Private Bob Charlie tab");

		// Capture Charlie's real POST request to approveLedgerRequestFn
		await charlie.ledger.reloadApp();
		await expect(
			charlie.page.getByText("Private Bob Charlie tab"),
		).toBeVisible();

		const firstSlip = await Transaction.where(
			"note",
			"Private Bob Charlie tab",
		).first();
		expect(firstSlip).not.toBeNull();

		const serverFnRequestPromise = charlie.page.waitForRequest(
			(req) =>
				req.method() === "POST" &&
				req.url().includes("/_serverFn/") &&
				(req.postData() ?? "").includes(firstSlip?.id ?? "__missing__"),
		);
		await charlie.ledger.approveRequest("Private Bob Charlie tab");
		const capturedReq = await serverFnRequestPromise;
		const postBody = capturedReq.postData() ?? "{}";
		const replayHeaders: Record<string, string> = {};
		for (const [key, value] of Object.entries(capturedReq.headers())) {
			const lower = key.toLowerCase();
			if (
				lower === "content-type" ||
				lower === "origin" ||
				lower === "referer" ||
				lower === "accept" ||
				lower.startsWith("x-tsr-")
			) {
				replayHeaders[key] = value;
			}
		}

		// 1. Unauthenticated replay of approveLedgerRequestFn must return 401
		const unauthReplay = await request.post(capturedReq.url(), {
			headers: replayHeaders,
			data: postBody,
		});
		expect(unauthReplay.status()).toBe(401);

		// 2. Bob creates a second STILL-PENDING slip with Charlie; Alice attempts to approve it via HTTP replay
		await bob.ledger.createSlip({
			type: "credit",
			friend: "Charlie Park",
			amount: 40,
			note: "Pending Bob Charlie tab",
		});
		const secondSlip = await Transaction.where(
			"note",
			"Pending Bob Charlie tab",
		).first();
		expect(secondSlip).not.toBeNull();

		if (firstSlip && secondSlip) {
			const forgedBody = postBody.replaceAll(firstSlip.id, secondSlip.id);
			const aliceReplay = await alice.context.request.post(capturedReq.url(), {
				headers: replayHeaders,
				data: forgedBody,
			});
			expect(aliceReplay.ok()).toBe(false);

			// Verify Bob -> Charlie's pending slip remains untouched in Postgres
			const refreshed = await Transaction.find(secondSlip.id);
			expect(refreshed?.status).toBe("pending");
		}
	});
});
