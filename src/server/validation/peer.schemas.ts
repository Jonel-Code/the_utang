import { z } from "zod";
import {
	distinctUuidPairArgsSchema,
	normalizeHandle,
	uuidSchema,
} from "./common.schemas.ts";

export const DEFAULT_INVITE_EXPIRY_DAYS = 7;
export const MAX_INVITE_EXPIRY_DAYS = 30;
export const MIN_INVITE_TOKEN_LENGTH = 16;

export const searchPeersRequestSchema = z.object({
	query: z.string().trim().max(64, "Search query is too long."),
});

export const searchUsersArgsSchema = z.tuple([
	uuidSchema,
	z
		.string()
		.trim()
		.max(64, "Search query is too long.")
		.transform(normalizeHandle),
]);

const peerTargetSchema = z
	.string()
	.trim()
	.min(1, "Enter a @handle or user ID.")
	.max(120, "Target handle or ID is too long.");

export const sendPeerRequestSchema = z.object({
	target: peerTargetSchema,
});

export const sendPeerRequestArgsSchema = z
	.tuple([uuidSchema, peerTargetSchema])
	.refine(([actorId, target]) => actorId !== target, {
		message: "You cannot connect with yourself.",
	});

export const connectionActionRequestSchema = z.object({
	connectionId: uuidSchema,
});

export const peerConnectionActionArgsSchema = z.tuple([uuidSchema, uuidSchema]);

export const peerUserActionRequestSchema = z.object({
	peerUserId: uuidSchema,
});

export const peerPairArgsSchema = distinctUuidPairArgsSchema;

export const peerNicknameSchema = z
	.string()
	.trim()
	.max(80, "Nickname must be 80 characters or fewer.")
	.nullable()
	.transform((val) => (val && val.length > 0 ? val : null));

export const updatePeerNicknameRequestSchema = z.object({
	peerUserId: uuidSchema,
	nickname: peerNicknameSchema,
});

export const updatePeerNicknameArgsSchema = z
	.tuple([uuidSchema, uuidSchema, peerNicknameSchema])
	.refine(([actorId, peerUserId]) => actorId !== peerUserId, {
		message: "You cannot connect with yourself.",
	});

const inviteExpirationMessage = `Invite expiration must be between 1 and ${MAX_INVITE_EXPIRY_DAYS} days.`;

export const createPeerInviteRequestSchema = z
	.object({
		inviteeEmail: z
			.union([
				z.literal(""),
				z
					.string()
					.trim()
					.toLowerCase()
					.max(255, "Email is too long.")
					.pipe(z.email("Enter a valid invitee email.")),
			])
			.nullable()
			.optional()
			.transform((val) => (val && val.length > 0 ? val : null)),
		inviteeLabel: z
			.string()
			.trim()
			.max(120, "Invitee label must be 120 characters or fewer.")
			.nullable()
			.optional()
			.transform((val) => (val && val.length > 0 ? val : null)),
		expiresInDays: z
			.number()
			.int(inviteExpirationMessage)
			.min(1, inviteExpirationMessage)
			.max(MAX_INVITE_EXPIRY_DAYS, inviteExpirationMessage)
			.optional()
			.default(DEFAULT_INVITE_EXPIRY_DAYS),
	})
	.optional()
	.default({
		inviteeEmail: null,
		inviteeLabel: null,
		expiresInDays: DEFAULT_INVITE_EXPIRY_DAYS,
	});

export const createPeerInviteArgsSchema = z.tuple([
	uuidSchema,
	createPeerInviteRequestSchema,
]);

export const inviteTokenSchema = z
	.string()
	.trim()
	.min(MIN_INVITE_TOKEN_LENGTH, "Invalid invite token.")
	.max(256, "Invalid invite token.");

export const inviteTokenRequestSchema = z.object({
	token: inviteTokenSchema,
});

export const acceptPeerInviteArgsSchema = z.tuple([
	uuidSchema,
	inviteTokenSchema,
]);

export const revokePeerInviteRequestSchema = z.object({
	inviteId: uuidSchema,
});

export const revokePeerInviteArgsSchema = z.tuple([uuidSchema, uuidSchema]);

export type CreatePeerInviteInput = NonNullable<
	z.input<typeof createPeerInviteRequestSchema>
>;
export type ValidatedCreatePeerInviteInput = z.output<
	typeof createPeerInviteRequestSchema
>;
