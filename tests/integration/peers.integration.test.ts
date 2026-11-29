import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Contract, PeerConnection, Transaction } from "#/models/index.ts";
import { ServiceError } from "#/server/errors.ts";
import { ledgerService } from "#/server/services/ledger.service.ts";
import { canonicalPair, peerService } from "#/server/services/peer.service.ts";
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

describe("peerService (integration)", () => {
	beforeAll(async () => {
		await migrateTestDb();
	});

	beforeEach(async () => {
		await resetTestDb();
	});

	afterAll(() => {
		teardownTestDb();
	});

	it("enforces canonical pair uniqueness and supports send, accept, decline, cancel, and re-open", async () => {
		const alice = await createTestUser({ name: "Alice", handle: "alice" });
		const bob = await createTestUser({ name: "Bob", handle: "bob" });
		const charlie = await createTestUser({
			name: "Charlie",
			handle: "charlie",
		});

		// Self-request rejected
		await expectServiceError(
			peerService.sendPeerRequest(alice.id, alice.handle),
			"VALIDATION",
			400,
		);

		// Alice sends request to Bob
		const sent = await peerService.sendPeerRequest(alice.id, "@bob");
		expect(sent.autoAccepted).toBe(false);
		expect(sent.connection.status).toBe("pending");
		const expectedPair = canonicalPair(alice.id, bob.id);
		expect(sent.connection.userLowId).toBe(expectedPair.userLowId);
		expect(sent.connection.userHighId).toBe(expectedPair.userHighId);

		// Duplicate outgoing request fails with CONFLICT
		await expectServiceError(
			peerService.sendPeerRequest(alice.id, bob.id),
			"CONFLICT",
			409,
		);

		// Sender cannot accept or decline own request; third party cannot accept
		await expectServiceError(
			peerService.acceptPeerRequest(alice.id, sent.connection.id),
			"FORBIDDEN",
			403,
		);
		await expectServiceError(
			peerService.declinePeerRequest(alice.id, sent.connection.id),
			"FORBIDDEN",
			403,
		);
		await expectServiceError(
			peerService.acceptPeerRequest(charlie.id, sent.connection.id),
			"FORBIDDEN",
			403,
		);
		// Recipient cannot cancel sender's request
		await expectServiceError(
			peerService.cancelPeerRequest(bob.id, sent.connection.id),
			"FORBIDDEN",
			403,
		);

		// Bob declines -> Alice can re-send -> Alice cancels
		const declined = await peerService.declinePeerRequest(
			bob.id,
			sent.connection.id,
		);
		expect(declined.status).toBe("declined");

		const reopened = await peerService.sendPeerRequest(alice.id, bob.handle);
		expect(reopened.connection.id).toBe(sent.connection.id);
		expect(reopened.connection.status).toBe("pending");

		await peerService.cancelPeerRequest(alice.id, reopened.connection.id);
		expect(await PeerConnection.find(reopened.connection.id)).toBeNull();

		// Send again and accept cleanly
		const secondReq = await peerService.sendPeerRequest(alice.id, bob.id);
		const accepted = await peerService.acceptPeerRequest(
			bob.id,
			secondReq.connection.id,
		);
		expect(accepted.status).toBe("accepted");

		const alicePeers = await peerService.listPeers(alice.id);
		expect(alicePeers.accepted.map((p) => p.peer.id)).toEqual([bob.id]);

		// Per-viewer nickname isolation
		await peerService.updatePeerNickname(alice.id, bob.id, "Roommate Bob");
		const aliceAfterNick = await peerService.listPeers(alice.id);
		const bobAfterNick = await peerService.listPeers(bob.id);
		expect(aliceAfterNick.accepted[0]?.displayName).toBe("Roommate Bob");
		expect(bobAfterNick.accepted[0]?.displayName).toBe("Alice");
	});

	it("auto-accepts when a reverse pending request already exists", async () => {
		const alice = await createTestUser({ name: "Alice", handle: "alice" });
		const bob = await createTestUser({ name: "Bob", handle: "bob" });

		const first = await peerService.sendPeerRequest(alice.id, bob.handle);
		expect(first.autoAccepted).toBe(false);
		expect(first.connection.status).toBe("pending");

		const reverse = await peerService.sendPeerRequest(bob.id, alice.handle);
		expect(reverse.autoAccepted).toBe(true);
		expect(reverse.connection.id).toBe(first.connection.id);
		expect(reverse.connection.status).toBe("accepted");

		const allRows = await PeerConnection.forUser(alice.id).get();
		expect(allRows).toHaveLength(1);
	});

	it("searches users by handle without exposing emails and hides self & blocked pairs", async () => {
		const alice = await createTestUser({
			name: "Alice",
			handle: "al_one",
			email: "alice.secret@example.test",
		});
		const alberto = await createTestUser({
			name: "Alberto",
			handle: "al_two",
			email: "alberto.secret@example.test",
		});
		const alex = await createTestUser({
			name: "Alex",
			handle: "al_three",
			email: "alex.secret@example.test",
		});
		const blockedPeer = await createTestUser({
			name: "AlBlocked",
			handle: "al_blocked",
			email: "blocked.secret@example.test",
		});

		// < 2 chars returns empty
		expect(await peerService.searchUsers(alice.id, "a")).toEqual([]);

		await peerService.sendPeerRequest(alice.id, alberto.id);
		await peerService.sendPeerRequest(alex.id, alice.id);
		await peerService.blockPeer(alice.id, blockedPeer.id);

		const results = await peerService.searchUsers(alice.id, "@al_");
		expect(results.map((r) => r.handle)).toEqual(["al_three", "al_two"]);

		const byHandle = new Map(results.map((r) => [r.handle, r]));
		expect(byHandle.get("al_two")?.relationship).toBe("pending_out");
		expect(byHandle.get("al_three")?.relationship).toBe("pending_in");

		// Privacy: no email field leaks anywhere
		for (const item of results) {
			expect("email" in item).toBe(false);
		}

		// Blocked user also cannot see blocker in search
		const reverseSearch = await peerService.searchUsers(blockedPeer.id, "al_");
		expect(reverseSearch.some((r) => r.id === alice.id)).toBe(false);
	});

	it("manages invite lifecycle: create, preview, accept, reuse failure (410), and revoke", async () => {
		const alice = await createTestUser({ name: "Alice", handle: "alice" });
		const bob = await createTestUser({ name: "Bob", handle: "bob" });
		const charlie = await createTestUser({
			name: "Charlie",
			handle: "charlie",
		});

		const created = await peerService.createPeerInvite(alice.id, {
			inviteeLabel: "Cabin crew",
			expiresInDays: 7,
		});
		expect(created.token.length).toBeGreaterThanOrEqual(32);

		const preview = await peerService.previewPeerInvite(created.token);
		expect(preview).toMatchObject({
			id: created.invite.id,
			inviterName: "Alice",
			inviterHandle: "alice",
			inviteeLabel: "Cabin crew",
			status: "pending",
			expired: false,
			canAccept: true,
		});

		// Self-accept rejected
		await expectServiceError(
			peerService.acceptPeerInvite(alice.id, created.token),
			"VALIDATION",
			400,
		);

		// Bob accepts invite -> connected immediately
		const accepted = await peerService.acceptPeerInvite(bob.id, created.token);
		expect(accepted.connection.status).toBe("accepted");
		expect(accepted.inviter.id).toBe(alice.id);

		// Reusing the same token fails with GONE (410)
		await expectServiceError(
			peerService.acceptPeerInvite(charlie.id, created.token),
			"GONE",
			410,
		);

		const previewAfterUse = await peerService.previewPeerInvite(created.token);
		expect(previewAfterUse.status).toBe("accepted");
		expect(previewAfterUse.canAccept).toBe(false);

		// Revoke flow: non-inviter forbidden, inviter succeeds, revoked token rejected (410)
		const revocable = await peerService.createPeerInvite(alice.id, {
			inviteeLabel: "Temporary link",
		});
		await expectServiceError(
			peerService.revokePeerInvite(bob.id, revocable.invite.id),
			"FORBIDDEN",
			403,
		);
		const revoked = await peerService.revokePeerInvite(
			alice.id,
			revocable.invite.id,
		);
		expect(revoked.status).toBe("revoked");

		await expectServiceError(
			peerService.acceptPeerInvite(charlie.id, revocable.token),
			"GONE",
			410,
		);
	});

	it("preserves historical ledger entries on unfriend, and cancels pending slips on block", async () => {
		const alice = await createTestUser({ name: "Alice", handle: "alice" });
		const bob = await createTestUser({ name: "Bob", handle: "bob" });
		await connectTestPeers(alice.id, bob.id);

		// Confirmed slip + pending slip between Alice and Bob
		const confirmedSlip = await ledgerService.createRequest({
			fromUserId: alice.id,
			toUserId: bob.id,
			type: "credit",
			amount: 50,
			note: "Concert tickets",
		});
		await ledgerService.approveRequest(confirmedSlip.transaction.id, bob.id);

		const pendingSlip = await ledgerService.createRequest({
			fromUserId: alice.id,
			toUserId: bob.id,
			type: "credit",
			amount: 20,
			note: "Pending coffee",
		});

		// Unfriend Alice -> Bob: connection removed, historical confirmed entry preserved
		await peerService.removePeer(alice.id, bob.id);
		const overviewAfterUnfriend = await ledgerService.getOverview(alice.id);
		expect(overviewAfterUnfriend.users).toHaveLength(0);
		expect(
			overviewAfterUnfriend.history.some(
				(entry) => entry.note === "Concert tickets",
			),
		).toBe(true);

		// Re-connect then block: pending slip + draft contract get auto-cancelled
		await connectTestPeers(alice.id, bob.id);
		const blockResult = await peerService.blockPeer(alice.id, bob.id);
		expect(blockResult.connection.status).toBe("blocked");
		expect(blockResult.cancelledTransactionCount).toBe(1);

		const cancelledTx = await Transaction.find(pendingSlip.transaction.id);
		expect(cancelledTx?.status).toBe("cancelled");
		if (pendingSlip.transaction.contractId) {
			const cancelledContract = await Contract.find(
				pendingSlip.transaction.contractId,
			);
			expect(cancelledContract?.status).toBe("cancelled");
		}

		// Blocked user cannot send new ledger slips or unblock themselves
		await expectServiceError(
			ledgerService.createRequest({
				fromUserId: bob.id,
				toUserId: alice.id,
				type: "credit",
				amount: 10,
				note: "Blocked slip",
			}),
			"FORBIDDEN",
			403,
		);
		await expectServiceError(
			peerService.unblockPeer(bob.id, alice.id),
			"FORBIDDEN",
			403,
		);

		// Blocker can unblock
		await peerService.unblockPeer(alice.id, bob.id);
		expect(await peerService.isBlockedBetween(alice.id, bob.id)).toBe(false);
	});
});
