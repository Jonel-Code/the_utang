import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

export interface DeskStatusToast {
	kind: "ok" | "error";
	message: string;
}

export interface DeskStatusBarProps {
	isLoading: boolean;
	loadingLabel?: string;
	activeNetworkLabel: string | null;
	toast: DeskStatusToast | null;
}

/**
 * Shared fixed top ink-loader bar and floating bottom status/toast pill.
 * Uses `<div role="alert">` for error toasts and `<output>` for polite confirmations.
 */
export function DeskStatusBar({
	isLoading,
	loadingLabel = "Loading",
	activeNetworkLabel,
	toast,
}: DeskStatusBarProps) {
	return (
		<>
			{isLoading ? (
				<div
					role="progressbar"
					aria-label={activeNetworkLabel ?? loadingLabel}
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
				toast.kind === "error" ? (
					<div
						role="alert"
						className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-rose-500/40 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 shadow-lg dark:bg-rose-950 dark:text-rose-200"
					>
						<AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
						<span className="truncate">{toast.message}</span>
					</div>
				) : (
					<output className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--stamp-green)]/40 bg-[var(--paper)] px-4 py-2.5 text-xs font-semibold text-[var(--paper-ink)] shadow-lg">
						<CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--stamp-green)]" />
						<span className="truncate">{toast.message}</span>
					</output>
				)
			) : null}
		</>
	);
}
