import { X } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { cn } from "#/lib/utils";
import type { PaperStyle } from "./PaperShaderCanvas";
import { ReceiptPaper } from "./ReceiptPaper";

export interface PaperModalProps {
	open: boolean;
	onClose: () => void;
	/** Accessible dialog name (`aria-label` on the outer `role="dialog"`). */
	ariaLabel: string;
	/** Eyebrow text rendered above the title. */
	eyebrow: ReactNode;
	/** Main dialog heading. */
	title: ReactNode;
	/** Optional right-aligned element beside the title/eyebrow (before the close button). */
	headerExtra?: ReactNode;
	/** When true, displays the top ink loader bar and prevents dismissal. */
	isBusy?: boolean;
	busyLabel?: string;
	/** Visual paper style (defaults to `"receipt"`). */
	paperStyle?: PaperStyle;
	tornBottom?: boolean;
	tearSeed?: number;
	maxWidthClassName?: string;
	bodyClassName?: string;
	children: ReactNode;
}

/**
 * Shared accessible modal wrapper rendered on procedural `ReceiptPaper`.
 * Used by `NewEntryDialog`, `EntryDetailDialog`, and `ConnectPeerDialog` so all
 * desk dialogs share consistent backdrop, Escape handling, loading bar, and header chrome.
 */
export function PaperModal({
	open,
	onClose,
	ariaLabel,
	eyebrow,
	title,
	headerExtra,
	isBusy = false,
	busyLabel = "Saving",
	paperStyle = "receipt",
	tornBottom = true,
	tearSeed,
	maxWidthClassName = "max-w-md",
	bodyClassName = "px-5 pt-5 pb-7 sm:px-6",
	children,
}: PaperModalProps) {
	useEffect(() => {
		if (!open) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape" && !isBusy) {
				onClose();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [open, isBusy, onClose]);

	if (!open) return null;

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
			role="dialog"
			aria-modal="true"
			aria-label={ariaLabel}
		>
			<div className={cn("modal-pop relative w-full", maxWidthClassName)}>
				<ReceiptPaper
					paperStyle={paperStyle}
					tornBottom={tornBottom}
					tearSeed={tearSeed}
					animateEntry={false}
					bodyClassName={bodyClassName}
				>
					{isBusy ? (
						<div
							role="progressbar"
							aria-label={busyLabel}
							className="ink-loader-bar -mx-5 -mt-5 mb-4 h-1 sm:-mx-6"
						/>
					) : null}

					<div className="mb-4 flex items-start justify-between gap-3">
						<div className="min-w-0">
							<p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--paper-muted)] uppercase">
								{eyebrow}
							</p>
							<h2 className="hand-display mt-0.5 text-2xl font-bold leading-tight text-[var(--paper-ink)]">
								{title}
							</h2>
						</div>
						<div className="flex shrink-0 items-center gap-2">
							{headerExtra}
							<button
								type="button"
								onClick={onClose}
								disabled={isBusy}
								className="rounded-sm p-1 text-[var(--paper-muted)] transition hover:bg-[var(--paper-ink)]/5 hover:text-[var(--paper-ink)] disabled:opacity-40"
								aria-label="Close dialog"
							>
								<X className="h-4 w-4" />
							</button>
						</div>
					</div>

					{children}
				</ReceiptPaper>
			</div>
		</div>
	);
}
