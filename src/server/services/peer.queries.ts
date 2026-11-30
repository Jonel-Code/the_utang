import {
	PeerConnection,
	PeerInvite,
	Transaction,
	User,
} from "#/models/index.ts";
import type {
	PeerConnectionRecord,
	TransactionRecord,
	UserRecord,
} from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import { normalizeHandle } from "./auth.helpers.ts";
import { consolidatePairTransactions, roundMoney } from "./consolidation.ts";
import {
	canonicalPair,
	escapeLikePattern,
	getPeerNicknameForViewer,
	otherUserIdInPair,
	resolvePeerSearchRelationship,
} from "./peer.helpers.ts";
import { toInviteItem } from "./peer.invites.ts";
import type {
	AcceptedPeerItem,
	BlockedPeerItem,
	PeerOverviewData,
	PeerRequestItem,
	PeerSearchResult,
} from "./peer.types.ts";
import { toIso, toUserSummary } from "./shared.ts";

const SEARCH_LIMIT = 10;

function groupTransactionsByAcceptedPeer(
	userId: string,
	txModels: Transaction[],
	acceptedPeerIds: ReadonlySet<string>,
): Map<string, TransactionRecord[]> {
	const txnsByPeerId = new Map<string, TransactionRecord[]>();
	for (const txModel of txModels) {
		const tx = txModel.toJSON();
		const counterpartyId =
			tx.fromUserId === userId ? tx.toUserId : tx.fromUserId;
		if (!acceptedPeerIds.has(counterpartyId)) continue;
		const list = txnsByPeerId.get(counterpartyId) ?? [];
		list.push(tx);
		txnsByPeerId.set(counterpartyId, list);
	}
	return txnsByPeerId;
}

function partitionPeerConnections(
	userId: string,
	connections: PeerConnectionRecord[],
	usersById: ReadonlyMap<string, UserRecord>,
	txnsByPeerId: ReadonlyMap<string, TransactionRecord[]>,
) {
	const accepted: AcceptedPeerItem[] = [];
	const incomingRequests: PeerRequestItem[] = [];
	const outgoingRequests: PeerRequestItem[] = [];
	const blocked: BlockedPeerItem[] = [];

	for (const conn of connections) {
		const peerId = otherUserIdInPair(conn, userId);
		const peerRecord = usersById.get(peerId);
		if (!peerRecord) continue;
		const peer = toUserSummary(peerRecord);

		if (conn.status === "accepted") {
			const nickname = getPeerNicknameForViewer(conn, userId);
			const pairTxns = txnsByPeerId.get(peerId) ?? [];
			const consolidated = consolidatePairTransactions(
				userId,
				{ id: peer.id, name: peer.name, handle: peer.handle },
				pairTxns,
			);
			accepted.push({
				connectionId: conn.id,
				peer,
				nickname,
				displayName: nickname?.trim() || peer.name,
				netBalance: roundMoney(
					consolidated.totalCredits - consolidated.totalBorrowed,
				),
				totalCredits: consolidated.totalCredits,
				totalBorrowed: consolidated.totalBorrowed,
				openTabCount: consolidated.openLoans.length,
				connectedAt: toIso(conn.updatedAt),
			});
			continue;
		}

		if (conn.status === "pending") {
			const isOutgoing = conn.requestedById === userId;
			const item: PeerRequestItem = {
				connectionId: conn.id,
				peer,
				direction: isOutgoing ? "outgoing" : "incoming",
				requestedById: conn.requestedById,
				createdAt: toIso(conn.createdAt),
				updatedAt: toIso(conn.updatedAt),
			};
			if (isOutgoing) {
				outgoingRequests.push(item);
			} else {
				incomingRequests.push(item);
			}
			continue;
		}

		// Privacy rule: only show peers the current user blocked (never reveal who blocked you).
		if (conn.status === "blocked" && conn.blockedById === userId) {
			blocked.push({
				connectionId: conn.id,
				peer,
				blockedAt: toIso(conn.updatedAt),
			});
		}
	}

	accepted.sort((a, b) => a.displayName.localeCompare(b.displayName));

	return { accepted, incomingRequests, outgoingRequests, blocked };
}

