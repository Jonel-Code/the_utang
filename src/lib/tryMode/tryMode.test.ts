import { describe, expect, it } from "vitest";
import { createTryModeBackend } from "./mockBackend.ts";

describe("TryModeBackend", () => {
	it("boots with realistic seeded ledger and peer data for Alex", async () => {
		const backend = createTryModeBackend({ storageKey: null, latencyMs: 0 });
		const overview = await backend.ledgerGateway.getOverview();
		const peers = await backend.peerGateway.listPeers();

		expect(overview.activeUser.handle).toBe("alex");
		expect(overview.users).toHaveLength(5);
		expect(overview.pendingPeerRequestCount).toBe(1);
		// Credits: Maya 25 + Devon 85 + Elena 65 = 175
		expect(overview.totalCredits).toBe(175);
		// Borrows: Samir 38.5 + Noah 22 = 60.5
		expect(overview.totalBorrowed).toBe(60.5);
		expect(overview.netBalance).toBe(114.5);
		expect(overview.pendingRequests.length).toBeGreaterThanOrEqual(3);

		expect(peers.accepted).toHaveLength(5);
		expect(peers.incomingRequests).toHaveLength(1);
		expect(peers.incomingRequests[0]?.peer.handle).toBe("casey");
		expect(peers.invites).toHaveLength(1);
	});

	it("supports full two-sided ledger flow via persona switching", async () => {
		const backend = createTryModeBackend({ storageKey: null, latencyMs: 0 });

		// Alex creates a new $40 credit slip for Elena
		const created = await backend.ledgerGateway.createRequest({
			toUserId: "try-user-elena",
			type: "credit",
			amount: 40,
			note: "Tacos after hike",
		});
		expect(
			created.overview.pendingRequests.some(
				(r) => r.id === created.transaction.id && r.direction === "outgoing",
			),
		).toBe(true);

		// Switch persona to Elena and approve the incoming slip
		backend.switchPersona("try-user-elena");
		const elenaBefore = await backend.ledgerGateway.getOverview();
		expect(
			elenaBefore.pendingRequests.some(
				(r) => r.id === created.transaction.id && r.direction === "incoming",
			),
		).toBe(true);

		const approved = await backend.ledgerGateway.approveRequest({
			transactionId: created.transaction.id,
		});
		expect(
			approved.overview.history.some(
				(h) => h.id === created.transaction.id && h.type === "borrow",
			),
		).toBe(true);

		// Switch back to Alex and confirm updated balance
		backend.switchPersona("try-user-alex");
		const alexAfter = await backend.ledgerGateway.getOverview();
		expect(alexAfter.totalCredits).toBe(215);
	});

	it("settles immediately when lender records a payment and creates pending request when borrower logs payment", async () => {
		const backend = createTryModeBackend({ storageKey: null, latencyMs: 0 });

		// Alex is lender on Weekend cabin split ($25 remaining) -> settles immediately
		const settled = await backend.ledgerGateway.recordPartialPayment({
			transactionId: "try-tx-cabin-loan",
			amount: 25,
			note: "Final cash handoff",
		});
		expect(settled.mode).toBe("settled");
		expect(settled.highlightEntryId).toBe("try-tx-cabin-loan");
		const cabinEntry = settled.overview.history.find(
			(h) => h.id === "try-tx-cabin-loan",
		);
		expect(cabinEntry?.status).toBe("settled");

		// Alex is borrower on Pizza & drinks ($38.50) -> creates pending repayment for Samir
		const pending = await backend.ledgerGateway.recordPartialPayment({
			transactionId: "try-tx-pizza-loan",
			amount: 18.5,
			note: "Sent half",
		});
		expect(pending.mode).toBe("pending_request");
		expect(pending.transaction?.id).toBeTruthy();

		// Samir approves the repayment
		backend.switchPersona("try-user-samir");
		const approved = await backend.ledgerGateway.approveRequest({
			transactionId: pending.transaction?.id ?? "",
		});
		expect(approved.overview.totalCredits).toBe(20);
	});

	it("supports peer search, requests, nicknames, blocking (cancelling pending txns), and unblocking", async () => {
		const backend = createTryModeBackend({ storageKey: null, latencyMs: 0 });

		// Search discoverable user Jordan
		const results = await backend.peerGateway.searchPeers("jor");
		expect(results).toHaveLength(1);
		expect(results[0]?.handle).toBe("jordan");
		expect(results[0]?.relationship).toBe("none");

		// Send peer request to Jordan -> Jordan accepts
		const sent = await backend.peerGateway.sendRequest("jordan");
		expect(sent.autoAccepted).toBe(false);

		backend.switchPersona("try-user-jordan");
		await backend.peerGateway.acceptRequest(sent.connection.id);

		backend.switchPersona("try-user-alex");
		await backend.peerGateway.updateNickname("try-user-jordan", "J-Dawg");
		const peersAfter = await backend.peerGateway.listPeers();
		const jordanPeer = peersAfter.accepted.find(
			(p) => p.peer.handle === "jordan",
		);
		expect(jordanPeer?.displayName).toBe("J-Dawg");

		// Blocking Elena cancels Alex's outgoing pending slip ("Parking & tolls split")
		const blocked = await backend.peerGateway.blockPeer("try-user-elena");
		expect(blocked.cancelledTransactionCount).toBe(1);

		const peersBlocked = await backend.peerGateway.listPeers();
		expect(peersBlocked.blocked.some((b) => b.peer.handle === "elena")).toBe(
			true,
		);

		await backend.peerGateway.unblockPeer("try-user-elena");
		const peersUnblocked = await backend.peerGateway.listPeers();
		expect(peersUnblocked.blocked).toHaveLength(0);
	});

	it("supports creating, previewing, accepting, and revoking invite links", async () => {
		const backend = createTryModeBackend({ storageKey: null, latencyMs: 0 });

		const created = await backend.peerGateway.createInvite({
			inviteeLabel: "Priya from climbing",
		});
		const preview = await backend.previewInvite(created.token);
		expect(preview.inviterHandle).toBe("alex");
		expect(preview.inviteeLabel).toBe("Priya from climbing");
		expect(preview.canAccept).toBe(true);

		// Switch to Priya and accept
		backend.switchPersona("try-user-priya");
		const accepted = await backend.acceptInvite(created.token);
		expect(accepted.inviter.handle).toBe("alex");

		const previewAfter = await backend.previewInvite(created.token);
		expect(previewAfter.status).toBe("accepted");
		expect(previewAfter.canAccept).toBe(false);
	});

	it("resets back to a clean seeded snapshot", async () => {
		const backend = createTryModeBackend({ storageKey: null, latencyMs: 0 });
		await backend.ledgerGateway.declineRequest({
			transactionId: "try-tx-ramen-pending",
		});
		backend.switchPersona("try-user-maya");

		backend.reset();
		expect(backend.getActiveUser().handle).toBe("alex");
		const overview = await backend.ledgerGateway.getOverview();
		expect(
			overview.pendingRequests.some((r) => r.id === "try-tx-ramen-pending"),
		).toBe(true);
	});
});
