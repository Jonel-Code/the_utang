import { and, eq, ilike, ne, or } from "drizzle-orm";
import {
	Contract,
	PeerConnection,
	PeerInvite,
	Transaction,
	User,
} from "#/models/index.ts";
import {
	type PeerConnectionRecord,
	type PeerInviteRecord,
	type PeerInviteStatus,
	type TransactionRecord,
	transactions,
	type UserRecord,
	users,
} from "#/orm/index.ts";
import { generateSecureToken, sha256Hex } from "../auth/crypto.ts";
import { ServiceError } from "../errors.ts";
import { normalizeHandle } from "./auth.service.ts";
import { consolidatePairTransactions, roundMoney } from "./consolidation.ts";
import {
	assertInviteAcceptable,
	canonicalPair,
	computeEffectiveInviteStatus,
	escapeLikePattern,
	getPeerNicknameForViewer,
	otherUserIdInPair,
	type PeerSearchRelationship,
	resolvePeerSearchRelationship,
	resolveSendRequestTransition,
} from "./peer.helpers.ts";

export {
	assertInviteAcceptable,
	type CanonicalPair,
	canonicalPair,
	computeEffectiveInviteStatus,
	escapeLikePattern,
	getPeerNicknameForViewer,
	otherUserIdInPair,
	type PeerSearchRelationship,
	resolvePeerSearchRelationship,
	resolveSendRequestTransition,
	type SendRequestTransition,
} from "./peer.helpers.ts";

const UUID_REGEX =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_INVITE_EXPIRY_DAYS = 7;
const MAX_INVITE_EXPIRY_DAYS = 30;
const SEARCH_LIMIT = 10;

export interface PeerUserProfile {
	id: string;
	name: string;
	handle: string;
	avatarUrl: string | null;
}

export interface AcceptedPeerItem {
	connectionId: string;
	peer: PeerUserProfile;
	nickname: string | null;
	displayName: string;
	netBalance: number;
	totalCredits: number;
	totalBorrowed: number;
	openTabCount: number;
	connectedAt: string;
}

export interface PeerRequestItem {
	connectionId: string;
	peer: PeerUserProfile;
	direction: "incoming" | "outgoing";
	requestedById: string;
	createdAt: string;
	updatedAt: string;
}

export interface BlockedPeerItem {
	connectionId: string;
	peer: PeerUserProfile;
	blockedAt: string;
}

export interface PeerInviteItem {
	id: string;
	inviteeEmail: string | null;
	inviteeLabel: string | null;
	status: PeerInviteStatus;
	expired: boolean;
	acceptedByUserId: string | null;
	expiresAt: string;
	createdAt: string;
}

export interface PeerOverviewData {
	accepted: AcceptedPeerItem[];
	incomingRequests: PeerRequestItem[];
	outgoingRequests: PeerRequestItem[];
	blocked: BlockedPeerItem[];
	invites: PeerInviteItem[];
}

export interface PeerSearchResult {
	id: string;
	name: string;
	handle: string;
	avatarUrl: string | null;
	relationship: PeerSearchRelationship;
	connectionId: string | null;
}

export interface SendPeerRequestResult {
	connection: PeerConnectionRecord;
	autoAccepted: boolean;
	peer: PeerUserProfile;
}

export interface CreatePeerInviteInput {
	inviteeEmail?: string | null;
	inviteeLabel?: string | null;
	expiresInDays?: number;
}

export interface CreatedPeerInviteResult {
	invite: PeerInviteItem;
	token: string;
}

export interface PeerInvitePreview {
	id: string;
	inviterName: string;
	inviterHandle: string;
	inviteeLabel: string | null;
	status: PeerInviteStatus;
	expired: boolean;
	expiresAt: string;
	canAccept: boolean;
}

export interface AcceptPeerInviteResult {
	connection: PeerConnectionRecord;
	inviter: PeerUserProfile;
}

export interface BlockPeerResult {
	connection: PeerConnectionRecord;
	cancelledTransactionCount: number;
}

