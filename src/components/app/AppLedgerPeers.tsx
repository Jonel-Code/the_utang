import { useEffect, useMemo } from "react";
import {
	useDebouncedPeerSearch,
	usePeerManager,
	usePeerManagerShallow,
} from "#/components/peers";
import { LedgerPeersCard } from "#/components/shared";
import {
	useLedgerScreen,
	useLedgerScreenShallow,
} from "./LedgerScreenProvider";
import {
	toLedgerBlockedPeers,
	toLedgerGeneratedInvite,
	toLedgerPeerInvites,
	toLedgerPeerRequests,
	toLedgerPeers,
	toLedgerSearchResults,
} from "./peerViewAdapters";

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

	useDebouncedPeerSearch(manager, searchQuery, true);

	// Surface peer action toasts through the single main-screen AppStatusBar.
	useEffect(() => {
		if (!toast) return;
		screen.showToast(toast.kind, toast.message);
		manager.dismissToast();
	}, [toast, screen, manager]);

	const peers = useMemo(
		() => toLedgerPeers(overview.accepted),
		[overview.accepted],
	);
	const incomingRequests = useMemo(
		() => toLedgerPeerRequests(overview.incomingRequests),
		[overview.incomingRequests],
	);
	const outgoingRequests = useMemo(
		() => toLedgerPeerRequests(overview.outgoingRequests),
		[overview.outgoingRequests],
	);
	const activeInvites = useMemo(
		() => toLedgerPeerInvites(overview.invites),
		[overview.invites],
	);
	const blockedPeers = useMemo(
		() => toLedgerBlockedPeers(overview.blocked),
		[overview.blocked],
	);
	const mappedSearchResults = useMemo(
		() => toLedgerSearchResults(searchResults),
		[searchResults],
	);
	const mappedLatestInvite = useMemo(
		() => toLedgerGeneratedInvite(latestInvite),
		[latestInvite],
	);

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
