import { CheckCircle2, Loader2 } from "lucide-react";
import { usePeerManagerShallow } from "#/components/peers";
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
		<>
			{isDeskLoading ? (
				<div
					role="progressbar"
					aria-label={activeNetworkLabel ?? "Loading ledger"}
					className="ink-loader-bar fixed inset-x-0 top-0 z-50 h-1"
				/>
			) : null}

			{activeNetworkLabel ? (
				<output
					aria-live="polite"
					className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-4 py-2.5 text-xs font-semibold text-[var(--paper-ink)] shadow-lg"
				>
					<Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--stamp-green)]" />
					<span className="truncate">{activeNetworkLabel}</span>
				</output>
			) : toast ? (
				<output
					className={`fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold shadow-lg ${
						toast.kind === "error"
							? "border-rose-500/40 bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200"
							: "border-[var(--stamp-green)]/40 bg-[var(--paper)] text-[var(--paper-ink)]"
					}`}
				>
					<CheckCircle2
						className={`h-4 w-4 shrink-0 ${
							toast.kind === "error"
								? "text-rose-600 dark:text-rose-400"
								: "text-[var(--stamp-green)]"
						}`}
					/>
					<span className="truncate">{toast.message}</span>
				</output>
			) : null}
		</>
	);
}
