import { expect, test } from "./fixtures.ts";
import { gotoHydrated } from "./robots/hydration.ts";

test.describe("Peer Management E2E", () => {
	test("2-context handle search + request + accept connects both users for ledger slips", async ({
		alice,
		bob,
		seedUser,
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

		// Alice searches @bob in ConnectPeerDialog and sends a request
		await alice.peers.searchAndRequest("bob");

		// Bob navigates to /app/peers and accepts Alice's incoming request
		await bob.peers.navigateToPeersFromHeader();
		await bob.peers.acceptRequest("@alice");

		// Alice sees Bob in /app/peers connected list and can pick Bob in NewEntryDialog
		await alice.peers.gotoPeers();
		await expect(
			alice.peers
				.connectedPeersList()
				.locator("li")
				.filter({ hasText: "@bob" }),
		).toBeVisible();

		await alice.ledger.gotoApp();
		await alice.ledger.openNewSlipDialog();
		await expect(
			alice.ledger.newSlipDialog().getByLabel("Friend"),
		).toContainText("Bob Chen (@bob)");
	});

	test("invite link creation -> unauthenticated Charlie signs up via /invite/$token -> connects -> token reuse rejected", async ({
		alice,
		createUserContext,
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

		// Alice creates a single-use invite link
		const inviteUrl = await alice.peers.createInviteLink("Cabin friend");

		// Unauthenticated Charlie opens /invite/$token -> signs up -> redirected back to accept
		const charlie = await createUserContext();
		await gotoHydrated(charlie.page, inviteUrl);
		await expect(
			charlie.page.getByRole("heading", { name: "You're invited" }),
		).toBeVisible();
		await expect(
			charlie.page.getByText(/Alice Rivera \(@alice\) invited you/i),
		).toBeVisible();

		await charlie.page
			.getByRole("link", { name: "Create account to connect" })
			.click();
		await expect(charlie.page).toHaveURL(/\/signup\?invite=/);

		await charlie.auth.signup(
			{
				name: "Charlie Park",
				handle: "charliepark",
				email: "charlie@example.test",
				password: "Password123!",
			},
			{ navigate: false, expectDestination: /\/invite\// },
		);

		// Now authenticated on /invite/$token -> clicks "Accept & connect" -> lands on /app connected to Alice
		await charlie.page
			.getByRole("button", { name: "Accept & connect" })
			.click();
		await expect(charlie.page).toHaveURL(/\/app\/?$/);

		await charlie.peers.gotoPeers();
		await expect(
			charlie.peers
				.connectedPeersList()
				.locator("li")
				.filter({ hasText: "@alice" }),
		).toBeVisible();

		// Another user (Dave) trying to reuse the exact same invite link sees unavailable/already-used alert
		const dave = await createUserContext();
		await dave.peers.expectInviteUnavailable(inviteUrl, /already been used/i);
	});

	test("block hides peer from picker & search, and unblock restores searchability", async ({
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

		// Alice blocks Bob from /app/peers
		await alice.peers.gotoPeers();
		await alice.peers.blockPeer("@bob");

		// Bob is no longer available in Alice's NewEntryDialog
		await alice.ledger.gotoApp();
		await alice.ledger.openNewSlipDialog();
		await expect(
			alice.ledger
				.newSlipDialog()
				.getByRole("button", { name: "Connect a friend first" }),
		).toBeVisible();
		await alice.ledger
			.newSlipDialog()
			.getByRole("button", { name: "Close dialog" })
			.click();

		// Bob cannot find Alice in search while blocked
		await bob.peers.openConnectDialog();
		const bobSearchRow = await bob.peers.searchHandleInDialog("alice");
		await expect(bobSearchRow).toBeHidden();
		await bob.peers.closeConnectDialog();

		// Alice unblocks Bob -> Bob becomes searchable again
		await alice.peers.gotoPeers();
		await alice.peers.unblockPeer("@bob");

		await alice.peers.openConnectDialog();
		const aliceSearchRow = await alice.peers.searchHandleInDialog("bob");
		await expect(aliceSearchRow).toBeVisible();
		await alice.peers.closeConnectDialog();
	});

	test("remove peer preserves settled ledger history while disconnecting future slips", async ({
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

		// Create, approve, and settle a $25 tab between Alice & Bob
		await alice.ledger.createSlip({
			type: "credit",
			friend: "Bob Chen",
			amount: 25,
			note: "Pizza night history",
		});
		await bob.ledger.reloadApp();
		await bob.ledger.approveRequest("Pizza night history");

		await alice.ledger.reloadApp();
		await alice.ledger.recordPartialPayment(
			"Pizza night history",
			25,
			"Settled in cash",
		);
		await alice.ledger.expectHistoryStatus("Pizza night history", /all even/i);

		// Alice removes Bob on /app/peers
		await alice.peers.gotoPeers();
		await alice.peers.removePeer("@bob");

		// Historical settled entry remains visible on /app, while NewEntryDialog has 0 connected peers
		await alice.ledger.gotoApp();
		await expect(alice.page.getByText("Pizza night history")).toBeVisible();

		await alice.ledger.openNewSlipDialog();
		await expect(
			alice.ledger
				.newSlipDialog()
				.getByRole("button", { name: "Connect a friend first" }),
		).toBeVisible();
	});
});
