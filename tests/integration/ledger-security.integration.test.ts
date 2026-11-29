import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ServiceError } from "#/server/errors.ts";
import { ledgerService } from "#/server/services/ledger.service.ts";
import { peerService } from "#/server/services/peer.service.ts";
import {
	connectTestPeers,
	createTestUser,
	migrateTestDb,
	resetTestDb,
	teardownTestDb,
} from "../helpers/db.ts";

async function expectServiceError(
	promise: Promise<unknown>,
	expectedCode: ServiceError["code"],
	expectedStatus?: number,
): Promise<ServiceError> {
	try {
		await promise;
		throw new Error(`Expected ServiceError(${expectedCode}) but resolved.`);
	} catch (err) {
		expect(err).toBeInstanceOf(ServiceError);
		const serviceErr = err as ServiceError;
		expect(serviceErr.code).toBe(expectedCode);
		if (expectedStatus !== undefined) {
			expect(serviceErr.status).toBe(expectedStatus);
		}
		return serviceErr;
	}
}

describe("ledgerService security & bilateral FIFO consolidation (integration)", () => {
	beforeAll(async () => {
		await migrateTestDb();
	});

	beforeEach(async () => {
		await resetTestDb();
	});

	afterAll(() => {
		teardownTestDb();
	});

	it("enforces connected-peer authorization on createRequest (403 for non-peer, pending, or blocked)", async () => {
		const alice = await createTestUser({ name: "Alice", handle: "alice" });
		const stranger = await createTestUser({
			name: "Stranger",
			handle: "stranger",
		});
		const pendingPeer = await createTestUser({
			name: "Pending",
			handle: "pendingpeer",
		});
		const blockedPeer = await createTestUser({
			name: "Blocked",
			handle: "blockedpeer",
		});

		await peerService.sendPeerRequest(alice.id, pendingPeer.id);
		await peerService.blockPeer(alice.id, blockedPeer.id);

		await expectServiceError(
			ledgerService.createRequest({
				fromUserId: alice.id,
				toUserId: stranger.id,
				type: "credit",
				amount: 25,
				note: "Unconnected attempt",
			}),
			"FORBIDDEN",
			403,
		);

		await expectServiceError(
			ledgerService.createRequest({
				fromUserId: alice.id,
				toUserId: pendingPeer.id,
				type: "credit",
				amount: 25,
				note: "Pending peer attempt",
			}),
			"FORBIDDEN",
			403,
		);

		await expectServiceError(
			ledgerService.createRequest({
				fromUserId: alice.id,
				toUserId: blockedPeer.id,
				type: "credit",
				amount: 25,
				note: "Blocked peer attempt",
			}),
			"FORBIDDEN",
			403,
		);
	});

	it("enforces strict participant-only authorization on approve, decline, cancel, and partial payment", async () => {
		const alice = await createTestUser({ name: "Alice", handle: "alice" });
		const bob = await createTestUser({ name: "Bob", handle: "bob" });
		const mallory = await createTestUser({
			name: "Mallory",
			handle: "mallory",
		});

		await connectTestPeers(alice.id, bob.id);
		await connectTestPeers(alice.id, mallory.id);

		const created = await ledgerService.createRequest({
			fromUserId: alice.id,
			toUserId: bob.id,
			type: "credit",
			amount: 100,
			note: "Shared cabin",
		});
		const txId = created.transaction.id;

		// Sender cannot approve or decline own slip; third party cannot approve/decline/cancel
		await expectServiceError(
			ledgerService.approveRequest(txId, alice.id),
			"FORBIDDEN",
			403,
		);
		await expectServiceError(
			ledgerService.declineRequest(txId, alice.id),
			"FORBIDDEN",
			403,
		);
		await expectServiceError(
			ledgerService.approveRequest(txId, mallory.id),
			"FORBIDDEN",
			403,
		);
		await expectServiceError(
			ledgerService.declineRequest(txId, mallory.id),
			"FORBIDDEN",
			403,
		);
		await expectServiceError(
			ledgerService.cancelRequest(txId, bob.id),
			"FORBIDDEN",
			403,
		);
		await expectServiceError(
			ledgerService.cancelRequest(txId, mallory.id),
			"FORBIDDEN",
			403,
		);

		// Bob approves -> now Mallory cannot record partial payment
		await ledgerService.approveRequest(txId, bob.id);
		await expectServiceError(
			ledgerService.recordPartialPayment({
				transactionId: txId,
				actorUserId: mallory.id,
				amount: 20,
				note: "Unauthorized payment",
			}),
			"FORBIDDEN",
			403,
		);
	});

	it("returns only accepted peers in getOverview and preserves historical counterparty metadata without emails", async () => {
		const alice = await createTestUser({ name: "Alice", handle: "alice" });
		const bob = await createTestUser({ name: "Bob", handle: "bob" });
		const charlie = await createTestUser({
			name: "Charlie",
			handle: "charlie",
		});
		const incoming = await createTestUser({
			name: "Incoming Friend",
			handle: "incoming",
		});

		await connectTestPeers(alice.id, bob.id);
		await peerService.sendPeerRequest(incoming.id, alice.id);

		// Create & confirm a tab with Bob, then remove Bob as a peer
		const slip = await ledgerService.createRequest({
			fromUserId: alice.id,
			toUserId: bob.id,
			type: "credit",
			amount: 60,
			note: "Historical dinner",
		});
		await ledgerService.approveRequest(slip.transaction.id, bob.id);
		await peerService.removePeer(alice.id, bob.id);
		await connectTestPeers(alice.id, charlie.id);

		const overview = await ledgerService.getOverview(alice.id);

		// Only accepted peer Charlie appears in users picker (never Bob, Stranger, or Incoming)
		expect(overview.users.map((u) => u.id)).toEqual([charlie.id]);
		expect(overview.pendingPeerRequestCount).toBe(1);
		for (const u of overview.users) {
			expect("email" in u).toBe(false);
		}

		// Historical entry with removed Bob still resolves Bob's name and handle
		const historical = overview.history.find(
			(h) => h.note === "Historical dinner",
		);
		expect(historical).toBeDefined();
		expect(historical?.counterpartyName).toBe("Bob");
		expect(historical?.counterpartyHandle).toBe("bob");
	});

	it("executes full bilateral partial repayments and FIFO consolidation end-to-end against Postgres", async () => {
		const alice = await createTestUser({ name: "Alice", handle: "alice" });
		const bob = await createTestUser({ name: "Bob", handle: "bob" });
		await connectTestPeers(alice.id, bob.id);

		// 1. Alice lends $100 to Bob -> Bob approves
		const loan = await ledgerService.createRequest({
			fromUserId: alice.id,
			toUserId: bob.id,
			type: "credit",
			amount: 100,
			note: "Cabin deposit",
		});
		const approvedLoan = await ledgerService.approveRequest(
			loan.transaction.id,
			bob.id,
		);
		expect(approvedLoan.overview.totalCredits).toBe(0);
		expect(approvedLoan.overview.totalBorrowed).toBe(100);
		expect(approvedLoan.overview.netBalance).toBe(-100);

		const aliceAfterLoan = await ledgerService.getOverview(alice.id);
		expect(aliceAfterLoan.totalCredits).toBe(100);
		expect(aliceAfterLoan.totalBorrowed).toBe(0);
		expect(aliceAfterLoan.netBalance).toBe(100);

		// 2. Bob sends $40 partial repayment (pending until Alice confirms)
		const bobRepay = await ledgerService.recordPartialPayment({
			transactionId: loan.transaction.id,
			actorUserId: bob.id,
			amount: 40,
			note: "Venmo chunk 1",
		});
		expect(bobRepay.mode).toBe("pending_confirmation");

		const aliceWithPending = await ledgerService.getOverview(alice.id);
		expect(aliceWithPending.openLoans[0]?.remainingAmount).toBe(100);
		expect(aliceWithPending.openLoans[0]?.pendingAmount).toBe(40);
		expect(aliceWithPending.openLoans[0]?.projectedRemainingAmount).toBe(60);

		// 3. Alice approves Bob's $40 repayment -> confirmed balance drops to $60
		const approvedRepay = await ledgerService.approveRequest(
			bobRepay.transaction.id,
			alice.id,
		);
		expect(approvedRepay.overview.totalCredits).toBe(60);
		expect(approvedRepay.overview.netBalance).toBe(60);

		// 4. Alice (lender) marks $20 received -> settles immediately to $40 remaining
		const lenderRecorded = await ledgerService.recordPartialPayment({
			transactionId: loan.transaction.id,
			actorUserId: alice.id,
			amount: 20,
			note: "Cash",
		});
		expect(lenderRecorded.mode).toBe("settled");
		expect(lenderRecorded.overview.totalCredits).toBe(40);
		expect(lenderRecorded.overview.netBalance).toBe(40);

		// 5. Bob counter-lends $40 to Alice -> Alice approves -> FIFO offsets both to $0!
		const counterLoan = await ledgerService.createRequest({
			fromUserId: bob.id,
			toUserId: alice.id,
			type: "credit",
			amount: 40,
			note: "Concert tickets",
		});
		const consolidated = await ledgerService.approveRequest(
			counterLoan.transaction.id,
			alice.id,
		);
		expect(consolidated.consolidatedAmount).toBe(40);
		expect(consolidated.overview.totalCredits).toBe(0);
		expect(consolidated.overview.totalBorrowed).toBe(0);
		expect(consolidated.overview.netBalance).toBe(0);
		expect(consolidated.overview.openLoans).toHaveLength(0);

		const bobFinal = await ledgerService.getOverview(bob.id);
		expect(bobFinal.totalCredits).toBe(0);
		expect(bobFinal.totalBorrowed).toBe(0);
		expect(bobFinal.netBalance).toBe(0);
		expect(bobFinal.openLoans).toHaveLength(0);
	});
});
