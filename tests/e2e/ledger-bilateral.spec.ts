import { expect, test } from "./fixtures.ts";

test.describe("Bilateral Ledger Lifecycle E2E", () => {
	test("full 2-context cycle: lend -> approve -> partial repay (borrower & lender) -> counter-lend FIFO consolidation to $0", async ({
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

		// Sign both users into their isolated contexts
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

		// 1. Alice lends $100 to Bob ("Cabin deposit")
		await alice.ledger.createSlip({
			type: "credit",
			friend: "Bob Chen",
			amount: 100,
			note: "Cabin deposit",
		});
		await expect(alice.page.getByText("Cabin deposit")).toBeVisible();
		await expect(
			alice.page.getByText("Waiting", { exact: true }),
		).toBeVisible();

		// 2. Bob approves -> mirrored totals (+$100 for Alice, -$100 for Bob)
		await bob.ledger.reloadApp();
		await bob.ledger.approveRequest("Cabin deposit");
		await bob.ledger.expectTotals({ credits: 0, borrowed: 100, net: -100 });

		await alice.ledger.reloadApp();
		await alice.ledger.expectTotals({ credits: 100, borrowed: 0, net: 100 });

		// 3. Bob sends $40 repayment -> Alice sees pending projection ($60 left once accepted)
		await bob.ledger.recordPartialPayment(
			"Cabin deposit",
			40,
			"Venmo part one",
		);
		await expect(bob.page.getByText(/pending/i).first()).toBeVisible();

		await alice.ledger.reloadApp();
		await expect(alice.page.getByText(/\$40 pending/i).first()).toBeVisible();
		await expect(alice.page.getByText(/\$60 left/i).first()).toBeVisible();

		// 4. Alice approves Bob's $40 repayment -> confirmed balance drops to $60
		await alice.ledger.approveRequest("Venmo part one");
		await alice.ledger.expectTotals({ credits: 60, borrowed: 0, net: 60 });

		// 5. Alice marks $20 received directly -> immediately settles to $40 remaining
		await alice.ledger.recordPartialPayment(
			"Cabin deposit",
			20,
			"Cash at lunch",
		);
		await alice.ledger.expectTotals({ credits: 40, borrowed: 0, net: 40 });

		// 6. Bob counter-lends $40 to Alice ("Concert tickets") -> Alice approves -> FIFO consolidates both to $0
		await bob.ledger.reloadApp();
		await bob.ledger.expectTotals({ credits: 0, borrowed: 40, net: -40 });
		await bob.ledger.createSlip({
			type: "credit",
			friend: "Alice Rivera",
			amount: 40,
			note: "Concert tickets",
		});

		await alice.ledger.reloadApp();
		await alice.ledger.approveRequest("Concert tickets");
		await expect(
			alice.page.getByText(/\$40 consolidated/i).first(),
		).toBeVisible();
		await alice.ledger.expectTotals({ credits: 0, borrowed: 0, net: 0 });
		await alice.ledger.expectHistoryStatus("Cabin deposit", /all even/i);
		await alice.ledger.expectHistoryStatus("Concert tickets", /all even/i);

		await bob.ledger.reloadApp();
		await bob.ledger.expectTotals({ credits: 0, borrowed: 0, net: 0 });
	});
});
