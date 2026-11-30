import {
	ArrowLeftRight,
	ArrowUpRight,
	CheckCircle2,
	Clock,
	Coins,
	Loader2,
} from "lucide-react";
import type { FormEvent } from "react";
import {
	type EntryPaymentProgress,
	formatEntryDate,
	type LedgerHistoryEntry,
	type LedgerPartialPayment,
} from "#/components/shared";
import { formatCompactCurrency } from "#/components/shared/utils/formatters";

const PENDING_STRIPE_BG =
	"repeating-linear-gradient(135deg, color-mix(in oklab, var(--stamp-warm) 65%, transparent) 0 4px, color-mix(in oklab, var(--stamp-warm) 25%, transparent) 4px 8px)";

function getPaymentDefaultNote(payment: LedgerPartialPayment): string {
	if (payment.note) return payment.note;
	if (payment.kind === "offset") return "Consolidated offset";
	if (payment.status === "pending") return "Pending payment";
	return "Payment";
}

function getPaymentSubmitLabel(
	entryType: LedgerHistoryEntry["type"],
	isSubmitting: boolean,
): string {
	if (isSubmitting) {
		return entryType === "credit" ? "Recording…" : "Sending…";
	}
	return entryType === "credit" ? "Mark received" : "Send repayment";
}

export function EntryProgressCard({
	entry,
	progress,
}: {
	entry: LedgerHistoryEntry;
	progress: EntryPaymentProgress;
}) {
	const isLoan = entry.type === "credit" || entry.type === "borrow";

	return (
		<div className="rounded-xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/50 p-3.5">
			<div className="flex items-baseline justify-between">
				<span className="text-xs font-semibold text-[var(--paper-muted)]">
					Original amount
				</span>
				<span className="text-lg font-extrabold">
					{formatCompactCurrency(entry.amount)}
				</span>
			</div>

			{isLoan ? (
				<>
					<div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
						<div
							className="h-full bg-[var(--stamp-green)] transition-all"
							style={{
								width: `${progress.isFullyPaid ? 100 : progress.progressPercent}%`,
							}}
						/>
						{!progress.isFullyPaid && progress.pendingProgressPercent > 0 ? (
							<div
								className="h-full transition-all"
								style={{
									width: `${progress.pendingProgressPercent}%`,
									backgroundImage: PENDING_STRIPE_BG,
								}}
							/>
						) : null}
					</div>
					<div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-xs text-[var(--paper-muted)]">
						<span>
							Paid:{" "}
							<strong className="text-[var(--paper-ink)]">
								{formatCompactCurrency(
									progress.isFullyPaid ? entry.amount : progress.paidAmount,
								)}
							</strong>
							{progress.hasPendingPayments ? (
								<span className="ml-2 font-semibold text-[var(--stamp-warm)]">
									· Pending: {formatCompactCurrency(progress.pendingAmount)}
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
										{formatCompactCurrency(progress.remainingAmount)}
									</strong>
									{progress.hasPendingPayments ? (
										<span className="ml-1 font-semibold text-[var(--stamp-warm)]">
											(
											{progress.projectedRemainingAmount === 0
												? "all even once accepted"
												: `${formatCompactCurrency(progress.projectedRemainingAmount)} once accepted`}
											)
										</span>
									) : null}
								</>
							)}
						</span>
					</div>
				</>
			) : null}
		</div>
	);
}

export function EntryPaymentsHistory({
	payments,
	onSelectPendingRequest,
}: {
	payments: LedgerPartialPayment[];
	onSelectPendingRequest?: (requestId: string) => void;
}) {
	if (payments.length === 0) return null;

	return (
		<div className="mt-4">
			<h3 className="text-[11px] font-semibold tracking-wider text-[var(--paper-muted)] uppercase">
				Payments &amp; offsets
			</h3>
			<ul className="mt-1.5 space-y-1.5">
				{payments.map((payment) => {
					const isOffset = payment.kind === "offset";
					const isPendingPayment = payment.status === "pending";
					const pendingRequestId =
						isPendingPayment && payment.sourceRequestId
							? payment.sourceRequestId
							: null;
					const canJump = Boolean(pendingRequestId && onSelectPendingRequest);
					const amountPrefix = isPendingPayment ? "⏳ " : isOffset ? "⇄ " : "+";

					const content = (
						<>
							<div className="flex min-w-0 items-center gap-1.5">
								{isPendingPayment ? (
									<Clock className="h-3 w-3 shrink-0 text-[var(--stamp-warm)]" />
								) : isOffset ? (
									<ArrowLeftRight className="h-3 w-3 shrink-0 text-[var(--stamp-warm)]" />
								) : null}
								<span className="truncate font-medium text-[var(--paper-ink)]">
									{getPaymentDefaultNote(payment)}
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
								{amountPrefix}
								{formatCompactCurrency(payment.amount)}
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
									onClick={() => onSelectPendingRequest?.(pendingRequestId)}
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
	);
}

export function RecordPaymentForm({
	entry,
	firstName,
	remainingAmount,
	amountText,
	note,
	error,
	isSubmitting,
	onAmountChange,
	onNoteChange,
	onClose,
	onSubmit,
}: {
	entry: LedgerHistoryEntry;
	firstName: string;
	remainingAmount: number;
	amountText: string;
	note: string;
	error: string | null;
	isSubmitting: boolean;
	onAmountChange: (value: string) => void;
	onNoteChange: (value: string) => void;
	onClose: () => void;
	onSubmit: (e: FormEvent) => void;
}) {
	return (
		<form
			onSubmit={onSubmit}
			className="mt-5 space-y-3 border-t border-dashed border-[var(--paper-border-strong)] pt-4"
		>
			<div className="flex items-center justify-between">
				<span className="text-xs font-bold text-[var(--paper-ink)]">
					{entry.type === "credit"
						? `Record payment from ${firstName}`
						: `Send repayment to ${firstName}`}
				</span>
				<div className="flex gap-1.5">
					{remainingAmount > 2 ? (
						<button
							type="button"
							onClick={() =>
								onAmountChange(
									String(Math.round((remainingAmount / 2) * 100) / 100),
								)
							}
							className="rounded-full border border-[var(--paper-border-strong)] px-2 py-0.5 text-[10px] font-semibold text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
						>
							Half
						</button>
					) : null}
					<button
						type="button"
						onClick={() => onAmountChange(String(remainingAmount))}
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
						max={remainingAmount}
						value={amountText}
						onChange={(e) => onAmountChange(e.target.value)}
						placeholder="0.00"
						aria-label="Payment amount"
						className="w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] py-2 pr-2 pl-6 text-sm font-bold text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
						required
					/>
				</div>
				<input
					type="text"
					value={note}
					onChange={(e) => onNoteChange(e.target.value)}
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

			{error ? (
				<p
					role="alert"
					className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
				>
					{error}
				</p>
			) : null}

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
					{getPaymentSubmitLabel(entry.type, isSubmitting)}
				</button>
			</div>
		</form>
	);
}
