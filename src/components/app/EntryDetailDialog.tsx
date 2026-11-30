import {
	ArrowLeftRight,
	ArrowUpRight,
	CheckCircle2,
	Clock,
	Coins,
	Loader2,
	X,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import {
	formatEntryDate,
	formatLedgerCurrency,
	getEntryPaymentProgress,
	type LedgerHistoryEntry,
	ReceiptPaper,
} from "#/components/shared";

export interface EntryDetailDialogProps {
	entry: LedgerHistoryEntry | null;
	isSubmitting?: boolean;
	onClose: () => void;
	onSelectPendingRequest?: (requestId: string) => void;
	onRecordPayment: (payload: {
		transactionId: string;
		amount: number;
		note: string;
	}) => Promise<void>;
}

export function EntryDetailDialog({
	entry,
	isSubmitting = false,
	onClose,
	onSelectPendingRequest,
	onRecordPayment,
}: EntryDetailDialogProps) {
	const [amountText, setAmountText] = useState("");
	const [note, setNote] = useState("");
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!entry) return;
		const progress = getEntryPaymentProgress(entry);
		const suggestedAmount =
			progress.projectedRemainingAmount > 0
				? progress.projectedRemainingAmount
				: progress.remainingAmount;
		setAmountText(suggestedAmount > 0 ? String(suggestedAmount) : "");
		setNote("");
		setError(null);
	}, [entry]);

	if (!entry) return null;

	const progress = getEntryPaymentProgress(entry);
	const canRecordPayment =
		(entry.type === "credit" || entry.type === "borrow") &&
		!progress.isFullyPaid &&
		progress.remainingAmount > 0;

	const firstName =
		entry.counterpartyName.trim().split(/\s+/)[0] || entry.counterpartyName;

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault();
		setError(null);

		const parsedAmount = Number.parseFloat(amountText);
		if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
			setError("Enter a payment amount greater than $0.");
			return;
		}
		if (parsedAmount > progress.remainingAmount + 0.005) {
			setError(
				`Payment cannot exceed the remaining ${formatLedgerCurrency(progress.remainingAmount)}.`,
			);
			return;
		}

		try {
			await onRecordPayment({
				transactionId: entry.id,
				amount: parsedAmount,
				note: note.trim() || "Partial payment",
			});
			onClose();
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Could not record payment.",
			);
		}
	};

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
			role="dialog"
			aria-modal="true"
			aria-label="Ledger entry details"
		>
			<div className="modal-pop w-full max-w-md">
				<ReceiptPaper
					paperStyle="receipt"
					tornBottom={false}
					enableShader={false}
					animateEntry={false}
					ariaLabel="Ledger entry details"
					ariaBusy={isSubmitting}
					bodyClassName="relative overflow-hidden px-6 py-6"
				>
					{isSubmitting ? (
						<div
							aria-hidden="true"
							className="ink-loader-bar absolute inset-x-0 top-0 h-1"
						/>
					) : null}
					<div className="flex items-start justify-between gap-3">
						<div>
							<p className="text-[11px] font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
								{entry.type === "credit"
									? `You lent to ${entry.counterpartyName}`
									: entry.type === "borrow"
										? `You borrowed from ${entry.counterpartyName}`
										: `Repayment with ${entry.counterpartyName}`}
							</p>
							<h2 className="hand-display mt-0.5 text-3xl font-bold tracking-tight">
								{entry.note || "Shared tab"}
							</h2>
							<p className="mt-0.5 text-xs text-[var(--paper-muted)]">
								{formatEntryDate(entry.occurredAt)} ·{" "}
								{entry.counterpartyHandle
									? `@${entry.counterpartyHandle}`
									: entry.counterpartyName}
							</p>
						</div>
						<button
							type="button"
							onClick={onClose}
							aria-label="Close dialog"
							className="rounded-full p-1.5 text-[var(--paper-muted)] transition hover:bg-black/5 hover:text-[var(--paper-ink)] dark:hover:bg-white/10"
						>
							<X className="h-4 w-4" />
						</button>
					</div>

					{/* Amount + progress summary */}
					<div className="mt-4 rounded-xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/50 p-3.5">
						<div className="flex items-baseline justify-between">
							<span className="text-xs font-semibold text-[var(--paper-muted)]">
								Original amount
							</span>
							<span className="text-lg font-extrabold">
								{formatLedgerCurrency(entry.amount, "USD", "en-US", {
									compactDecimals: true,
								})}
							</span>
						</div>

						{(entry.type === "credit" || entry.type === "borrow") && (
							<>
								<div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
									<div
										className="h-full bg-[var(--stamp-green)] transition-all"
										style={{
											width: `${progress.isFullyPaid ? 100 : progress.progressPercent}%`,
										}}
									/>
									{!progress.isFullyPaid &&
									progress.pendingProgressPercent > 0 ? (
										<div
											className="h-full transition-all"
											style={{
												width: `${progress.pendingProgressPercent}%`,
												backgroundImage:
													"repeating-linear-gradient(135deg, color-mix(in oklab, var(--stamp-warm) 65%, transparent) 0 4px, color-mix(in oklab, var(--stamp-warm) 25%, transparent) 4px 8px)",
											}}
										/>
									) : null}
								</div>
								<div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-xs text-[var(--paper-muted)]">
									<span>
										Paid:{" "}
										<strong className="text-[var(--paper-ink)]">
											{formatLedgerCurrency(
												progress.isFullyPaid
													? entry.amount
													: progress.paidAmount,
												"USD",
												"en-US",
												{ compactDecimals: true },
											)}
										</strong>
										{progress.hasPendingPayments ? (
											<span className="ml-2 font-semibold text-[var(--stamp-warm)]">
												· Pending:{" "}
												{formatLedgerCurrency(
													progress.pendingAmount,
													"USD",
													"en-US",
													{ compactDecimals: true },
												)}
											</span>
										) : null}
									</span>
									<span>
										{progress.isFullyPaid ? (
											<span className="inline-flex items-center gap-1 font-semibold text-[var(--stamp-green)]">
												<CheckCircle2 className="h-3.5 w-3.5" />
												All settled
											</span>
										) : (
											<>
												Left:{" "}
												<strong className="text-[var(--paper-ink)]">
													{formatLedgerCurrency(
														progress.remainingAmount,
														"USD",
														"en-US",
														{ compactDecimals: true },
													)}
												</strong>
												{progress.hasPendingPayments ? (
													<span className="ml-1 font-semibold text-[var(--stamp-warm)]">
														(
														{progress.projectedRemainingAmount === 0
															? "all even once accepted"
															: `${formatLedgerCurrency(
																	progress.projectedRemainingAmount,
																	"USD",
																	"en-US",
																	{ compactDecimals: true },
																)} once accepted`}
														)
													</span>
												) : null}
											</>
										)}
									</span>
								</div>
							</>
						)}
					</div>

					{/* Recorded payments & cross-transaction offsets list */}
					{entry.payments && entry.payments.length > 0 && (
						<div className="mt-4">
							<h3 className="text-[11px] font-semibold tracking-wider text-[var(--paper-muted)] uppercase">
								Payments & offsets
							</h3>
							<ul className="mt-1.5 space-y-1.5">
								{entry.payments.map((payment) => {
									const isOffset = payment.kind === "offset";
									const isPendingPayment = payment.status === "pending";
									const pendingRequestId =
										isPendingPayment && payment.sourceRequestId
											? payment.sourceRequestId
											: null;
									const canJump = Boolean(
										pendingRequestId && onSelectPendingRequest,
									);

									const content = (
										<>
											<div className="flex min-w-0 items-center gap-1.5">
												{isPendingPayment ? (
													<Clock className="h-3 w-3 shrink-0 text-[var(--stamp-warm)]" />
												) : isOffset ? (
													<ArrowLeftRight className="h-3 w-3 shrink-0 text-[var(--stamp-warm)]" />
												) : null}
												<span className="truncate font-medium text-[var(--paper-ink)]">
													{payment.note ||
														(isOffset
															? "Consolidated offset"
															: isPendingPayment
																? "Pending payment"
																: "Payment")}
												</span>
												{isPendingPayment ? (
													<span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-dashed border-[var(--stamp-warm)]/60 bg-[var(--stamp-warm)]/10 px-1 py-0.5 text-[9px] font-bold text-[var(--stamp-warm)] uppercase">
														{canJump ? "Review" : "Pending"}
														{canJump ? (
															<ArrowUpRight className="h-2.5 w-2.5 stroke-[2.5]" />
														) : null}
													</span>
												) : null}
												<span className="shrink-0 text-[var(--paper-muted)]">
													{formatEntryDate(payment.paidAt)}
												</span>
											</div>
											<span
												className={`shrink-0 font-bold ${
													isPendingPayment || isOffset
														? "text-[var(--stamp-warm)]"
														: "text-[var(--stamp-green)]"
												} ${canJump ? "underline decoration-dashed underline-offset-2" : ""}`}
											>
												{isPendingPayment ? "⏳ " : isOffset ? "⇄ " : "+"}
												{formatLedgerCurrency(payment.amount, "USD", "en-US", {
													compactDecimals: true,
												})}
											</span>
										</>
									);

									return (
										<li
											key={payment.id}
											className="border-b border-dotted border-[var(--paper-border)] pb-1.5 text-xs"
										>
											{canJump && pendingRequestId ? (
												<button
													type="button"
													onClick={() =>
														onSelectPendingRequest?.(pendingRequestId)
													}
													className="-mx-1.5 flex w-[calc(100%+0.75rem)] cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 py-0.5 text-left transition-colors hover:bg-[var(--stamp-warm)]/10"
												>
													{content}
												</button>
											) : (
												<div className="flex items-center justify-between gap-2">
													{content}
												</div>
											)}
										</li>
									);
								})}
							</ul>
						</div>
					)}

					{/* Record a partial or full repayment */}
					{canRecordPayment && (
						<form
							onSubmit={handleSubmit}
							className="mt-5 space-y-3 border-t border-dashed border-[var(--paper-border-strong)] pt-4"
						>
							<div className="flex items-center justify-between">
								<span className="text-xs font-bold text-[var(--paper-ink)]">
									{entry.type === "credit"
										? `Record payment from ${firstName}`
										: `Send repayment to ${firstName}`}
								</span>
								<div className="flex gap-1.5">
									{progress.remainingAmount > 2 && (
										<button
											type="button"
											onClick={() =>
												setAmountText(
													String(
														Math.round((progress.remainingAmount / 2) * 100) /
															100,
													),
												)
											}
											className="rounded-full border border-[var(--paper-border-strong)] px-2 py-0.5 text-[10px] font-semibold text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
										>
											Half
										</button>
									)}
									<button
										type="button"
										onClick={() =>
											setAmountText(String(progress.remainingAmount))
										}
										className="rounded-full border border-[var(--paper-border-strong)] px-2 py-0.5 text-[10px] font-semibold text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
									>
										Full
									</button>
								</div>
							</div>

							<div className="grid grid-cols-5 gap-2">
								<div className="relative col-span-2">
									<span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-bold text-[var(--paper-muted)]">
										$
									</span>
									<input
										type="number"
										inputMode="decimal"
										step="0.01"
										min="0.01"
										max={progress.remainingAmount}
										value={amountText}
										onChange={(e) => setAmountText(e.target.value)}
										placeholder="0.00"
										aria-label="Payment amount"
										className="w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] py-2 pr-2 pl-6 text-sm font-bold text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
										required
									/>
								</div>
								<input
									type="text"
									value={note}
									onChange={(e) => setNote(e.target.value)}
									placeholder="Note (e.g. Venmo, cash)"
									aria-label="Payment note"
									className="col-span-3 rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
								/>
							</div>

							<p className="text-[11px] text-[var(--paper-muted)]">
								{entry.type === "credit"
									? "Logged immediately as received and deducted from their tab."
									: `Sends a repayment slip for ${firstName} to confirm.`}
							</p>

							{error && (
								<p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
									{error}
								</p>
							)}

							<div className="flex justify-end gap-2 pt-1">
								<button
									type="button"
									onClick={onClose}
									disabled={isSubmitting}
									className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--paper-muted)] hover:bg-black/5 dark:hover:bg-white/10"
								>
									Close
								</button>
								<button
									type="submit"
									disabled={isSubmitting}
									className="inline-flex items-center gap-1.5 rounded-full bg-[var(--stamp-green)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-60 dark:text-[#0f1a14]"
								>
									{isSubmitting ? (
										<Loader2 className="h-3.5 w-3.5 animate-spin" />
									) : (
										<Coins className="h-3.5 w-3.5" />
									)}
									{isSubmitting
										? entry.type === "credit"
											? "Recording…"
											: "Sending…"
										: entry.type === "credit"
											? "Mark received"
											: "Send repayment"}
								</button>
							</div>
						</form>
					)}

					{!canRecordPayment && (
						<div className="mt-5 flex justify-end border-t border-dashed border-[var(--paper-border-strong)] pt-4">
							<button
								type="button"
								onClick={onClose}
								className="rounded-full bg-[var(--paper-ink)] px-5 py-2 text-xs font-semibold text-[var(--paper)]"
							>
								Done
							</button>
						</div>
					)}
				</ReceiptPaper>
			</div>
		</div>
	);
}
