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
	listPeers,
	searchUsers,
	sendPeerRequest,
	acceptPeerRequest,
	declinePeerRequest,
	cancelPeerRequest,
	removePeer,
	blockPeer,
	unblockPeer,
	updatePeerNickname,
	createPeerInvite,
	previewPeerInvite,
	acceptPeerInvite,
	revokePeerInvite,
	getAcceptedPeerIds,
	isBlockedBetween,
	assertConnected,
};
