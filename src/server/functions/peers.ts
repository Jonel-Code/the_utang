import { createServerFn } from "@tanstack/react-start";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { peerService } from "../services/peer.service.ts";
import {
	connectionActionRequestSchema,
	createPeerInviteRequestSchema,
	inviteTokenRequestSchema,
	peerUserActionRequestSchema,
	revokePeerInviteRequestSchema,
	searchPeersRequestSchema,
	sendPeerRequestSchema,
	updatePeerNicknameRequestSchema,
} from "../validation/peer.schemas.ts";
import { createRequestValidator } from "../validation/validator.ts";
import { withServiceErrorStatus } from "./withServiceErrorStatus.ts";

export const listPeersFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.handler(({ context }) =>
		withServiceErrorStatus(() => peerService.listPeers(context.user.id)),
	);

export const searchPeersFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(searchPeersRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.searchUsers(context.user.id, data.query),
		),
	);

export const sendPeerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(sendPeerRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.sendPeerRequest(context.user.id, data.target),
		),
	);

export const acceptPeerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(connectionActionRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.acceptPeerRequest(context.user.id, data.connectionId),
		),
	);

export const declinePeerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(connectionActionRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.declinePeerRequest(context.user.id, data.connectionId),
		),
	);

export const cancelPeerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(connectionActionRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.cancelPeerRequest(context.user.id, data.connectionId),
		),
	);

export const removePeerFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(peerUserActionRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.removePeer(context.user.id, data.peerUserId),
		),
	);

export const blockPeerFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(peerUserActionRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.blockPeer(context.user.id, data.peerUserId),
		),
	);

export const unblockPeerFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(peerUserActionRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.unblockPeer(context.user.id, data.peerUserId),
		),
	);

export const updatePeerNicknameFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(updatePeerNicknameRequestSchema))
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
	.validator(createRequestValidator(createPeerInviteRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.createPeerInvite(context.user.id, data),
		),
	);

export const previewPeerInviteFn = createServerFn({ method: "GET" })
	.validator(createRequestValidator(inviteTokenRequestSchema))
	.handler(({ data }) =>
		withServiceErrorStatus(() => peerService.previewPeerInvite(data.token)),
	);

export const acceptPeerInviteFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(inviteTokenRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.acceptPeerInvite(context.user.id, data.token),
		),
	);

export const revokePeerInviteFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(revokePeerInviteRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			peerService.revokePeerInvite(context.user.id, data.inviteId),
		),
	);
