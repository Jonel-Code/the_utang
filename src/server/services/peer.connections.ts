import { PeerConnection, Transaction, User } from "#/models/index.ts";
import type { PeerConnectionRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import { normalizeHandle } from "./auth.helpers.ts";
import { canonicalPair, resolveSendRequestTransition } from "./peer.helpers.ts";
import type {
	BlockPeerResult,
	SendPeerRequestResult,
	UpdatePeerNicknameResult,
} from "./peer.types.ts";
import { cancelDraftContractIfNeeded, toUserSummary } from "./shared.ts";

const UUID_REGEX =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveTargetUser(targetHandleOrId: string): Promise<User> {
	const trimmed = targetHandleOrId.trim();
	if (!trimmed) {
		throw new ServiceError("VALIDATION", "Enter a @handle or user ID.");
	}

	if (UUID_REGEX.test(trimmed)) {
		const byId = await User.find(trimmed);
		if (byId) return byId;
	}

	const normalized = normalizeHandle(trimmed);
	if (normalized) {
		const byHandle = await User.findByHandle(normalized);
		if (byHandle) return byHandle;
	}

	throw new ServiceError("NOT_FOUND", "User not found.");
}

async function loadPendingRequestForRecipient(
	connectionId: string,
	actorId: string,
	verb: "accept" | "decline",
): Promise<PeerConnection> {
	const conn = await PeerConnection.find(connectionId);
	if (!conn) {
		throw new ServiceError("NOT_FOUND", "Peer request not found.");
	}
	if (conn.userLowId !== actorId && conn.userHighId !== actorId) {
		throw new ServiceError(
			"FORBIDDEN",
			"You are not part of this peer request.",
		);
	}
	if (conn.status !== "pending") {
		throw new ServiceError(
			"CONFLICT",
			"This peer request is no longer pending.",
		);
	}
	if (conn.requestedById === actorId) {
		throw new ServiceError(
			"FORBIDDEN",
			`Only the recipient can ${verb} a peer request.`,
		);
	}
	return conn;
}

async function cancelPendingTransactionsBetween(
	userA: string,
	userB: string,
): Promise<number> {
	const pendingTxns = await Transaction.betweenUsers(userA, userB)
		.where("status", "pending")
		.get();

	await Promise.all(
		pendingTxns.map(async (tx) => {
			await tx.update({ status: "cancelled" });
			await cancelDraftContractIfNeeded(tx.contractId, tx.type);
		}),
	);

	return pendingTxns.length;
}

export async function sendPeerRequest(
	actorId: string,
	targetHandleOrId: string,
): Promise<SendPeerRequestResult> {
	const target = await resolveTargetUser(targetHandleOrId);
	const { userLowId, userHighId } = canonicalPair(actorId, target.id);
	const existing = await PeerConnection.findForPair(userLowId, userHighId);

	const transition = resolveSendRequestTransition(
		existing ? existing.toJSON() : null,
		actorId,
	);

	let saved: PeerConnection;
	let autoAccepted = false;

	switch (transition) {
		case "create_pending":
			saved = await PeerConnection.create({
				userLowId,
				userHighId,
				requestedById: actorId,
				status: "pending",
				blockedById: null,
			});
			break;
		case "auto_accept":
			if (!existing) {
				throw new ServiceError("CONFLICT", "Unable to send peer request.");
			}
			saved = await existing.update({
				status: "accepted",
				blockedById: null,
			});
			autoAccepted = true;
			break;
		case "reopen_pending":
			if (!existing) {
				throw new ServiceError("CONFLICT", "Unable to send peer request.");
			}
			saved = await existing.update({
				requestedById: actorId,
				status: "pending",
				blockedById: null,
			});
			break;
	}

	return {
		connection: saved.toJSON(),
		autoAccepted,
		peer: toUserSummary(target.toJSON()),
	};
}

export async function acceptPeerRequest(
	actorId: string,
	connectionId: string,
): Promise<PeerConnectionRecord> {
	const conn = await loadPendingRequestForRecipient(
		connectionId,
		actorId,
		"accept",
	);
	const updated = await conn.update({
		status: "accepted",
		blockedById: null,
	});
	return updated.toJSON();
}

export async function declinePeerRequest(
	actorId: string,
	connectionId: string,
): Promise<PeerConnectionRecord> {
	const conn = await loadPendingRequestForRecipient(
		connectionId,
		actorId,
		"decline",
	);
	const updated = await conn.update({ status: "declined" });
	return updated.toJSON();
}

export async function cancelPeerRequest(
	actorId: string,
	connectionId: string,
): Promise<{ ok: true; connectionId: string }> {
	const conn = await PeerConnection.find(connectionId);
	if (!conn) {
		throw new ServiceError("NOT_FOUND", "Peer request not found.");
	}
	if (conn.requestedById !== actorId) {
		throw new ServiceError(
			"FORBIDDEN",
			"Only the sender can cancel a peer request.",
		);
	}
	if (conn.status !== "pending") {
		throw new ServiceError(
			"CONFLICT",
			"Only pending peer requests can be cancelled.",
		);
	}

	await conn.delete();
	return { ok: true, connectionId };
}

export async function removePeer(
	actorId: string,
	peerUserId: string,
): Promise<{ ok: true; peerUserId: string }> {
	const { userLowId, userHighId } = canonicalPair(actorId, peerUserId);
	const conn = await PeerConnection.findForPair(userLowId, userHighId);
	if (!conn) {
		throw new ServiceError("NOT_FOUND", "Peer connection not found.");
	}
	if (conn.status !== "accepted") {
		throw new ServiceError("CONFLICT", "This user is not an accepted peer.");
	}

	// Delete ONLY the connection row; historical contracts/transactions remain untouched.
	await conn.delete();
	return { ok: true, peerUserId };
}

export async function blockPeer(
	actorId: string,
	peerUserId: string,
): Promise<BlockPeerResult> {
	const { userLowId, userHighId } = canonicalPair(actorId, peerUserId);
	const target = await User.find(peerUserId);
	if (!target) {
		throw new ServiceError("NOT_FOUND", "User not found.");
	}

	const existing = await PeerConnection.findForPair(userLowId, userHighId);
	let saved: PeerConnection;

	if (existing) {
		if (existing.status === "blocked" && existing.blockedById !== actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Unable to modify an existing block set by the other user.",
			);
		}
		saved = await existing.update({
			status: "blocked",
			blockedById: actorId,
		});
	} else {
		saved = await PeerConnection.create({
			userLowId,
			userHighId,
			requestedById: actorId,
			status: "blocked",
			blockedById: actorId,
		});
	}

	const cancelledTransactionCount = await cancelPendingTransactionsBetween(
		actorId,
		peerUserId,
	);

	return {
		connection: saved.toJSON(),
		cancelledTransactionCount,
	};
}

