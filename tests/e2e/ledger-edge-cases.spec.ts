import { expect, test } from "./fixtures.ts";

test.describe("Ledger Edge Cases & UX E2E", () => {
	test("cancel outgoing slip and decline incoming slip leave history clean", async ({
		alice,
		bob,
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
		await connectPeers(aliceUser.id, bobUser.id);

		await Promise.all([
			alice.auth.login({
				identifier: aliceUser.email,
				password: aliceUser.password,
			}),
			bob.auth.login({
				identifier: bobUser.email,
				password: bobUser.password,
			}),
		]);

		// Cancel outgoing slip
		await alice.ledger.createSlip({
			type: "credit",
			friend: "Bob Chen",
			amount: 15,
			note: "Accidental coffee slip",
		});
		await alice.ledger.cancelRequest("Accidental coffee slip");
		await expect(alice.page.getByText("Accidental coffee slip")).toBeHidden();

		await bob.ledger.reloadApp();
		await expect(bob.page.getByText("Accidental coffee slip")).toBeHidden();

		// Decline incoming slip
		await alice.ledger.createSlip({
			type: "credit",
			friend: "Bob Chen",
			amount: 35,
			note: "Wrong dinner amount",
		});
		await bob.ledger.reloadApp();
		await bob.ledger.declineRequest("Wrong dinner amount");
		await expect(bob.page.getByText("Wrong dinner amount")).toBeHidden();
		await bob.ledger.expectTotals({ credits: 0, borrowed: 0, net: 0 });

		await alice.ledger.reloadApp();
		await expect(alice.page.getByText("Wrong dinner amount")).toBeHidden();
		await alice.ledger.expectTotals({ credits: 0, borrowed: 0, net: 0 });
	});

	test("pending payment jump from EntryDetailDialog closes dialog and reveals pending receipt", async ({
		alice,
		bob,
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
		await connectPeers(aliceUser.id, bobUser.id);

		await Promise.all([
			alice.auth.login({
				identifier: aliceUser.email,
				password: aliceUser.password,
			}),
			bob.auth.login({
				identifier: bobUser.email,
				password: bobUser.password,
			}),
		]);

		await alice.ledger.createSlip({
			type: "credit",
			friend: "Bob Chen",
			amount: 80,
			note: "Roadtrip gas",
		});
		await bob.ledger.reloadApp();
		await bob.ledger.approveRequest("Roadtrip gas");

		await bob.ledger.recordPartialPayment("Roadtrip gas", 30, "Gas chunk one");

		await alice.ledger.reloadApp();
		await alice.ledger.openEntryDetail("Roadtrip gas");
		const dialog = alice.ledger.entryDetailDialog();
		await expect(dialog.getByText(/\$50 once accepted/i)).toBeVisible();

		// Click the pending payment jump button inside EntryDetailDialog
		await dialog.getByRole("button", { name: /gas chunk one/i }).click();

		// Dialog closes and matching pending request card is ready to review
		await expect(dialog).toBeHidden();
		await expect(
			alice.page.getByRole("button", { name: "Sounds right" }),
		).toBeVisible();
		await expect(alice.page.getByText("Gas chunk one").first()).toBeVisible();
	});

	test("dark mode toggle persists across reload and mobile viewport has no horizontal overflow", async ({
		alice,
		seedUser,
	}) => {
		const aliceUser = await seedUser({
			name: "Alice Rivera",
			handle: "alice",
			email: "alice@example.test",
			password: "Password123!",
		});
		await alice.auth.login({
			identifier: aliceUser.email,
			password: aliceUser.password,
		});

		await alice.ledger.toggleTheme("dark");
		await alice.ledger.reloadApp();
		await expect(alice.page.locator("html")).toHaveClass(/\bdark\b/);
		await expect(
			alice.page.getByRole("button", { name: "Switch to light desk" }),
		).toBeVisible();

		await alice.ledger.toggleTheme("light");
		await alice.ledger.reloadApp();
		await expect(alice.page.locator("html")).not.toHaveClass(/\bdark\b/);

		// Ensure layout fits cleanly within viewport width (desktop & mobile projects)
		const overflowPx = await alice.page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(overflowPx).toBeLessThanOrEqual(2);
	});
});
