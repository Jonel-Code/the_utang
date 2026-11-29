import {
	acceptPeerRequestFn,
	blockPeerFn,
	cancelPeerRequestFn,
	createPeerInviteFn,
	declinePeerRequestFn,
	listPeersFn,
	removePeerFn,
	revokePeerInviteFn,
	searchPeersFn,
	sendPeerRequestFn,
	unblockPeerFn,
	updatePeerNicknameFn,
} from "#/server/index.ts";
import type {
	BlockPeerResult,
	CreatedPeerInviteResult,
	CreatePeerInviteInput,
	PeerInviteItem,
	PeerOverviewData,
	PeerSearchResult,
	SendPeerRequestResult,
	UpdatePeerNicknameResult,
} from "#/server/services/peer.service.ts";

/**
 * Dependency-inverted persistence boundary for `PeerManagerStore` and `ConnectPeerDialog`.
 * Keeps peer UI state pure and unit-testable without coupling to server-fn transport.
 */
export interface PeerManagerGateway {
	listPeers: () => Promise<PeerOverviewData>;
	searchPeers: (query: string) => Promise<PeerSearchResult[]>;
	sendRequest: (target: string) => Promise<SendPeerRequestResult>;
	acceptRequest: (connectionId: string) => Promise<unknown>;
	declineRequest: (connectionId: string) => Promise<unknown>;
	cancelRequest: (connectionId: string) => Promise<unknown>;
	removePeer: (peerUserId: string) => Promise<unknown>;
	blockPeer: (peerUserId: string) => Promise<BlockPeerResult>;
	unblockPeer: (peerUserId: string) => Promise<unknown>;
	updateNickname: (
		peerUserId: string,
		nickname: string | null,
	) => Promise<UpdatePeerNicknameResult>;
	createInvite: (
		input?: CreatePeerInviteInput,
	) => Promise<CreatedPeerInviteResult>;
	revokeInvite: (inviteId: string) => Promise<PeerInviteItem>;
}

export const defaultPeerManagerGateway: PeerManagerGateway = {
	listPeers: () => listPeersFn(),
	searchPeers: (query) => searchPeersFn({ data: { query } }),
	sendRequest: (target) => sendPeerRequestFn({ data: { target } }),
	acceptRequest: (connectionId) =>
		acceptPeerRequestFn({ data: { connectionId } }),
	declineRequest: (connectionId) =>
		declinePeerRequestFn({ data: { connectionId } }),
	cancelRequest: (connectionId) =>
		cancelPeerRequestFn({ data: { connectionId } }),
	removePeer: (peerUserId) => removePeerFn({ data: { peerUserId } }),
	blockPeer: (peerUserId) => blockPeerFn({ data: { peerUserId } }),
	unblockPeer: (peerUserId) => unblockPeerFn({ data: { peerUserId } }),
	updateNickname: (peerUserId, nickname) =>
		updatePeerNicknameFn({ data: { peerUserId, nickname } }),
	createInvite: (input) => createPeerInviteFn({ data: input }),
	revokeInvite: (inviteId) => revokePeerInviteFn({ data: { inviteId } }),
};
