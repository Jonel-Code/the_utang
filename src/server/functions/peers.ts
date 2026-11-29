import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { z } from "zod";
import { ServiceError } from "../errors.ts";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { peerService } from "../services/peer.service.ts";

const uuidSchema = z.string().uuid("Invalid identifier.");

const searchPeersSchema = z.object({
	query: z.string().trim().max(64),
});

const sendPeerRequestSchema = z.object({
	target: z.string().trim().min(1, "Enter a @handle or user ID.").max(120),
});

const connectionActionSchema = z.object({
	connectionId: uuidSchema,
});

const peerUserActionSchema = z.object({
	peerUserId: uuidSchema,
});

const updatePeerNicknameSchema = z.object({
	peerUserId: uuidSchema,
	nickname: z
		.string()
		.trim()
		.max(80, "Nickname must be 80 characters or fewer.")
		.nullable(),
});

const createPeerInviteSchema = z
	.object({
		inviteeEmail: z
			.union([
				z.literal(""),
				z.string().trim().email("Enter a valid email address.").max(255),
			])
			.nullable()
			.optional()
			.transform((val) => (val && val.length > 0 ? val : null)),
		inviteeLabel: z
			.string()
			.trim()
			.max(120)
			.nullable()
			.optional()
			.transform((val) => (val && val.length > 0 ? val : null)),
		expiresInDays: z.number().int().min(1).max(30).optional(),
	})
	.optional()
	.default({ inviteeEmail: null, inviteeLabel: null });

const inviteTokenSchema = z.object({
	token: z.string().trim().min(16, "Invalid invite token.").max(256),
});

const revokePeerInviteSchema = z.object({
	inviteId: uuidSchema,
});

async function withServiceErrorStatus<T>(fn: () => Promise<T>): Promise<T> {
	try {
		return await fn();
	} catch (err) {
		if (err instanceof ServiceError) {
			setResponseStatus(err.status);
		}
		throw err;
	}
}

export const listPeersFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.handler(({ context }) =>
		withServiceErrorStatus(() => peerService.listPeers(context.user.id)),
	);

export const searchPeersFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => searchPeersSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.searchUsers(context.user.id, data.query),
		),
	);

export const sendPeerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => sendPeerRequestSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.sendPeerRequest(context.user.id, data.target),
		),
	);

export const acceptPeerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => connectionActionSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.acceptPeerRequest(context.user.id, data.connectionId),
		),
	);

export const declinePeerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => connectionActionSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.declinePeerRequest(context.user.id, data.connectionId),
		),
	);

export const cancelPeerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => connectionActionSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.cancelPeerRequest(context.user.id, data.connectionId),
		),
	);

export const removePeerFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => peerUserActionSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.removePeer(context.user.id, data.peerUserId),
		),
	);

export const blockPeerFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => peerUserActionSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.blockPeer(context.user.id, data.peerUserId),
		),
	);

export const unblockPeerFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => peerUserActionSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.unblockPeer(context.user.id, data.peerUserId),
		),
	);

export const updatePeerNicknameFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => updatePeerNicknameSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.updatePeerNickname(
				context.user.id,
				data.peerUserId,
				data.nickname,
			),
		),
	);

export const createPeerInviteFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => createPeerInviteSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.createPeerInvite(context.user.id, data),
		),
	);

export const previewPeerInviteFn = createServerFn({ method: "GET" })
	.validator((data: unknown) => inviteTokenSchema.parse(data))
	.handler(({ data }) =>
		withServiceErrorStatus(() => peerService.previewPeerInvite(data.token)),
	);

export const acceptPeerInviteFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => inviteTokenSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.acceptPeerInvite(context.user.id, data.token),
		),
	);

export const revokePeerInviteFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => revokePeerInviteSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.revokePeerInvite(context.user.id, data.inviteId),
		),
	);
