import {
	LedgerHistoryList,
	LedgerSummaryCard,
	LedgerUpdateRequestCard,
} from "#/components/shared";
import { useLedgerScreenShallow } from "./LedgerScreenProvider";

/**
 * Renders the three shared ledger widgets bound automatically via `<LedgerDeskProvider>`.
 * Zero props or hook callbacks needed in the JSX template.
 */
export function AppLedgerDesk() {
	const { activeUserId, hasPendingRequests, isRouteLoading } =
		useLedgerScreenShallow((s) => ({
			activeUserId: s.overview.activeUser.id,
			hasPendingRequests: s.overview.pendingRequests.length > 0,
			isRouteLoading: s.isRouteLoading,
		}));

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

			<LedgerHistoryList key={`history-${activeUserId}`} />
		</div>
	);
}
