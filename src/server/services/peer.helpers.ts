import type { PeerConnectionStatus, PeerInviteStatus } from "#/orm/schema.ts";
import { ServiceError } from "../errors.ts";

export interface CanonicalPair {
	userLowId: string;
	userHighId: string;
}

export type PeerSearchRelationship =
	| "none"
	| "pending_out"
	| "pending_in"
	| "accepted";

export type SendRequestTransition =
	| "create_pending"
	| "auto_accept"
	| "reopen_pending";

export interface PeerConnectionSnapshot {
	userLowId: string;
	userHighId: string;
	requestedById: string;
	status: PeerConnectionStatus;
	blockedById: string | null;
	nicknameByLow: string | null;
	nicknameByHigh: string | null;
}

export interface PeerInviteSnapshot {
	inviterId: string;
	status: PeerInviteStatus;
	expiresAt: Date | string;
}

/**
 * Maps any ordered pair of distinct user IDs to a single canonical `(userLowId, userHighId)` tuple.
 * Uses deterministic UTF-16 code-unit order (matching PostgreSQL UUID byte comparison).
 */
export function canonicalPair(userA: string, userB: string): CanonicalPair {
	if (!userA || !userB) {
		throw new ServiceError("VALIDATION", "Both user IDs are required.");
	}
	if (userA === userB) {
		throw new ServiceError("VALIDATION", "You cannot connect with yourself.");
	}
	return userA < userB
		? { userLowId: userA, userHighId: userB }
		: { userLowId: userB, userHighId: userA };
}

export function otherUserIdInPair(
	pair: Pick<PeerConnectionSnapshot, "userLowId" | "userHighId">,
	viewerId: string,
): string {
	return pair.userLowId === viewerId ? pair.userHighId : pair.userLowId;
}

export function getPeerNicknameForViewer(
	pair: Pick<
		PeerConnectionSnapshot,
		"userLowId" | "userHighId" | "nicknameByLow" | "nicknameByHigh"
	>,
	viewerId: string,
): string | null {
	return pair.userLowId === viewerId ? pair.nicknameByLow : pair.nicknameByHigh;
}

/**
 * Determines the state transition when `actorId` initiates a peer request toward a target user.
 */
export function resolveSendRequestTransition(
	existing: Pick<PeerConnectionSnapshot, "status" | "requestedById"> | null,
	actorId: string,
): SendRequestTransition {
	if (!existing) {
		return "create_pending";
	}
	if (existing.status === "blocked") {
		throw new ServiceError(
			"FORBIDDEN",
			"Unable to send a peer request to this user.",
		);
	}
	if (existing.status === "accepted") {
		throw new ServiceError(
			"CONFLICT",
			"You are already connected with this peer.",
		);
	}
	if (existing.status === "pending") {
		if (existing.requestedById === actorId) {
			throw new ServiceError(
				"CONFLICT",
				"A peer request is already pending for this user.",
			);
		}
		return "auto_accept";
	}
	// Previously declined -> re-open as a fresh pending request from actorId
	return "reopen_pending";
}

/**
 * Resolves the search annotation for a candidate user relative to `actorId`.
 * Returns `null` when blocked in either direction (caller must exclude from search results).
 */
export function resolvePeerSearchRelationship(
	existing: Pick<PeerConnectionSnapshot, "status" | "requestedById"> | null,
	actorId: string,
): PeerSearchRelationship | null {
	if (!existing) return "none";
	if (existing.status === "blocked") return null;
	if (existing.status === "accepted") return "accepted";
	if (existing.status === "pending") {
		return existing.requestedById === actorId ? "pending_out" : "pending_in";
	}
	return "none";
}

export function computeEffectiveInviteStatus(
	status: PeerInviteStatus,
	expiresAt: Date | string,
	nowMs = Date.now(),
): {
	status: PeerInviteStatus;
	expired: boolean;
	canAccept: boolean;
} {
	const expiryMs =
		expiresAt instanceof Date ? expiresAt.getTime() : Date.parse(expiresAt);
	const isTimeExpired = Number.isFinite(expiryMs) ? expiryMs <= nowMs : true;
	const expired =
		status === "expired" || (status === "pending" && isTimeExpired);
	const effectiveStatus: PeerInviteStatus =
		status === "pending" && isTimeExpired ? "expired" : status;
	return {
		status: effectiveStatus,
		expired,
		canAccept: effectiveStatus === "pending",
	};
}

/**
 * Validates whether `actorId` can accept `invite`, throwing a typed `ServiceError`
 * (`VALIDATION` 400 or `GONE` 410) when disallowed.
 */
export function assertInviteAcceptable(
	invite: PeerInviteSnapshot,
	actorId: string,
	nowMs = Date.now(),
): void {
	if (invite.inviterId === actorId) {
		throw new ServiceError(
			"VALIDATION",
			"You cannot accept your own invite link.",
		);
	}
	if (invite.status === "revoked") {
		throw new ServiceError("GONE", "This invite link has been revoked.");
	}
	if (invite.status === "accepted") {
		throw new ServiceError("GONE", "This invite link has already been used.");
	}
	const { expired } = computeEffectiveInviteStatus(
		invite.status,
		invite.expiresAt,
		nowMs,
	);
	if (expired) {
		throw new ServiceError("GONE", "This invite link has expired.");
	}
}

/** Escapes `%`, `_`, and `\` so user input is matched literally inside SQL `ILIKE`. */
export function escapeLikePattern(raw: string): string {
	return raw.replace(/[\\%_]/g, "\\$&");
}
