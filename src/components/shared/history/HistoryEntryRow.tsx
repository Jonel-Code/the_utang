import { ChevronDown, Clock, PenTool } from "lucide-react";
import { cn } from "#/lib/utils";
import {
	formatEntryDate,
	getEntryPaymentProgress,
	getSignedAmountForEntry,
	type LedgerHistoryEntry,
} from "../ledger.types";
import { formatCompactCurrency } from "../utils/formatters";
import { PeerAvatar } from "../utils/PeerAvatar";
import { EntryPaymentBreakdown } from "./EntryPaymentBreakdown";
import {
	getPartialPaymentSublabel,
	getPendingProjectionLabel,
} from "./historyCopy";
import { PencilCrossOutOverlay } from "./pencilCrossOut";

export interface HistoryEntryRowProps {
	entry: LedgerHistoryEntry;
	currency: string;
	locale: string;
	interactive: boolean;
	isExpanded: boolean;
	isNewlyWritten: boolean;
	highlightNonce: number;
	pencilFilterId: string;
	onToggleExpand: () => void;
	onClearNewEntryAnimation: () => void;
	onRecordPayment?: (entry: LedgerHistoryEntry) => void;
	onSelectPendingRequest?: (requestId: string) => void;
}

export function HistoryEntryRow({
	entry,
	currency,
	locale,
	interactive,
	isExpanded,
	isNewlyWritten,
	highlightNonce,
	pencilFilterId,
	onToggleExpand,
	onClearNewEntryAnimation,
	onRecordPayment,
	onSelectPendingRequest,
}: HistoryEntryRowProps) {
	const progress = getEntryPaymentProgress(entry);
	const effectiveAmount = progress.hasPayments
		? progress.remainingAmount
		: entry.amount;
	const signedAmount = getSignedAmountForEntry(entry.type, effectiveAmount);
	const isCleared =
		entry.status === "settled" ||
		(progress.hasPayments && progress.remainingAmount === 0);

	const amountToneClass = isCleared
		? "text-[var(--notebook-muted)]"
		: signedAmount >= 0
			? "notebook-amount-credit text-[var(--notebook-credit)]"
			: "notebook-amount-borrow text-[var(--notebook-borrow)]";

	return (
		<li
			key={isNewlyWritten ? `${entry.id}-write-${highlightNonce}` : entry.id}
			onAnimationEnd={
				isNewlyWritten
					? (event) => {
							if (event.target === event.currentTarget) {
								onClearNewEntryAnimation();
							}
						}
					: undefined
			}
			className={cn(
				"relative py-1",
				isNewlyWritten && "notebook-fresh-ink-glow",
			)}
		>
			{isNewlyWritten ? (
				<span
					aria-hidden="true"
					className="notebook-pen-glide pointer-events-none absolute top-1/2 z-20 -mt-2 text-[var(--paper-ink)]"
				>
					<PenTool className="h-4 w-4" />
				</span>
			) : null}

			<button
				type="button"
				tabIndex={interactive ? undefined : -1}
				aria-expanded={interactive ? isExpanded : undefined}
				onClick={interactive ? onToggleExpand : undefined}
				className={cn(
					"block w-full cursor-pointer px-2 py-2.5 text-left transition-colors hover:bg-[var(--notebook-paper-alt)]/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--paper-ink)]",
					isNewlyWritten && "notebook-ink-write",
				)}
			>
				<div
					className={cn(
						"relative flex items-center justify-between gap-3",
						isCleared && "opacity-85",
					)}
				>
					{isCleared ? (
						<PencilCrossOutOverlay
							entryId={entry.id}
							filterId={pencilFilterId}
							animate={isNewlyWritten}
						/>
					) : null}

					<div className="flex min-w-0 items-center gap-3">
						<PeerAvatar
							name={entry.counterpartyName}
							className="h-8 w-8 rounded-none border border-[var(--paper-border-strong)] text-[11px] font-bold"
						/>
						<div className="min-w-0">
							<p className="truncate text-sm font-bold text-[var(--notebook-ink)]">
								{entry.counterpartyName}
							</p>
							<p className="hand-note truncate text-[0.95rem] text-[var(--notebook-muted)]">
								{entry.note}
							</p>
						</div>
					</div>

					<span
						aria-hidden="true"
						className={cn(
							"hidden h-px flex-1 border-b border-dotted border-[var(--paper-border-strong)] sm:block",
							isCleared && "opacity-25",
						)}
					/>

					<div className="flex shrink-0 items-center gap-2 text-right">
						<div>
							{progress.hasPayments ? (
								<>
									<p
										className={cn(
											"hand-display text-2xl leading-none font-bold tabular-nums",
											amountToneClass,
										)}
									>
										{progress.remainingAmount === 0
											? formatCompactCurrency(
													progress.totalAmount,
													currency,
													locale,
												)
											: `${formatCompactCurrency(
													progress.remainingAmount,
													currency,
													locale,
												)} left`}
									</p>
									<p className="mt-1 text-xs font-medium text-[var(--notebook-muted)] tabular-nums">
										{getPartialPaymentSublabel(progress, currency, locale)}
									</p>
								</>
							) : (
								<>
									<p
										className={cn(
											"hand-display text-2xl leading-none font-bold tabular-nums",
											amountToneClass,
										)}
									>
										{formatCompactCurrency(signedAmount, currency, locale, {
											showSign: true,
										})}
									</p>
									{progress.hasPendingPayments && !isCleared ? (
										<p className="mt-1 inline-flex items-center justify-end gap-1 text-[11px] font-semibold text-[var(--notebook-borrow)] tabular-nums">
											<Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
											<span>
												{getPendingProjectionLabel(progress, currency, locale)}
											</span>
										</p>
									) : (
										<p className="mt-1 text-xs font-medium text-[var(--notebook-muted)]">
											{formatEntryDate(entry.occurredAt, locale)}
										</p>
									)}
								</>
							)}
						</div>
						<ChevronDown
							className={cn(
								"h-4 w-4 text-[var(--notebook-muted)] transition-transform duration-200",
								isExpanded && "rotate-180",
							)}
							aria-hidden="true"
						/>
					</div>
				</div>
			</button>

			{isExpanded ? (
				<EntryPaymentBreakdown
					entry={entry}
					progress={progress}
					currency={currency}
					locale={locale}
					interactive={interactive}
					onSelectPendingRequest={onSelectPendingRequest}
				/>
			) : null}

			{isExpanded &&
			onRecordPayment &&
			!isCleared &&
			(entry.type === "credit" || entry.type === "borrow") ? (
				<div className="mt-1.5 mb-2 ml-2 flex justify-end px-2 sm:ml-11">
					<button
						type="button"
						onClick={() => onRecordPayment(entry)}
						className="receipt-btn inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--notebook-ink)] px-3.5 py-1.5 text-[11px] font-bold text-[var(--notebook-paper)] transition hover:opacity-90"
					>
						{entry.type === "credit"
							? "Record payment received"
							: "Log repayment"}
					</button>
				</div>
			) : null}
		</li>
	);
}
