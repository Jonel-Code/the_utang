import { useMemo } from "react";
import { usePeerManagerShallow } from "#/components/peers";
import {
	LedgerHistoryList,
	LedgerSummaryCard,
	LedgerUpdateRequestCard,
} from "#/components/shared";
import { AppLedgerPeers } from "./AppLedgerPeers";
import { useLedgerScreenShallow } from "./LedgerScreenProvider";

/**
 * Renders the main desk ledger widgets bound automatically via `<LedgerDeskProvider>`
 * and `<PeerManagerProvider>`. The torn Yellow Pages peer strip sits directly on top
 * of `LedgerHistoryList` and filters the notebook when a calling card is selected.
 */
export function AppLedgerDesk() {
	const {
		activeUserId,
		hasPendingRequests,
		isRouteLoading,
		selectedPeerId,
		history,
	} = useLedgerScreenShallow((s) => ({
		activeUserId: s.overview.activeUser.id,
		hasPendingRequests: s.overview.pendingRequests.length > 0,
		isRouteLoading: s.isRouteLoading,
		selectedPeerId: s.selectedPeerId,
		history: s.overview.history,
	}));

	const { acceptedPeers } = usePeerManagerShallow((s) => ({
		acceptedPeers: s.overview.accepted,
	}));

	const selectedPeer = useMemo(
		() =>
			selectedPeerId
				? (acceptedPeers.find((item) => item.peer.id === selectedPeerId) ??
					null)
				: null,
		[acceptedPeers, selectedPeerId],
	);

	const filteredHistory = useMemo(() => {
		if (!selectedPeer) return undefined;
		const targetHandle = selectedPeer.peer.handle.toLowerCase();
		const targetName = selectedPeer.peer.name.toLowerCase();
		const targetDisplay = selectedPeer.displayName.toLowerCase();
		return history.filter((entry) => {
			if (entry.counterpartyHandle) {
				return entry.counterpartyHandle.toLowerCase() === targetHandle;
			}
			const lower = entry.counterpartyName.toLowerCase();
			return lower === targetName || lower === targetDisplay;
		});
	}, [history, selectedPeer]);

	return (
		<div
			className={`space-y-5 transition-opacity duration-200 ${
				isRouteLoading ? "pointer-events-none opacity-65" : ""
			}`}
		>
			<LedgerSummaryCard key={`summary-${activeUserId}`} />

			{hasPendingRequests ? (
				<LedgerUpdateRequestCard key={`requests-${activeUserId}`} />
			) : null}

			<div className="space-y-3">
				<AppLedgerPeers />

				<LedgerHistoryList
					key={`history-${activeUserId}`}
					title={selectedPeer ? `${selectedPeer.displayName}'s tab` : "Recent"}
					entries={filteredHistory}
				/>
			</div>
		</div>
	);
}
