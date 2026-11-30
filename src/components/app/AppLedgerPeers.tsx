import { useEffect, useMemo } from "react";
import { usePeerManager, usePeerManagerShallow } from "#/components/peers";
import {
	type LedgerBlockedPeer,
	type LedgerGeneratedInvite,
	type LedgerPeer,
	type LedgerPeerInvite,
	type LedgerPeerRequest,
	type LedgerPeerSearchResult,
	LedgerPeersCard,
} from "#/components/shared";
import {
	useLedgerScreen,
	useLedgerScreenShallow,
} from "./LedgerScreenProvider";

/**
 * Connects the shared `LedgerPeersCard` (torn Yellow Pages strip + on-demand
 * Calling Cards sheet) directly to `PeerManagerStore` and `LedgerScreenStore`
 * on the `/app/` main ledger screen.
 */
export function AppLedgerPeers() {
	const screen = useLedgerScreen();
	const manager = usePeerManager();

	const { selectedPeerId, isRouteLoading } = useLedgerScreenShallow((s) => ({
		selectedPeerId: s.selectedPeerId,
		isRouteLoading: s.isRouteLoading,
	}));

	const {
		overview,
		searchQuery,
		searchResults,
		isSearching,
		searchError,
		activeActionKey,
		latestInvite,
		copiedInviteToken,
		toast,
	} = usePeerManagerShallow((s) => ({
		overview: s.overview,
		searchQuery: s.searchQuery,
		searchResults: s.searchResults,
		isSearching: s.isSearching,
		searchError: s.searchError,
		activeActionKey: s.activeActionKey,
		latestInvite: s.latestInvite,
		copiedInviteToken: s.copiedInviteToken,
		toast: s.toast,
	}));

	// Debounced live @handle search inside the Add peer tab
	useEffect(() => {
		const cleaned = searchQuery.trim().replace(/^@+/, "");
		if (cleaned.length < 2) return;
		const timer = window.setTimeout(() => {
			void manager.search(searchQuery);
		}, 180);
		return () => {
			window.clearTimeout(timer);
		};
	}, [searchQuery, manager]);

	// Surface peer action toasts through the single main-screen AppStatusBar
	useEffect(() => {
		if (!toast) return;
		screen.showToast(toast.kind, toast.message);
		manager.dismissToast();
	}, [toast, screen, manager]);

	const peers = useMemo<LedgerPeer[]>(
		() =>
			overview.accepted.map((item) => ({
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
			})),
		[overview.accepted],
	);

	const incomingRequests = useMemo<LedgerPeerRequest[]>(
		() =>
			overview.incomingRequests.map((req) => ({
				connectionId: req.connectionId,
				peerId: req.peer.id,
				name: req.peer.name,
				handle: req.peer.handle,
				direction: req.direction,
				createdAt: req.createdAt,
			})),
		[overview.incomingRequests],
	);

	const outgoingRequests = useMemo<LedgerPeerRequest[]>(
		() =>
			overview.outgoingRequests.map((req) => ({
				connectionId: req.connectionId,
				peerId: req.peer.id,
				name: req.peer.name,
				handle: req.peer.handle,
				direction: req.direction,
				createdAt: req.createdAt,
			})),
		[overview.outgoingRequests],
	);

	const activeInvites = useMemo<LedgerPeerInvite[]>(
		() =>
			overview.invites.map((inv) => ({
				id: inv.id,
				inviteeLabel: inv.inviteeLabel,
				expiresAt: inv.expiresAt,
				status: inv.status,
				expired: inv.expired,
			})),
		[overview.invites],
	);

	const blockedPeers = useMemo<LedgerBlockedPeer[]>(
		() =>
			overview.blocked.map((item) => ({
				connectionId: item.connectionId,
				peerId: item.peer.id,
				name: item.peer.name,
				handle: item.peer.handle,
				blockedAt: item.blockedAt,
			})),
		[overview.blocked],
	);

	const mappedSearchResults = useMemo<LedgerPeerSearchResult[]>(
		() =>
			searchResults.map((result) => ({
				id: result.id,
				name: result.name,
				handle: result.handle,
				relationship: result.relationship,
				connectionId: result.connectionId,
			})),
		[searchResults],
	);

	const mappedLatestInvite = useMemo<LedgerGeneratedInvite | null>(() => {
		if (!latestInvite) return null;
		return {
			id: latestInvite.invite.id,
			url: latestInvite.url,
			inviteeLabel: latestInvite.invite.inviteeLabel,
			expiresAt: latestInvite.invite.expiresAt,
		};
	}, [latestInvite]);

	const copiedInviteId =
		latestInvite !== null && copiedInviteToken === latestInvite.token
			? latestInvite.invite.id
			: null;

	return (
		<LedgerPeersCard
			peers={peers}
			incomingRequests={incomingRequests}
			outgoingRequests={outgoingRequests}
			activeInvites={activeInvites}
			blockedPeers={blockedPeers}
			selectedPeerId={selectedPeerId}
			isLoading={isRouteLoading}
			busyActionKey={activeActionKey}
			searchQuery={searchQuery}
			searchResults={mappedSearchResults}
			isSearching={isSearching}
			searchError={searchError}
			latestInvite={mappedLatestInvite}
			copiedInviteId={copiedInviteId}
			onSelectPeer={(peer) => screen.selectPeer(peer?.id ?? null)}
			onNewEntryForPeer={(peer) => screen.openNewEntry(peer.id)}
			onAcceptRequest={(connectionId) => {
				void manager.acceptRequest(connectionId);
			}}
			onDeclineRequest={(connectionId) => {
				void manager.declineRequest(connectionId);
			}}
			onCancelRequest={(connectionId) => {
				void manager.cancelRequest(connectionId);
			}}
			onSaveNickname={(peerId, nickname) =>
				manager.saveNickname(peerId, nickname)
			}
			onRemovePeer={(peerId) => {
				void manager.removePeer(peerId).then((ok) => {
					if (ok && selectedPeerId === peerId) {
						screen.selectPeer(null);
					}
				});
			}}
			onBlockPeer={(peerId) => {
				void manager.blockPeer(peerId).then((ok) => {
					if (ok && selectedPeerId === peerId) {
						screen.selectPeer(null);
					}
				});
			}}
			onUnblockPeer={(peerId) => {
				void manager.unblockPeer(peerId);
			}}
			onSearchQueryChange={manager.setSearchQuery}
			onSearchSubmit={(query) => {
				void manager.search(query);
			}}
			onSendRequest={(target, result) => {
				void manager.sendRequest(target, result?.id);
			}}
			onCreateInvite={(label) => {
				void manager.createInvite({ inviteeLabel: label });
			}}
			onCopyInvite={() => {
				void manager.copyLatestInvite();
			}}
			onRevokeInvite={(inviteId) => {
				void manager.revokeInvite(inviteId);
			}}
		/>
	);
}
