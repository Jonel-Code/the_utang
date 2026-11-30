import { type ReactNode, type RefObject, useEffect } from "react";
import type { LedgerPeersPresentation } from "../LedgerPeersCard";
import { ReceiptPaper } from "../ReceiptPaper";

export interface CallingCardSheetShellProps {
	isOpen: boolean;
	presentation: LedgerPeersPresentation;
	title: string;
	sheetTitleId: string;
	closeButtonRef: RefObject<HTMLButtonElement | null>;
	onClose: () => void;
	children: ReactNode;
}

/**
 * Dual presentation shell for the Calling Cards directory:
 * - `"inline"`: unfolds directly below the Yellow Pages strip.
 * - `"sheet"`: mobile-first slide-up bottom sheet dialog with Escape dismiss,
 *   body scroll lock, and initial close-button focus.
 */
export function CallingCardSheetShell({
	isOpen,
	presentation,
	title,
	sheetTitleId,
	closeButtonRef,
	onClose,
	children,
}: CallingCardSheetShellProps) {
	useEffect(() => {
		if (!isOpen || presentation !== "sheet") return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				onClose();
			}
		};
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		window.addEventListener("keydown", onKeyDown);
		const focusRaf = window.requestAnimationFrame(() => {
			closeButtonRef.current?.focus();
		});
		return () => {
			window.cancelAnimationFrame(focusRaf);
			document.body.style.overflow = prevOverflow;
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [isOpen, presentation, onClose, closeButtonRef]);

	if (!isOpen) return null;

	if (presentation === "inline") {
		return (
			<ReceiptPaper
				paperStyle="receipt"
				tornBottom={false}
				tornTop={false}
				animateEntry={false}
				ariaLabel={title}
				className="sheet-slide-up"
				bodyClassName="px-5 py-4 sm:px-6 sm:py-5"
			>
				{children}
			</ReceiptPaper>
		);
	}

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-labelledby={sheetTitleId}
			className="sheet-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
		>
			<button
				type="button"
				tabIndex={-1}
				aria-label="Close calling cards sheet"
				onClick={onClose}
				className="fixed inset-0 cursor-default bg-transparent"
			/>
			<div className="sheet-slide-up relative z-10 w-full max-w-lg sm:max-w-md">
				<ReceiptPaper
					paperStyle="receipt"
					tornBottom={false}
					tornTop={false}
					animateEntry={false}
					ariaLabel={title}
					bodyClassName="flex max-h-[84dvh] flex-col px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-5 sm:pb-5"
				>
					<div
						aria-hidden="true"
						className="mx-auto mb-3 h-1 w-10 bg-[var(--paper-border-strong)] sm:hidden"
					/>
					{children}
				</ReceiptPaper>
			</div>
		</div>
	);
}