export async function listPeers(userId: string): Promise<PeerOverviewData> {
	const [connectionModels, inviteModels] = await Promise.all([
		PeerConnection.forUser(userId).latest("updatedAt").get(),
		PeerInvite.forInviter(userId).latest("createdAt").get(),
	]);

	const connections = connectionModels.map((c) => c.toJSON());
	const counterpartIds = Array.from(
		new Set(connections.map((c) => otherUserIdInPair(c, userId))),
	);
	const acceptedPeerIds = new Set(
		connections
			.filter((c) => c.status === "accepted")
			.map((c) => otherUserIdInPair(c, userId)),
	);

	const [peerUsers, userTxns] = await Promise.all([
		counterpartIds.length > 0
			? User.whereIn("id", counterpartIds).get()
			: Promise.resolve([]),
		acceptedPeerIds.size > 0
			? Transaction.forUser(userId).get()
			: Promise.resolve([]),
	]);

	const usersById = new Map<string, UserRecord>(
		peerUsers.map((u) => {
			const record = u.toJSON();
			return [record.id, record];
		}),
	);
	const txnsByPeerId = groupTransactionsByAcceptedPeer(
		userId,
		userTxns,
		acceptedPeerIds,
	);
	const { accepted, incomingRequests, outgoingRequests, blocked } =
		partitionPeerConnections(userId, connections, usersById, txnsByPeerId);

	const nowMs = Date.now();
	const invites = inviteModels.map((inv) => toInviteItem(inv.toJSON(), nowMs));

	return {
		accepted,
		incomingRequests,
		outgoingRequests,
		blocked,
		invites,
	};
}

export async function searchUsers(
	actorId: string,
	rawQuery: string,
): Promise<PeerSearchResult[]> {
	const cleaned = normalizeHandle(rawQuery);
	if (cleaned.length < 2) {
		return [];
	}

	const [candidateModels, myConnections] = await Promise.all([
		User.searchByHandlePrefix(actorId, escapeLikePattern(cleaned), 25),
		PeerConnection.forUser(actorId).get(),
	]);

	const connByPeerId = new Map<string, PeerConnectionRecord>();
	for (const connModel of myConnections) {
		const conn = connModel.toJSON();
		connByPeerId.set(otherUserIdInPair(conn, actorId), conn);
	}

	const results: PeerSearchResult[] = [];
	for (const userModel of candidateModels) {
		const user = userModel.toJSON();
		const existing = connByPeerId.get(user.id) ?? null;
		const relationship = resolvePeerSearchRelationship(existing, actorId);
		if (relationship === null) {
			// Blocked in either direction -> completely hidden.
			continue;
		}
		results.push({
			id: user.id,
			name: user.name,
			handle: user.handle,
			avatarUrl: user.avatarUrl,
			relationship,
			connectionId: existing && relationship !== "none" ? existing.id : null,
		});
	}

	// Rank exact handle match first, then alphabetical.
	results.sort((a, b) => {
		const aExact = a.handle.toLowerCase() === cleaned ? 0 : 1;
		const bExact = b.handle.toLowerCase() === cleaned ? 0 : 1;
		if (aExact !== bExact) return aExact - bExact;
		return a.handle.localeCompare(b.handle);
	});

	return results.slice(0, SEARCH_LIMIT);
}

export async function getAcceptedPeerIds(userId: string): Promise<string[]> {
	const rows = await PeerConnection.acceptedForUser(userId).get();
	return rows.map((row) => row.otherUserId(userId));
}

export async function isBlockedBetween(
	userA: string,
	userB: string,
): Promise<boolean> {
	if (!userA || !userB || userA === userB) return false;
	const { userLowId, userHighId } = canonicalPair(userA, userB);
	const conn = await PeerConnection.findForPair(userLowId, userHighId);
	return conn?.status === "blocked";
}

export async function assertConnected(
	userA: string,
	userB: string,
): Promise<PeerConnectionRecord> {
	const { userLowId, userHighId } = canonicalPair(userA, userB);
	const conn = await PeerConnection.findForPair(userLowId, userHighId);
	if (!conn) {
		throw new ServiceError(
			"FORBIDDEN",
			"You must be connected peers before creating a ledger slip.",
		);
	}
	if (conn.status === "blocked") {
		throw new ServiceError(
			"FORBIDDEN",
			"Cannot create a ledger slip with a blocked user.",
		);
	}
	if (conn.status !== "accepted") {
		throw new ServiceError(
			"FORBIDDEN",
			"Your peer connection must be accepted before creating a ledger slip.",
		);
	}
	return conn.toJSON();
}
