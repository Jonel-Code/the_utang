import {
	ArrowLeftRight,
	ArrowUpRight,
	Check,
	Circle,
	Clock,
} from "lucide-react";
import { cn } from "#/lib/utils";
import {
	type EntryPaymentProgress,
	formatEntryDate,
	type LedgerHistoryEntry,
	type LedgerPartialPayment,
} from "../ledger.types";
import { formatCompactCurrency } from "../utils/formatters";
import { getEntryStorySummary } from "./historyCopy";

const NOTEBOOK_PENDING_STRIPE_BG =
	"repeating-linear-gradient(135deg, color-mix(in oklab, var(--notebook-borrow) 68%, transparent) 0 4px, color-mix(in oklab, var(--notebook-borrow) 26%, transparent) 4px 8px)";

function getPaymentVerb(payment: LedgerPartialPayment): string {
	const isPending = payment.status === "pending";
	const isOffset = payment.kind === "offset";
	if (isPending) return isOffset ? "Pending offset " : "Pending ";
	return isOffset ? "Offset " : "Paid ";
}

export interface EntryPaymentBreakdownProps {
	entry: LedgerHistoryEntry;
	progress: EntryPaymentProgress;
	currency: string;
	locale: string;
	interactive: boolean;
	onSelectPendingRequest?: (requestId: string) => void;
}

export function EntryPaymentBreakdown({
	entry,
	progress,
	currency,
	locale,
	interactive,
	onSelectPendingRequest,
}: EntryPaymentBreakdownProps) {
	return (
		<div className="mx-2 mt-1 mb-2 space-y-2.5 border-l-2 border-dashed border-[var(--paper-border-strong)] bg-[var(--notebook-paper-alt)]/75 px-3.5 py-2.5 text-xs text-[var(--notebook-muted)] sm:ml-11">
			<p className="hand-note text-sm font-medium text-[var(--notebook-ink)]">
				{getEntryStorySummary(entry, currency, locale)}
			</p>

			{progress.hasPayments || progress.hasPendingPayments ? (
				<>
					<div
						role="img"
						aria-label={
							progress.hasPendingPayments
								? `${Math.round(progress.progressPercent)}% confirmed, ${Math.round(progress.pendingProgressPercent)}% pending`
								: `${Math.round(progress.progressPercent)}% paid back`
						}
						className="flex h-2 w-full overflow-hidden border border-[var(--paper-border-strong)] bg-[var(--notebook-paper)]"
					>
						{progress.progressPercent > 0 ? (
							<div
								className="h-full bg-[var(--notebook-credit)] transition-[width] duration-300"
								style={{ width: `${progress.progressPercent}%` }}
							/>
						) : null}
						{progress.pendingProgressPercent > 0 ? (
							<div
								className="h-full transition-[width] duration-300"
								style={{
									width: `${progress.pendingProgressPercent}%`,
									backgroundImage: NOTEBOOK_PENDING_STRIPE_BG,
								}}
							/>
						) : null}
					</div>

					<ul className="space-y-1.5 pt-0.5">
						{entry.payments?.map((payment) => {
							const isOffset = payment.kind === "offset";
							const isPendingPayment = payment.status === "pending";
							const pendingRequestId =
								isPendingPayment && payment.sourceRequestId
									? payment.sourceRequestId
									: null;
							const canNavigateToRequest = Boolean(
								interactive && pendingRequestId && onSelectPendingRequest,
							);

							const rowInner = (
								<>
									<span className="flex min-w-0 items-center gap-2">
										<span
											className={cn(
												"flex h-4 w-4 shrink-0 items-center justify-center border",
												isPendingPayment
													? "border-dashed border-[var(--notebook-borrow)]/70 bg-[var(--notebook-borrow)]/15 text-[var(--notebook-borrow)]"
													: isOffset
														? "border-[var(--notebook-borrow)]/55 bg-[var(--notebook-borrow)]/15 text-[var(--notebook-borrow)]"
														: "border-[var(--notebook-credit)]/50 bg-[var(--notebook-credit)]/15 text-[var(--notebook-credit)]",
											)}
										>
											{isPendingPayment ? (
												<Clock
													className="h-2.5 w-2.5 stroke-[2.5]"
													aria-hidden="true"
												/>
											) : isOffset ? (
												<ArrowLeftRight
													className="h-2.5 w-2.5 stroke-[2.5]"
													aria-hidden="true"
												/>
											) : (
												<Check
													className="h-2.5 w-2.5 stroke-[2.5]"
													aria-hidden="true"
												/>
											)}
										</span>
										<span className="truncate text-[var(--notebook-ink)]">
											{getPaymentVerb(payment)}
											<span
												className={cn(
													"font-extrabold tabular-nums",
													canNavigateToRequest &&
														"text-[var(--notebook-borrow)] underline decoration-dashed underline-offset-2",
												)}
											>
												{formatCompactCurrency(
													payment.amount,
													currency,
													locale,
												)}
											</span>
											{payment.note ? ` · ${payment.note}` : ""}
										</span>
									</span>
									<span className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-[var(--notebook-muted)]">
										{isPendingPayment ? (
											<span className="inline-flex items-center gap-0.5 border border-dashed border-[var(--notebook-borrow)]/65 bg-[var(--notebook-borrow)]/15 px-1.5 py-0.5 text-[10px] font-bold text-[var(--notebook-borrow)] uppercase transition-colors group-hover/pending:bg-[var(--notebook-borrow)]/25">
												{canNavigateToRequest ? "Review" : "Pending"}
												{canNavigateToRequest ? (
													<ArrowUpRight
														className="h-2.5 w-2.5 stroke-[2.5]"
														aria-hidden="true"
													/>
												) : null}
											</span>
										) : null}
										<span>{formatEntryDate(payment.paidAt, locale)}</span>
									</span>
								</>
							);

							return (
								<li key={payment.id}>
									{canNavigateToRequest && pendingRequestId ? (
										<button
											type="button"
											onClick={() => onSelectPendingRequest?.(pendingRequestId)}
											title="Jump to pending update request"
											className="group/pending -mx-1.5 flex w-[calc(100%+0.75rem)] cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-[var(--notebook-borrow)]/12 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--notebook-borrow)]"
										>
											{rowInner}
										</button>
									) : (
										<div
											className={cn(
												"flex items-center justify-between gap-2 py-0.5",
												isPendingPayment && "opacity-90",
											)}
										>
											{rowInner}
										</div>
									)}
								</li>
							);
						})}

						{progress.remainingAmount > 0 ? (
							<li className="flex items-center justify-between gap-2 pt-0.5 font-medium text-[var(--notebook-ink)]/90">
								<span className="flex flex-wrap items-center gap-2">
									<Circle
										className="h-3.5 w-3.5 shrink-0 text-[var(--notebook-muted)]"
										aria-hidden="true"
									/>
									<span>
										<span className="font-extrabold text-[var(--notebook-ink)] tabular-nums">
											{formatCompactCurrency(
												progress.remainingAmount,
												currency,
												locale,
											)}
										</span>{" "}
										still left
										{progress.hasPendingPayments ? (
											<span className="font-semibold text-[var(--notebook-borrow)] tabular-nums">
												{" "}
												·{" "}
												{progress.projectedRemainingAmount === 0
													? "all even once accepted"
													: `${formatCompactCurrency(
															progress.projectedRemainingAmount,
															currency,
															locale,
														)} left once accepted`}
											</span>
										) : null}
									</span>
								</span>
							</li>
						) : null}
					</ul>
				</>
			) : null}
		</div>
	);
}
