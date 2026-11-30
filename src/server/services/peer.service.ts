import { uuidSchema } from "../validation/common.schemas.ts";
import {
	acceptPeerInviteArgsSchema,
	createPeerInviteArgsSchema,
	inviteTokenSchema,
	peerConnectionActionArgsSchema,
	peerPairArgsSchema,
	revokePeerInviteArgsSchema,
	searchUsersArgsSchema,
	sendPeerRequestArgsSchema,
	updatePeerNicknameArgsSchema,
} from "../validation/peer.schemas.ts";
import { withArgsValidation, withValidation } from "../validation/validator.ts";
import {
	acceptPeerRequest,
	blockPeer,
	cancelPeerRequest,
	declinePeerRequest,
	removePeer,
	sendPeerRequest,
	unblockPeer,
	updatePeerNickname,
} from "./peer.connections.ts";
import {
	acceptPeerInvite,
	createPeerInvite,
	previewPeerInvite,
	revokePeerInvite,
} from "./peer.invites.ts";
import {
	assertConnected,
	getAcceptedPeerIds,
	isBlockedBetween,
	listPeers,
	searchUsers,
} from "./peer.queries.ts";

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
export type {
	AcceptedPeerItem,
	AcceptPeerInviteResult,
	BlockedPeerItem,
	BlockPeerResult,
	CreatedPeerInviteResult,
	CreatePeerInviteInput,
	PeerInviteItem,
	PeerInvitePreview,
	PeerOverviewData,
	PeerRequestItem,
	PeerSearchResult,
	PeerUserProfile,
	SendPeerRequestResult,
	UpdatePeerNicknameResult,
} from "./peer.types.ts";

export const peerService = {
	listPeers: withValidation(uuidSchema, listPeers),
	searchUsers: withArgsValidation(searchUsersArgsSchema, searchUsers),
	sendPeerRequest: withArgsValidation(
		sendPeerRequestArgsSchema,
		sendPeerRequest,
	),
	acceptPeerRequest: withArgsValidation(
		peerConnectionActionArgsSchema,
		acceptPeerRequest,
	),
	declinePeerRequest: withArgsValidation(
		peerConnectionActionArgsSchema,
		declinePeerRequest,
	),
	cancelPeerRequest: withArgsValidation(
		peerConnectionActionArgsSchema,
		cancelPeerRequest,
	),
	removePeer: withArgsValidation(peerPairArgsSchema, removePeer),
	blockPeer: withArgsValidation(peerPairArgsSchema, blockPeer),
	unblockPeer: withArgsValidation(peerPairArgsSchema, unblockPeer),
	updatePeerNickname: withArgsValidation(
		updatePeerNicknameArgsSchema,
		updatePeerNickname,
	),
	createPeerInvite: withArgsValidation(
		createPeerInviteArgsSchema,
		createPeerInvite,
	),
	previewPeerInvite: withValidation(inviteTokenSchema, previewPeerInvite),
	acceptPeerInvite: withArgsValidation(
		acceptPeerInviteArgsSchema,
		acceptPeerInvite,
	),
	revokePeerInvite: withArgsValidation(
		revokePeerInviteArgsSchema,
		revokePeerInvite,
	),
	getAcceptedPeerIds: withValidation(uuidSchema, getAcceptedPeerIds),
	isBlockedBetween,
	assertConnected: withArgsValidation(peerPairArgsSchema, assertConnected),
};