export interface UpdatePeerNicknameResult {
	connectionId: string;
	peerUserId: string;
	nickname: string | null;
}

function toIso(date: Date | string): string {
	return date instanceof Date
		? date.toISOString()
		: new Date(date).toISOString();
}

function toPeerUserProfile(user: UserRecord): PeerUserProfile {
	return {
		id: user.id,
		name: user.name,
		handle: user.handle,
		avatarUrl: user.avatarUrl,
	};
}

function toInviteItem(
	invite: PeerInviteRecord,
	nowMs = Date.now(),
): PeerInviteItem {
	const { status, expired } = computeEffectiveInviteStatus(
		invite.status,
		invite.expiresAt,
		nowMs,
	);
	return {
		id: invite.id,
		inviteeEmail: invite.inviteeEmail,
		inviteeLabel: invite.inviteeLabel,
		status,
		expired,
		acceptedByUserId: invite.acceptedByUserId,
		expiresAt: toIso(invite.expiresAt),
		createdAt: toIso(invite.createdAt),
	};
}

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

async function cancelPendingTransactionsBetween(
	userA: string,
	userB: string,
): Promise<number> {
	const betweenCondition = or(
		and(eq(transactions.fromUserId, userA), eq(transactions.toUserId, userB)),
		and(eq(transactions.fromUserId, userB), eq(transactions.toUserId, userA)),
	);
	if (!betweenCondition) return 0;

	const pendingTxns = await Transaction.query()
		.where("status", "pending")
		.whereRaw(betweenCondition)
		.get();

	for (const tx of pendingTxns) {
		await tx.update({ status: "cancelled" });
		if (tx.contractId && tx.type !== "repayment") {
			const contract = await Contract.find(tx.contractId);
			if (contract && contract.status === "draft") {
				await contract.update({ status: "cancelled" });
			}
		}
	}

	return pendingTxns.length;
}