export async function unblockPeer(
	actorId: string,
	peerUserId: string,
): Promise<{ ok: true; peerUserId: string }> {
	const { userLowId, userHighId } = canonicalPair(actorId, peerUserId);
	const existing = await PeerConnection.findForPair(userLowId, userHighId);
	if (!existing || existing.status !== "blocked") {
		throw new ServiceError("NOT_FOUND", "Blocked peer record not found.");
	}
	if (existing.blockedById !== actorId) {
		throw new ServiceError(
			"FORBIDDEN",
			"Only the user who blocked this peer can unblock them.",
		);
	}

	await existing.delete();
	return { ok: true, peerUserId };
}

export async function updatePeerNickname(
	actorId: string,
	peerUserId: string,
	nickname: string | null,
): Promise<UpdatePeerNicknameResult> {
	const { userLowId, userHighId } = canonicalPair(actorId, peerUserId);
	const conn = await PeerConnection.findForPair(userLowId, userHighId);
	if (!conn) {
		throw new ServiceError("NOT_FOUND", "Peer connection not found.");
	}
	if (conn.status !== "accepted") {
		throw new ServiceError(
			"FORBIDDEN",
			"You can only set a nickname for accepted peers.",
		);
	}

	const trimmed = nickname ? nickname.trim() : "";
	if (trimmed.length > 80) {
		throw new ServiceError(
			"VALIDATION",
			"Nickname must be 80 characters or fewer.",
		);
	}
	const normalized = trimmed.length > 0 ? trimmed : null;

	const updated =
		conn.userLowId === actorId
			? await conn.update({ nicknameByLow: normalized })
			: await conn.update({ nicknameByHigh: normalized });

	return {
		connectionId: updated.id,
		peerUserId,
		nickname: normalized,
	};
}
