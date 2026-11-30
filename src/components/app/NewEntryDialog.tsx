import { Loader2, Plus, UserPlus } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { type LedgerEntryType, PaperModal } from "#/components/shared";
import {
	formatCompactCurrency,
	getErrorMessage,
} from "#/components/shared/utils/formatters";
import type {
	LedgerUserSummary,
	OpenLoanItem,
} from "#/server/services/ledger.service";
import { EntryTypePicker, NewEntryEmptyFriends } from "./NewEntryFormParts";

export interface NewEntryDialogProps {
	open: boolean;
	activeUser: LedgerUserSummary;
	friends: LedgerUserSummary[];
	openLoans: OpenLoanItem[];
	/** Optional pre-selected friend id when launched from a peer card/strip */
	defaultFriendId?: string;
	isSubmitting?: boolean;
	onClose: () => void;
	onOpenConnectPeer: () => void;
	onSubmit: (payload: {
		toUserId: string;
		type: LedgerEntryType;
		amount: number;
		note: string;
		contractId?: string | null;
	}) => Promise<void>;
}

export function NewEntryDialog({
	open,
	activeUser,
	friends,
	openLoans,
	defaultFriendId,
	isSubmitting = false,
	onClose,
	onOpenConnectPeer,
	onSubmit,
}: NewEntryDialogProps) {
	const [type, setType] = useState<LedgerEntryType>("credit");
	const [toUserId, setToUserId] = useState<string>(
		defaultFriendId ?? friends[0]?.id ?? "",
	);
	const [selectedContractId, setSelectedContractId] = useState<string>("");
	const [amountText, setAmountText] = useState("");
	const [note, setNote] = useState("");
	const [error, setError] = useState<string | null>(null);

	// Apply defaultFriendId only when opening the dialog (or when defaultFriendId changes),
	// so manually picking a different friend in <select> never snaps back.
	useEffect(() => {
		if (!open) return;
		setError(null);
		if (defaultFriendId && friends.some((f) => f.id === defaultFriendId)) {
			setToUserId(defaultFriendId);
		} else {
			setToUserId((current) =>
				current && friends.some((f) => f.id === current)
					? current
					: (friends[0]?.id ?? ""),
			);
		}
	}, [open, defaultFriendId, friends]);

	// Open loans where activeUser owes the selected friend (ideal targets for "I paid back").
	const matchingBorrowedLoans = useMemo(
		() =>
			openLoans.filter(
				(loan) =>
					loan.type === "borrow" &&
					loan.counterpartyId === toUserId &&
					loan.contractId,
			),
		[openLoans, toUserId],
	);

	useEffect(() => {
		if (type !== "repayment") {
			setSelectedContractId("");
		} else if (
			selectedContractId &&
			!matchingBorrowedLoans.some((l) => l.contractId === selectedContractId)
		) {
			setSelectedContractId("");
		}
	}, [type, matchingBorrowedLoans, selectedContractId]);

	const handleSelectLoan = (contractId: string) => {
		setSelectedContractId(contractId);
		const loan = matchingBorrowedLoans.find((l) => l.contractId === contractId);
		if (loan) {
			const suggested =
				loan.projectedRemainingAmount > 0
					? loan.projectedRemainingAmount
					: loan.remainingAmount;
			setAmountText(String(suggested));
			if (!note.trim()) {
				setNote(`Repayment for ${loan.note}`);
			}
		}
	};

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault();
		setError(null);

		const parsedAmount = Number.parseFloat(amountText);
		if (!toUserId) {
			setError("Pick a friend first.");
			return;
		}
		if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
			setError("Enter an amount greater than $0.");
			return;
		}
		if (!note.trim()) {
			setError("Add a short note so you both remember what this is for.");
			return;
		}

		try {
			await onSubmit({
				toUserId,
				type,
				amount: parsedAmount,
				note: note.trim(),
				contractId:
					type === "repayment" && selectedContractId
						? selectedContractId
						: null,
			});
			setAmountText("");
			setNote("");
			setSelectedContractId("");
			onClose();
		} catch (err) {
			setError(getErrorMessage(err, "Could not save ledger entry."));
		}
	};

	return (
		<PaperModal
			open={open}
			onClose={onClose}
			ariaLabel="New ledger slip"
			eyebrow={`From ${activeUser.name}`}
			title="Write a new slip"
			paperStyle="receipt"
			tornBottom
			isBusy={isSubmitting}
			busyLabel="Sending ledger slip"
			bodyClassName="px-6 py-6"
		>
			{friends.length === 0 ? (
				<NewEntryEmptyFriends
					onOpenConnectPeer={onOpenConnectPeer}
					onClose={onClose}
				/>
			) : (
				<form onSubmit={handleSubmit} className="space-y-4">
					<EntryTypePicker value={type} onChange={setType} />

					<div>
						<div className="flex items-center justify-between">
							<label
								htmlFor="new-entry-friend"
								className="text-xs font-semibold text-[var(--paper-muted)]"
							>
								Friend
							</label>
							<button
								type="button"
								onClick={onOpenConnectPeer}
								className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--stamp-green)] hover:underline"
							>
								<UserPlus className="h-3 w-3" />
								Connect peer
							</button>
						</div>
						<select
							id="new-entry-friend"
							value={toUserId}
							onChange={(e) => setToUserId(e.target.value)}
							className="mt-1.5 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2.5 text-sm font-medium text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
						>
							{friends.map((friend) => (
								<option key={friend.id} value={friend.id}>
									{friend.name} (@{friend.handle})
								</option>
							))}
						</select>
					</div>

					{type === "repayment" && matchingBorrowedLoans.length > 0 && (
						<div>
							<label
								htmlFor="new-entry-contract"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Apply toward open tab (optional)
							</label>
							<select
								id="new-entry-contract"
								value={selectedContractId}
								onChange={(e) => handleSelectLoan(e.target.value)}
								className="mt-1.5 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
							>
								<option value="">Standalone repayment</option>
								{matchingBorrowedLoans.map((loan) => (
									<option key={loan.contractId} value={loan.contractId ?? ""}>
										{loan.note} — {formatCompactCurrency(loan.remainingAmount)}{" "}
										left
										{loan.pendingAmount > 0
											? ` (${formatCompactCurrency(loan.projectedRemainingAmount)} after pending)`
											: ""}
									</option>
								))}
							</select>
						</div>
					)}

					<div>
						<label
							htmlFor="new-entry-amount"
							className="block text-xs font-semibold text-[var(--paper-muted)]"
						>
							Amount (USD)
						</label>
						<div className="relative mt-1.5">
							<span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-bold text-[var(--paper-muted)]">
								$
							</span>
							<input
								id="new-entry-amount"
								type="number"
								inputMode="decimal"
								step="0.01"
								min="0.01"
								placeholder="0.00"
								value={amountText}
								onChange={(e) => setAmountText(e.target.value)}
								className="w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] py-2.5 pr-3 pl-7 text-base font-bold text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
								required
							/>
						</div>
					</div>

					<div>
						<label
							htmlFor="new-entry-note"
							className="block text-xs font-semibold text-[var(--paper-muted)]"
						>
							What was it for?
						</label>
						<input
							id="new-entry-note"
							type="text"
							maxLength={140}
							placeholder="e.g., Ramen & boba night"
							value={note}
							onChange={(e) => setNote(e.target.value)}
							className="mt-1.5 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2.5 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
							required
						/>
					</div>

					{error ? (
						<p
							role="alert"
							className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
						>
							{error}
						</p>
					) : null}

					<div className="flex items-center justify-end gap-2 border-t border-dashed border-[var(--paper-border-strong)] pt-4">
						<button
							type="button"
							onClick={onClose}
							disabled={isSubmitting}
							className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--paper-muted)] transition hover:bg-black/5 dark:hover:bg-white/10"
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={isSubmitting}
							className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-5 py-2 text-xs font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90 disabled:opacity-60"
						>
							{isSubmitting ? (
								<Loader2 className="h-3.5 w-3.5 animate-spin" />
							) : (
								<Plus className="h-3.5 w-3.5" />
							)}
							{isSubmitting ? "Sending slip…" : "Send for okay"}
						</button>
					</div>
				</form>
			)}
		</PaperModal>
	);
}