export const peerService = {
	async listPeers(userId: string): Promise<PeerOverviewData> {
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

		const usersById = new Map(
			peerUsers.map((u) => {
				const record = u.toJSON();
				return [record.id, record];
			}),
		);

		// Group relevant transactions per accepted peer to compute authoritative balances
		const txnsByPeerId = new Map<string, TransactionRecord[]>();
		for (const txModel of userTxns) {
			const tx = txModel.toJSON();
			const counterpartyId =
				tx.fromUserId === userId ? tx.toUserId : tx.fromUserId;
			if (!acceptedPeerIds.has(counterpartyId)) continue;
			const list = txnsByPeerId.get(counterpartyId) ?? [];
			list.push(tx);
			txnsByPeerId.set(counterpartyId, list);
		}

		const accepted: AcceptedPeerItem[] = [];
		const incomingRequests: PeerRequestItem[] = [];
		const outgoingRequests: PeerRequestItem[] = [];
		const blocked: BlockedPeerItem[] = [];

		for (const conn of connections) {
			const peerId = otherUserIdInPair(conn, userId);
			const peerRecord = usersById.get(peerId);
			if (!peerRecord) continue;
			const peer = toPeerUserProfile(peerRecord);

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

			// Only show peers that the current user blocked (never reveal who blocked you)
			if (conn.status === "blocked" && conn.blockedById === userId) {
				blocked.push({
					connectionId: conn.id,
					peer,
					blockedAt: toIso(conn.updatedAt),
				});
			}
		}

		accepted.sort((a, b) => a.displayName.localeCompare(b.displayName));

		const nowMs = Date.now();
		const invites = inviteModels.map((inv) =>
			toInviteItem(inv.toJSON(), nowMs),
		);

		return {
			accepted,
			incomingRequests,
			outgoingRequests,
			blocked,
			invites,
		};
	},

	async searchUsers(
		actorId: string,
		rawQuery: string,
	): Promise<PeerSearchResult[]> {
		const cleaned = normalizeHandle(rawQuery);
		if (cleaned.length < 2) {
			return [];
		}

		const pattern = `${escapeLikePattern(cleaned)}%`;
		const searchCondition = and(
			ne(users.id, actorId),
			ilike(users.handle, pattern),
		);
		const candidateQuery = User.query().orderBy("handle", "asc").limit(25);
		if (searchCondition) {
			candidateQuery.whereRaw(searchCondition);
		}
		const [candidateModels, myConnections] = await Promise.all([
			candidateQuery.get(),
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
				// Blocked in either direction -> completely hidden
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

		// Rank exact handle match first, then alphabetical
		results.sort((a, b) => {
			const aExact = a.handle.toLowerCase() === cleaned ? 0 : 1;
			const bExact = b.handle.toLowerCase() === cleaned ? 0 : 1;
			if (aExact !== bExact) return aExact - bExact;
			return a.handle.localeCompare(b.handle);
		});

		return results.slice(0, SEARCH_LIMIT);
	},

	async sendPeerRequest(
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

		if (transition === "create_pending") {
			saved = await PeerConnection.create({
				userLowId,
				userHighId,
				requestedById: actorId,
				status: "pending",
				blockedById: null,
			});
		} else if (transition === "auto_accept" && existing) {
			saved = await existing.update({
				status: "accepted",
				blockedById: null,
			});
			autoAccepted = true;
		} else if (existing) {
			saved = await existing.update({
				requestedById: actorId,
				status: "pending",
				blockedById: null,
			});
		} else {
			throw new ServiceError("CONFLICT", "Unable to send peer request.");
		}

		return {
			connection: saved.toJSON(),
			autoAccepted,
			peer: toPeerUserProfile(target.toJSON()),
		};
	},

	async acceptPeerRequest(
		actorId: string,
		connectionId: string,
	): Promise<PeerConnectionRecord> {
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
				"Only the recipient can accept a peer request.",
			);
		}

		const updated = await conn.update({
			status: "accepted",
			blockedById: null,
		});
		return updated.toJSON();
	},

	async declinePeerRequest(
		actorId: string,
		connectionId: string,
	): Promise<PeerConnectionRecord> {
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
				"Only the recipient can decline a peer request.",
			);
		}

		const updated = await conn.update({ status: "declined" });
		return updated.toJSON();
	},

	async cancelPeerRequest(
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
	},

	async removePeer(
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

		// Delete ONLY the connection row; historical contracts/transactions remain untouched
		await conn.delete();
		return { ok: true, peerUserId };
	},

	async blockPeer(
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
	},

	async unblockPeer(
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
	},

	async updatePeerNickname(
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
	},

	async createPeerInvite(
		actorId: string,
		input: CreatePeerInviteInput = {},
	): Promise<CreatedPeerInviteResult> {
		const days = input.expiresInDays ?? DEFAULT_INVITE_EXPIRY_DAYS;
		if (!Number.isInteger(days) || days < 1 || days > MAX_INVITE_EXPIRY_DAYS) {
			throw new ServiceError(
				"VALIDATION",
				`Invite expiration must be between 1 and ${MAX_INVITE_EXPIRY_DAYS} days.`,
			);
		}

		const inviteeEmail = input.inviteeEmail
			? input.inviteeEmail.trim().toLowerCase()
			: null;
		if (inviteeEmail && !inviteeEmail.includes("@")) {
			throw new ServiceError("VALIDATION", "Enter a valid invitee email.");
		}

		const inviteeLabel = input.inviteeLabel
			? input.inviteeLabel.trim().slice(0, 120) || null
			: null;

		const token = generateSecureToken(32);
		const tokenHash = await sha256Hex(token);
		const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

		const created = await PeerInvite.create({
			inviterId: actorId,
			tokenHash,
			inviteeEmail,
			inviteeLabel,
			status: "pending",
			expiresAt,
		});

		return {
			invite: toInviteItem(created.toJSON()),
			token,
		};
	},

	async previewPeerInvite(token: string): Promise<PeerInvitePreview> {
		const trimmed = token.trim();
		if (trimmed.length < 16) {
			throw new ServiceError("NOT_FOUND", "Invite link not found.");
		}

		const tokenHash = await sha256Hex(trimmed);
		const invite = await PeerInvite.findByTokenHash(tokenHash);
		if (!invite) {
			throw new ServiceError("NOT_FOUND", "Invite link not found.");
		}

		const inviter = await User.find(invite.inviterId);
		if (!inviter) {
			throw new ServiceError("NOT_FOUND", "Invite is no longer valid.");
		}

		const { status, expired, canAccept } = computeEffectiveInviteStatus(
			invite.status,
			invite.expiresAt,
		);

		return {
			id: invite.id,
			inviterName: inviter.name,
			inviterHandle: inviter.handle,
			inviteeLabel: invite.inviteeLabel,
			status,
			expired,
			expiresAt: toIso(invite.expiresAt),
			canAccept,
		};
	},

	async acceptPeerInvite(
		actorId: string,
		token: string,
	): Promise<AcceptPeerInviteResult> {
		const trimmed = token.trim();
		if (trimmed.length < 16) {
			throw new ServiceError("NOT_FOUND", "Invite link not found.");
		}

		const tokenHash = await sha256Hex(trimmed);
		const invite = await PeerInvite.findByTokenHash(tokenHash);
		if (!invite) {
			throw new ServiceError("NOT_FOUND", "Invite link not found.");
		}

		const nowMs = Date.now();
		if (invite.status === "pending" && invite.expiresAt.getTime() <= nowMs) {
			await invite.update({ status: "expired" });
		}
		assertInviteAcceptable(invite.toJSON(), actorId, nowMs);

		const inviter = await User.find(invite.inviterId);
		if (!inviter) {
			throw new ServiceError("NOT_FOUND", "Inviter account no longer exists.");
		}

		const { userLowId, userHighId } = canonicalPair(actorId, invite.inviterId);
		const existing = await PeerConnection.findForPair(userLowId, userHighId);
		if (existing?.status === "blocked") {
			throw new ServiceError("FORBIDDEN", "Unable to connect with this user.");
		}

		// Conditional update ensures single-use semantics even under Neon HTTP driver
		const claimed = await PeerInvite.where({
			id: invite.id,
			status: "pending",
		}).update({
			status: "accepted",
			acceptedByUserId: actorId,
		});

		if (claimed.length === 0) {
			throw new ServiceError("GONE", "This invite link has already been used.");
		}

		const connection = existing
			? await existing.update({ status: "accepted", blockedById: null })
			: await PeerConnection.create({
					userLowId,
					userHighId,
					requestedById: invite.inviterId,
					status: "accepted",
					blockedById: null,
				});

		return {
			connection: connection.toJSON(),
			inviter: toPeerUserProfile(inviter.toJSON()),
		};
	},

	async revokePeerInvite(
		actorId: string,
		inviteId: string,
	): Promise<PeerInviteItem> {
		const invite = await PeerInvite.find(inviteId);
		if (!invite) {
			throw new ServiceError("NOT_FOUND", "Invite link not found.");
		}
		if (invite.inviterId !== actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the invite creator can revoke this link.",
			);
		}
		if (invite.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"Only pending invites can be revoked.",
			);
		}

		const updated = await invite.update({ status: "revoked" });
		return toInviteItem(updated.toJSON());
	},

	async getAcceptedPeerIds(userId: string): Promise<string[]> {
		const rows = await PeerConnection.acceptedForUser(userId).get();
		return rows.map((row) => row.otherUserId(userId));
	},

	async isBlockedBetween(userA: string, userB: string): Promise<boolean> {
		if (!userA || !userB || userA === userB) return false;
		const { userLowId, userHighId } = canonicalPair(userA, userB);
		const conn = await PeerConnection.findForPair(userLowId, userHighId);
		return conn?.status === "blocked";
	},

	async assertConnected(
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
	},
};
