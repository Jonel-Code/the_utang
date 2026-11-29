import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	type ConsolidatableTransaction,
	consolidatePairTransactions,
} from "./consolidation.ts";

const USER_A = { id: "user-a", name: "Alice", handle: "alice" };
const USER_B = { id: "user-b", name: "Bob", handle: "bob" };

describe("consolidatePairTransactions", () => {
	it("consolidates A lends B $200 then B lends A $100 -> B owes A $100 (symmetric)", () => {
		const txns: ConsolidatableTransaction[] = [
			{
				id: "tx-1",
				contractId: "c-1",
				fromUserId: USER_A.id,
				toUserId: USER_B.id,
				type: "credit",
				amount: 200,
				note: "Rent split",
				status: "confirmed",
				occurredAt: "2026-11-29T10:00:00Z",
			},
			{
				id: "tx-2",
				contractId: "c-2",
				fromUserId: USER_B.id,
				toUserId: USER_A.id,
				type: "credit",
				amount: 100,
				note: "Groceries",
				status: "confirmed",
				occurredAt: "2026-11-29T10:10:00Z",
			},
		];

		const fromA = consolidatePairTransactions(USER_A.id, USER_B, txns);
		assert.equal(fromA.totalCredits, 100);
		assert.equal(fromA.totalBorrowed, 0);
		assert.equal(fromA.consolidatedOffsetAmount, 100);
		assert.equal(fromA.openLoans.length, 1);
		assert.equal(fromA.openLoans[0].transactionId, "tx-1");
		assert.equal(fromA.openLoans[0].remainingAmount, 100);

		const rentEntryA = fromA.history.find((h) => h.id === "tx-1");
		const groceryEntryA = fromA.history.find((h) => h.id === "tx-2");
		assert.equal(rentEntryA?.status, "confirmed");
		assert.equal(rentEntryA?.payments?.length, 1);
		assert.equal(rentEntryA?.payments?.[0].kind, "offset");
		assert.equal(rentEntryA?.payments?.[0].amount, 100);
		assert.equal(groceryEntryA?.status, "settled");
		assert.equal(groceryEntryA?.payments?.[0].kind, "offset");

		// Strict symmetry from B's perspective
		const fromB = consolidatePairTransactions(USER_B.id, USER_A, txns);
		assert.equal(fromB.totalCredits, 0);
		assert.equal(fromB.totalBorrowed, 100);
		assert.equal(fromB.consolidatedOffsetAmount, 100);
		assert.equal(fromB.openLoans.length, 1);
		assert.equal(fromB.openLoans[0].type, "borrow");
		assert.equal(fromB.openLoans[0].remainingAmount, 100);
	});

	it("flips net direction when counter-loan exceeds prior debt (A lends $25 left, B lends $45 -> A owes $20)", () => {
		const txns: ConsolidatableTransaction[] = [
			{
				id: "cabin",
				contractId: "c-cabin",
				fromUserId: USER_A.id,
				toUserId: USER_B.id,
				type: "credit",
				amount: 100,
				note: "Weekend cabin",
				status: "confirmed",
				occurredAt: "2026-11-24T10:00:00Z",
			},
			{
				id: "pay-1",
				contractId: "c-cabin",
				fromUserId: USER_B.id,
				toUserId: USER_A.id,
				type: "repayment",
				amount: 75,
				note: "Bank transfer",
				status: "settled",
				occurredAt: "2026-11-26T10:00:00Z",
			},
			{
				id: "ramen",
				contractId: "c-ramen",
				fromUserId: USER_B.id,
				toUserId: USER_A.id,
				type: "credit",
				amount: 45,
				note: "Ramen & boba",
				status: "confirmed",
				occurredAt: "2026-11-29T10:00:00Z",
			},
		];

		const fromA = consolidatePairTransactions(USER_A.id, USER_B, txns);
		assert.equal(fromA.totalCredits, 0);
		assert.equal(fromA.totalBorrowed, 20);
		assert.equal(fromA.consolidatedOffsetAmount, 25);
		assert.equal(fromA.openLoans.length, 1);
		assert.equal(fromA.openLoans[0].transactionId, "ramen");
		assert.equal(fromA.openLoans[0].remainingAmount, 20);
		assert.equal(
			fromA.history.find((h) => h.id === "cabin")?.status,
			"settled",
		);

		const fromB = consolidatePairTransactions(USER_B.id, USER_A, txns);
		assert.equal(fromB.totalCredits, 20);
		assert.equal(fromB.totalBorrowed, 0);
	});

	it("consolidates standalone repayments FIFO across multiple open loans", () => {
		const txns: ConsolidatableTransaction[] = [
			{
				id: "l1",
				contractId: "c1",
				fromUserId: USER_A.id,
				toUserId: USER_B.id,
				type: "credit",
				amount: 60,
				note: "Dinner",
				status: "confirmed",
				occurredAt: "2026-11-20T10:00:00Z",
			},
			{
				id: "l2",
				contractId: "c2",
				fromUserId: USER_A.id,
				toUserId: USER_B.id,
				type: "credit",
				amount: 80,
				note: "Tickets",
				status: "confirmed",
				occurredAt: "2026-11-21T10:00:00Z",
			},
			{
				id: "rep-1",
				contractId: null,
				fromUserId: USER_B.id,
				toUserId: USER_A.id,
				type: "repayment",
				amount: 100,
				note: "Cash",
				status: "settled",
				occurredAt: "2026-11-22T10:00:00Z",
			},
		];

		const res = consolidatePairTransactions(USER_A.id, USER_B, txns);
		assert.equal(res.totalCredits, 40);
		assert.equal(res.totalBorrowed, 0);
		assert.equal(res.history.find((h) => h.id === "l1")?.status, "settled");
		assert.equal(res.history.find((h) => h.id === "l2")?.status, "confirmed");
		assert.equal(res.openLoans.length, 1);
		assert.equal(res.openLoans[0].remainingAmount, 40);
	});

	it("cancels exact equal opposite loans to $0", () => {
		const txns: ConsolidatableTransaction[] = [
			{
				id: "t1",
				contractId: "c1",
				fromUserId: USER_A.id,
				toUserId: USER_B.id,
				type: "credit",
				amount: 50,
				note: "Lunch",
				status: "confirmed",
				occurredAt: "2026-11-29T12:00:00Z",
			},
			{
				id: "t2",
				contractId: "c2",
				fromUserId: USER_A.id,
				toUserId: USER_B.id,
				type: "borrow",
				amount: 50,
				note: "Dinner",
				status: "confirmed",
				occurredAt: "2026-11-29T19:00:00Z",
			},
		];

		const res = consolidatePairTransactions(USER_A.id, USER_B, txns);
		assert.equal(res.totalCredits, 0);
		assert.equal(res.totalBorrowed, 0);
		assert.equal(res.openLoans.length, 0);
		assert.equal(
			res.history.every((h) => h.status === "settled"),
			true,
		);
	});

	it("includes pending/unverified repayments in borrow & credit history without altering confirmed balance", () => {
		const txns: ConsolidatableTransaction[] = [
			{
				id: "loan-1",
				contractId: "c-loan",
				fromUserId: USER_A.id,
				toUserId: USER_B.id,
				type: "credit",
				amount: 85,
				note: "Board game night",
				status: "confirmed",
				occurredAt: "2026-11-24T10:00:00Z",
			},
			{
				id: "rep-pending",
				contractId: "c-loan",
				fromUserId: USER_B.id,
				toUserId: USER_A.id,
				type: "repayment",
				amount: 25,
				note: "First chunk",
				status: "pending",
				occurredAt: "2026-11-29T10:00:00Z",
			},
		];

		// Borrower (B) view
		const fromB = consolidatePairTransactions(USER_B.id, USER_A, txns);
		assert.equal(fromB.totalBorrowed, 85); // Confirmed total unchanged
		assert.equal(fromB.openLoans[0].remainingAmount, 85);
		assert.equal(fromB.openLoans[0].pendingAmount, 25);
		assert.equal(fromB.openLoans[0].projectedRemainingAmount, 60);
		const borrowRow = fromB.history.find((h) => h.id === "loan-1");
		assert.equal(borrowRow?.status, "confirmed");
		assert.equal(borrowRow?.payments?.length, 1);
		assert.equal(borrowRow?.payments?.[0].status, "pending");
		assert.equal(borrowRow?.payments?.[0].sourceRequestId, "rep-pending");
		assert.equal(borrowRow?.payments?.[0].amount, 25);

		// Lender (A) view is strictly symmetric
		const fromA = consolidatePairTransactions(USER_A.id, USER_B, txns);
		assert.equal(fromA.totalCredits, 85);
		assert.equal(fromA.openLoans[0].pendingAmount, 25);
		assert.equal(fromA.openLoans[0].projectedRemainingAmount, 60);
	});

	it("projects pending opposite-direction counter-loan as pending offset until accepted", () => {
		const txns: ConsolidatableTransaction[] = [
			{
				id: "loan-200",
				contractId: "c-200",
				fromUserId: USER_A.id,
				toUserId: USER_B.id,
				type: "credit",
				amount: 200,
				note: "Rent split",
				status: "confirmed",
				occurredAt: "2026-11-29T10:00:00Z",
			},
			{
				id: "counter-pending-100",
				contractId: "c-100",
				fromUserId: USER_B.id,
				toUserId: USER_A.id,
				type: "credit",
				amount: 100,
				note: "Groceries",
				status: "pending",
				occurredAt: "2026-11-29T10:10:00Z",
			},
		];

		const fromB = consolidatePairTransactions(USER_B.id, USER_A, txns);
		assert.equal(fromB.totalBorrowed, 200); // Still $200 confirmed
		assert.equal(fromB.openLoans[0].pendingAmount, 100);
		assert.equal(fromB.openLoans[0].projectedRemainingAmount, 100);
		const row = fromB.history.find((h) => h.id === "loan-200");
		assert.equal(row?.payments?.[0].kind, "offset");
		assert.equal(row?.payments?.[0].status, "pending");
		assert.equal(row?.payments?.[0].amount, 100);
	});
});
