import { Loader2, Plus, UserPlus, X } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
	formatLedgerCurrency,
	type LedgerEntryType,
	ReceiptPaper,
} from "#/components/shared";
import type {
	LedgerUserSummary,
	OpenLoanItem,
} from "#/server/services/ledger.service";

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

const ENTRY_TYPES: {
	value: LedgerEntryType;
	label: string;
	hint: string;
}[] = [
	{ value: "credit", label: "I lent", hint: "They owe you" },
	{ value: "borrow", label: "I borrowed", hint: "You owe them" },
	{ value: "repayment", label: "I paid back", hint: "Settle a balance" },
];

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

	useEffect(() => {
		if (!open) return;
		setError(null);
		if (defaultFriendId && friends.some((f) => f.id === defaultFriendId)) {
			setToUserId(defaultFriendId);
			return;
		}
		if (!toUserId || !friends.some((f) => f.id === toUserId)) {
			setToUserId(friends[0]?.id ?? "");
		}
	}, [open, friends, toUserId, defaultFriendId]);

	// Open loans where activeUser owes the selected friend (ideal targets for "I paid back")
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

	if (!open) return null;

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
			setError(
				err instanceof Error ? err.message : "Could not save ledger entry.",
			);
		}
	};

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
			role="dialog"
			aria-modal="true"
			aria-label="New ledger slip"
		>
			<div className="modal-pop w-full max-w-md">
				<ReceiptPaper
					paperStyle="receipt"
					tornBottom
					animateEntry={false}
					ariaLabel="Write a new ledger slip"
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
								From {activeUser.name}
							</p>
							<h2 className="hand-display text-3xl font-bold tracking-tight">
								Write a new slip
							</h2>
						</div>
						<button
							type="button"
							onClick={onClose}
							disabled={isSubmitting}
							aria-label="Close dialog"
							className="rounded-full p-1.5 text-[var(--paper-muted)] transition hover:bg-black/5 hover:text-[var(--paper-ink)] disabled:opacity-40 dark:hover:bg-white/10"
						>
							<X className="h-4 w-4" />
						</button>
					</div>

					{friends.length === 0 ? (
						<div className="mt-5 space-y-4">
							<div className="rounded-xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/50 px-4 py-6 text-center">
								<p className="text-sm font-semibold text-[var(--paper-ink)]">
									No connected friends yet
								</p>
								<p className="mt-1 text-xs leading-relaxed text-[var(--paper-muted)]">
									Connect with a friend by @handle or invite link before writing
									a slip together.
								</p>
								<button
									type="button"
									onClick={onOpenConnectPeer}
									className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-5 py-2 text-xs font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
								>
									<UserPlus className="h-3.5 w-3.5" />
									Connect a friend first
								</button>
							</div>

							<div className="flex items-center justify-end border-t border-dashed border-[var(--paper-border-strong)] pt-4">
								<button
									type="button"
									onClick={onClose}
									className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--paper-muted)] transition hover:bg-black/5 dark:hover:bg-white/10"
								>
									Cancel
								</button>
							</div>
						</div>
					) : (
						<form onSubmit={handleSubmit} className="mt-5 space-y-4">
							{/* Type selector */}
							<div>
								<span className="block text-xs font-semibold text-[var(--paper-muted)]">
									What happened?
								</span>
								<div className="mt-1.5 grid grid-cols-3 gap-2">
									{ENTRY_TYPES.map((option) => {
										const active = type === option.value;
										return (
											<button
												key={option.value}
												type="button"
												onClick={() => setType(option.value)}
												className={`rounded-xl border px-2.5 py-2 text-left transition ${
													active
														? "border-[var(--paper-ink)] bg-[var(--paper-ink)] text-[var(--paper)] shadow-xs"
														: "border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/60 text-[var(--paper-ink)] hover:border-[var(--paper-ink)]/50"
												}`}
											>
												<div className="text-xs font-bold">{option.label}</div>
												<div
													className={`text-[10px] ${
														active
															? "text-[var(--paper)]/75"
															: "text-[var(--paper-muted)]"
													}`}
												>
													{option.hint}
												</div>
											</button>
										);
									})}
								</div>
							</div>

							{/* Friend picker */}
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

							{/* Optional loan link for repayments */}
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
											<option
												key={loan.contractId}
												value={loan.contractId ?? ""}
											>
												{loan.note} —{" "}
												{formatLedgerCurrency(
													loan.remainingAmount,
													"USD",
													"en-US",
													{
														compactDecimals: true,
													},
												)}{" "}
												left
												{loan.pendingAmount > 0
													? ` (${formatLedgerCurrency(
															loan.projectedRemainingAmount,
															"USD",
															"en-US",
															{ compactDecimals: true },
														)} after pending)`
													: ""}
											</option>
										))}
									</select>
								</div>
							)}

							{/* Amount */}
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

							{/* Note */}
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

							{error && (
								<p
									role="alert"
									className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
								>
									{error}
								</p>
							)}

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
				</ReceiptPaper>
			</div>
		</div>
	);
}
