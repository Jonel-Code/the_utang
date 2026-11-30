import { PeerConnection, PeerInvite, User } from "#/models/index.ts";
import type { PeerInviteRecord } from "#/orm/index.ts";
import { generateSecureToken, sha256Hex } from "../auth/crypto.ts";
import { ServiceError } from "../errors.ts";
import {
	assertInviteAcceptable,
	canonicalPair,
	computeEffectiveInviteStatus,
} from "./peer.helpers.ts";
import type {
	AcceptPeerInviteResult,
	CreatedPeerInviteResult,
	CreatePeerInviteInput,
	PeerInviteItem,
	PeerInvitePreview,
} from "./peer.types.ts";
import { toIso, toUserSummary } from "./shared.ts";

const DEFAULT_INVITE_EXPIRY_DAYS = 7;
const MAX_INVITE_EXPIRY_DAYS = 30;
const MIN_INVITE_TOKEN_LENGTH = 16;

export function toInviteItem(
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

async function findInviteByRawToken(rawToken: string): Promise<PeerInvite> {
	const trimmed = rawToken.trim();
	if (trimmed.length < MIN_INVITE_TOKEN_LENGTH) {
		throw new ServiceError("NOT_FOUND", "Invite link not found.");
	}

	const tokenHash = await sha256Hex(trimmed);
	const invite = await PeerInvite.findByTokenHash(tokenHash);
	if (!invite) {
		throw new ServiceError("NOT_FOUND", "Invite link not found.");
	}
	return invite;
}

export async function createPeerInvite(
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
}

export async function previewPeerInvite(
	token: string,
): Promise<PeerInvitePreview> {
	const invite = await findInviteByRawToken(token);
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
}

export async function acceptPeerInvite(
	actorId: string,
	token: string,
): Promise<AcceptPeerInviteResult> {
	const invite = await findInviteByRawToken(token);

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

	// Conditional update ensures single-use semantics even under the stateless Neon HTTP driver.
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
		inviter: toUserSummary(inviter.toJSON()),
	};
}

export async function revokePeerInvite(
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
		throw new ServiceError("CONFLICT", "Only pending invites can be revoked.");
	}

	const updated = await invite.update({ status: "revoked" });
	return toInviteItem(updated.toJSON());
}
