import { type FormEvent, useEffect, useState } from "react";
import {
	formatEntryDate,
	formatLedgerCurrency,
	getEntryPaymentProgress,
	type LedgerHistoryEntry,
	PaperModal,
} from "#/components/shared";
import {
	getErrorMessage,
	getFirstName,
} from "#/components/shared/utils/formatters";
import {
	EntryPaymentsHistory,
	EntryProgressCard,
	RecordPaymentForm,
} from "./EntryDetailSections";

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

function getEntryEyebrow(entry: LedgerHistoryEntry): string {
	if (entry.type === "credit") return `You lent to ${entry.counterpartyName}`;
	if (entry.type === "borrow")
		return `You borrowed from ${entry.counterpartyName}`;
	return `Repayment with ${entry.counterpartyName}`;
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
	const firstName = getFirstName(entry.counterpartyName);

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
			setError(getErrorMessage(err, "Could not record payment."));
		}
	};

	return (
		<PaperModal
			open
			onClose={onClose}
			ariaLabel="Ledger entry details"
			eyebrow={getEntryEyebrow(entry)}
			title={entry.note || "Shared tab"}
			paperStyle="receipt"
			tornBottom
			isBusy={isSubmitting}
			busyLabel="Recording payment"
			bodyClassName="px-6 py-6"
		>
			<p className="-mt-3 mb-4 text-xs text-[var(--paper-muted)]">
				{formatEntryDate(entry.occurredAt)} ·{" "}
				{entry.counterpartyHandle
					? `@${entry.counterpartyHandle}`
					: entry.counterpartyName}
			</p>

			<EntryProgressCard entry={entry} progress={progress} />

			{entry.payments && entry.payments.length > 0 ? (
				<EntryPaymentsHistory
					payments={entry.payments}
					onSelectPendingRequest={onSelectPendingRequest}
				/>
			) : null}

			{canRecordPayment ? (
				<RecordPaymentForm
					entry={entry}
					firstName={firstName}
					remainingAmount={progress.remainingAmount}
					amountText={amountText}
					note={note}
					error={error}
					isSubmitting={isSubmitting}
					onAmountChange={setAmountText}
					onNoteChange={setNote}
					onClose={onClose}
					onSubmit={handleSubmit}
				/>
			) : (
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
		</PaperModal>
	);
}
