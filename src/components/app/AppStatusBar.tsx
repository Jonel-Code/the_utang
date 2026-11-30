import { usePeerManagerShallow } from "#/components/peers";
import { DeskStatusBar } from "#/components/shared";
import { useLedgerScreenShallow } from "./LedgerScreenProvider";

/**
 * Fixed top desk progress bar and floating bottom status/toast pill.
 * Subscribes only to loading/toast state slices — zero props required.
 */
export function AppStatusBar() {
	const { isRouteLoading, screenNetworkLabel, toast } = useLedgerScreenShallow(
		(s) => ({
			isRouteLoading: s.isRouteLoading,
			screenNetworkLabel: s.activeNetworkLabel,
			toast: s.toast,
		}),
	);

	const { peerNetworkLabel } = usePeerManagerShallow((s) => ({
		peerNetworkLabel: s.activeNetworkLabel,
	}));

	const activeNetworkLabel = screenNetworkLabel ?? peerNetworkLabel;
	const isDeskLoading = isRouteLoading || activeNetworkLabel !== null;

	return (
		<DeskStatusBar
			isLoading={isDeskLoading}
			loadingLabel="Loading ledger"
			activeNetworkLabel={activeNetworkLabel}
			toast={toast}
		/>
	);
}
