import type { GeneratedPeerInvite } from "#/components/peers";
import type {
	LedgerBlockedPeer,
	LedgerGeneratedInvite,
	LedgerPeer,
	LedgerPeerInvite,
	LedgerPeerRequest,
	LedgerPeerSearchResult,
} from "#/components/shared";
import type {
	AcceptedPeerItem,
	BlockedPeerItem,
	PeerInviteItem,
	PeerRequestItem,
	PeerSearchResult,
} from "#/server/services/peer.service";

export function toLedgerPeers(
	items: readonly AcceptedPeerItem[],
): LedgerPeer[] {
	return items.map((item) => ({
		id: item.peer.id,
		connectionId: item.connectionId,
		name: item.peer.name,
		handle: item.peer.handle,
		displayName: item.displayName,
		nickname: item.nickname,
		avatarUrl: item.peer.avatarUrl,
		netBalance: item.netBalance,
		totalCredits: item.totalCredits,
		totalBorrowed: item.totalBorrowed,
		openTabCount: item.openTabCount,
		connectedAt: item.connectedAt,
	}));
}

export function toLedgerPeerRequests(
	items: readonly PeerRequestItem[],
): LedgerPeerRequest[] {
	return items.map((req) => ({
		connectionId: req.connectionId,
		peerId: req.peer.id,
		name: req.peer.name,
		handle: req.peer.handle,
		direction: req.direction,
		createdAt: req.createdAt,
	}));
}

export function toLedgerPeerInvites(
	items: readonly PeerInviteItem[],
): LedgerPeerInvite[] {
	return items.map((inv) => ({
		id: inv.id,
		inviteeLabel: inv.inviteeLabel,
		expiresAt: inv.expiresAt,
		status: inv.status,
		expired: inv.expired,
	}));
}

export function toLedgerBlockedPeers(
	items: readonly BlockedPeerItem[],
): LedgerBlockedPeer[] {
	return items.map((item) => ({
		connectionId: item.connectionId,
		peerId: item.peer.id,
		name: item.peer.name,
		handle: item.peer.handle,
		blockedAt: item.blockedAt,
	}));
}

export function toLedgerSearchResults(
	items: readonly PeerSearchResult[],
): LedgerPeerSearchResult[] {
	return items.map((result) => ({
		id: result.id,
		name: result.name,
		handle: result.handle,
		relationship: result.relationship,
		connectionId: result.connectionId,
	}));
}

export function toLedgerGeneratedInvite(
	latestInvite: GeneratedPeerInvite | null,
): LedgerGeneratedInvite | null {
	if (!latestInvite) return null;
	return {
		id: latestInvite.invite.id,
		url: latestInvite.url,
		inviteeLabel: latestInvite.invite.inviteeLabel,
		expiresAt: latestInvite.invite.expiresAt,
	};
}
