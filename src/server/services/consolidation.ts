import type {
	LedgerEntryStatus,
	LedgerEntryType,
	LedgerHistoryEntry,
	LedgerPartialPayment,
} from "#/components/shared/ledger.types.ts";

export interface ConsolidatableTransaction {
	id: string;
	contractId: string | null;
	fromUserId: string;
	toUserId: string;
	type: LedgerEntryType;
	amount: number | string;
	note: string;
	status: string;
	occurredAt: Date | string;
	createdAt?: Date | string;
}

export interface ConsolidatedLoanSummary {
	transactionId: string;
	contractId: string | null;
	counterpartyId: string;
	counterpartyName: string;
	counterpartyHandle: string;
	type: "credit" | "borrow";
	amount: number;
	paidAmount: number;
	pendingAmount: number;
	remainingAmount: number;
	projectedRemainingAmount: number;
	note: string;
	occurredAt: string;
}

export interface ConsolidatedPairResult {
	history: LedgerHistoryEntry[];
	openLoans: ConsolidatedLoanSummary[];
	totalCredits: number;
	totalBorrowed: number;
	/** Total amount offset by opposite-direction transactions during replay */
	consolidatedOffsetAmount: number;
}

interface CounterpartyInfo {
	id: string;
	name: string;
	handle?: string;
}

interface LoanSlot {
	tx: ConsolidatableTransaction;
	viewType: "credit" | "borrow";
	originalAmount: number;
	remaining: number;
	projectedRemaining: number;
	payments: LedgerPartialPayment[];
}

export function roundMoney(value: number): number {
	return Math.round(value * 100) / 100;
}

function toIso(date: Date | string): string {
	return date instanceof Date
		? date.toISOString()
		: new Date(date).toISOString();
}

function toTimestamp(date?: Date | string): number {
	if (!date) return 0;
	return date instanceof Date ? date.getTime() : Date.parse(date);
}

export function viewTypeForUser(
	tx: Pick<ConsolidatableTransaction, "fromUserId" | "toUserId" | "type">,
	viewerId: string,
): LedgerEntryType {
	if (tx.fromUserId === viewerId) {
		return tx.type;
	}
	if (tx.type === "credit") return "borrow";
	if (tx.type === "borrow") return "credit";
	return "repayment";
}

function sortChronologically(
	txns: ConsolidatableTransaction[],
): ConsolidatableTransaction[] {
	return [...txns].sort((a, b) => {
		const diff = toTimestamp(a.occurredAt) - toTimestamp(b.occurredAt);
		if (diff !== 0) return diff;
		const createdDiff = toTimestamp(a.createdAt) - toTimestamp(b.createdAt);
		if (createdDiff !== 0) return createdDiff;
		return a.id.localeCompare(b.id);
	});
}

/**
 * Replays all transactions between `activeUserId` and a single `counterparty`
 * in two passes:
 *
 * Pass 1 (Confirmed): Replays confirmed/settled/disputed transactions in
 * chronological order, consolidating both direct repayments and opposite-direction
 * loans (bilateral netting, FIFO) to compute authoritative balances.
 *
 * Pass 2 (Pending projection): Projects pending/unverified repayments and
 * opposite-direction loans onto currently open obligations so users can see
 * pending payments in their history and what will remain once accepted, without
 * mutating confirmed balances or prematurely settling loans.
 */
export function consolidatePairTransactions(
	activeUserId: string,
	counterparty: CounterpartyInfo,
	pairTxns: ConsolidatableTransaction[],
): ConsolidatedPairResult {
	const activeTxns = sortChronologically(
		pairTxns.filter(
			(tx) =>
				tx.status === "confirmed" ||
				tx.status === "settled" ||
				tx.status === "disputed",
		),
	);
	const pendingTxns = sortChronologically(
		pairTxns.filter((tx) => tx.status === "pending"),
	);

	// Track contracts that have explicit repayments so already-settled loans without
	// recorded repayments never absorb future opposite-direction offsets.
	const contractsWithRepayments = new Set<string>();
	for (const tx of activeTxns) {
		if (tx.type === "repayment" && tx.contractId) {
			contractsWithRepayments.add(tx.contractId);
		}
	}

	// Open obligation queues in FIFO order (oldest first)
	const openCredits: LoanSlot[] = []; // counterparty owes activeUser
	const openBorrows: LoanSlot[] = []; // activeUser owes counterparty
	const allLoans: LoanSlot[] = [];
	const standaloneRepayments: Array<{
		tx: ConsolidatableTransaction;
		unappliedAmount: number;
		isOutgoing: boolean;
	}> = [];

	let consolidatedOffsetAmount = 0;

	for (const tx of activeTxns) {
		const amount = roundMoney(Number(tx.amount));
		if (!Number.isFinite(amount) || amount <= 0) continue;

		const viewType = viewTypeForUser(tx, activeUserId);

		if (viewType === "repayment") {
			const isOutgoing = tx.fromUserId === activeUserId;
			// Outgoing repayment (activeUser paid counterparty) reduces activeUser's borrows.
			// Incoming repayment (counterparty paid activeUser) reduces activeUser's credits.
			const targetQueue = isOutgoing ? openBorrows : openCredits;
			let leftover = amount;
			let appliedCount = 0;

			// 1. Prefer an explicit contractId match first
			if (tx.contractId) {
				const linkedLoan = targetQueue.find(
					(loan) =>
						loan.tx.contractId === tx.contractId && loan.remaining > 0.001,
				);
				if (linkedLoan) {
					const applied = roundMoney(Math.min(leftover, linkedLoan.remaining));
					if (applied > 0) {
						linkedLoan.remaining = roundMoney(linkedLoan.remaining - applied);
						leftover = roundMoney(leftover - applied);
						appliedCount += 1;
						linkedLoan.payments.push({
							id: tx.id,
							amount: applied,
							paidAt: toIso(tx.occurredAt),
							note: tx.note || undefined,
							kind: "payment",
							status: "confirmed",
						});
					}
				}
			}

			// 2. Apply any remaining repayment FIFO across other open obligations in the same direction
			for (const loan of targetQueue) {
				if (leftover <= 0.001) break;
				if (loan.remaining <= 0.001) continue;
				const applied = roundMoney(Math.min(leftover, loan.remaining));
				if (applied <= 0) continue;

				loan.remaining = roundMoney(loan.remaining - applied);
				leftover = roundMoney(leftover - applied);
				appliedCount += 1;
				loan.payments.push({
					id: appliedCount === 1 ? tx.id : `${tx.id}-fifo-${loan.tx.id}`,
					amount: applied,
					paidAt: toIso(tx.occurredAt),
					note: tx.note || "Consolidated payment",
					kind: "payment",
					status: "confirmed",
				});
			}

			// Keep as a standalone history row only if no open loan existed to absorb it
			if (appliedCount === 0) {
				standaloneRepayments.push({
					tx,
					unappliedAmount: leftover,
					isOutgoing,
				});
			}
			continue;
		}

		// Loan transaction ("credit" or "borrow"): offset against opposite-direction open loans first
		const manuallySettledWithoutRepayment =
			tx.status === "settled" &&
			(!tx.contractId || !contractsWithRepayments.has(tx.contractId));

		const newLoan: LoanSlot = {
			tx,
			viewType,
			originalAmount: amount,
			remaining: manuallySettledWithoutRepayment ? 0 : amount,
			projectedRemaining: manuallySettledWithoutRepayment ? 0 : amount,
			payments: [],
		};

		const oppositeQueue = viewType === "credit" ? openBorrows : openCredits;

		for (const opp of oppositeQueue) {
			if (newLoan.remaining <= 0.001) break;
			if (opp.remaining <= 0.001) continue;

			const offset = roundMoney(Math.min(newLoan.remaining, opp.remaining));
			if (offset <= 0) continue;

			opp.remaining = roundMoney(opp.remaining - offset);
			newLoan.remaining = roundMoney(newLoan.remaining - offset);
			consolidatedOffsetAmount = roundMoney(consolidatedOffsetAmount + offset);

			opp.payments.push({
				id: `offset-${opp.tx.id}-${tx.id}`,
				amount: offset,
				paidAt: toIso(tx.occurredAt),
				note: tx.note ? `Offset by ${tx.note}` : "Offset by counter-entry",
				kind: "offset",
				status: "confirmed",
			});

			newLoan.payments.push({
				id: `offset-${tx.id}-${opp.tx.id}`,
				amount: offset,
				paidAt: toIso(tx.occurredAt),
				note: opp.tx.note
					? `Offset against ${opp.tx.note}`
					: "Offset against open tab",
				kind: "offset",
				status: "confirmed",
			});
		}

		allLoans.push(newLoan);
		if (viewType === "credit") {
			openCredits.push(newLoan);
		} else {
			openBorrows.push(newLoan);
		}
	}

	// Pass 2: Project pending/unverified repayments and counter-loans onto open loans
	// without changing confirmed `remaining`, totals, or settlement status.
	for (const loan of allLoans) {
		loan.projectedRemaining =
			loan.tx.status === "settled"
				? 0
				: roundMoney(Math.max(0, loan.remaining));
	}

	for (const tx of pendingTxns) {
		const amount = roundMoney(Number(tx.amount));
		if (!Number.isFinite(amount) || amount <= 0) continue;

		const viewType = viewTypeForUser(tx, activeUserId);

		if (viewType === "repayment") {
			const isOutgoing = tx.fromUserId === activeUserId;
			const targetQueue = isOutgoing ? openBorrows : openCredits;
			let leftover = amount;
			let appliedCount = 0;

			if (tx.contractId) {
				const linkedLoan = targetQueue.find(
					(loan) =>
						loan.tx.contractId === tx.contractId &&
						loan.projectedRemaining > 0.001,
				);
				if (linkedLoan) {
					const applied = roundMoney(
						Math.min(leftover, linkedLoan.projectedRemaining),
					);
					if (applied > 0) {
						linkedLoan.projectedRemaining = roundMoney(
							linkedLoan.projectedRemaining - applied,
						);
						leftover = roundMoney(leftover - applied);
						appliedCount += 1;
						linkedLoan.payments.push({
							id: `pending-${tx.id}`,
							amount: applied,
							paidAt: toIso(tx.occurredAt),
							note: tx.note || undefined,
							kind: "payment",
							status: "pending",
							sourceRequestId: tx.id,
						});
					}
				}
			}

			for (const loan of targetQueue) {
				if (leftover <= 0.001) break;
				if (loan.projectedRemaining <= 0.001) continue;
				const applied = roundMoney(Math.min(leftover, loan.projectedRemaining));
				if (applied <= 0) continue;

				loan.projectedRemaining = roundMoney(loan.projectedRemaining - applied);
				leftover = roundMoney(leftover - applied);
				appliedCount += 1;
				loan.payments.push({
					id:
						appliedCount === 1
							? `pending-${tx.id}`
							: `pending-${tx.id}-fifo-${loan.tx.id}`,
					amount: applied,
					paidAt: toIso(tx.occurredAt),
					note: tx.note || "Pending payment",
					kind: "payment",
					status: "pending",
					sourceRequestId: tx.id,
				});
			}
			continue;
		}

		// Pending opposite-direction loan previews its cross-transaction offset on open obligations
		const oppositeQueue = viewType === "credit" ? openBorrows : openCredits;
		let leftover = amount;

		for (const opp of oppositeQueue) {
			if (leftover <= 0.001) break;
			if (opp.projectedRemaining <= 0.001) continue;

			const offset = roundMoney(Math.min(leftover, opp.projectedRemaining));
			if (offset <= 0) continue;

			opp.projectedRemaining = roundMoney(opp.projectedRemaining - offset);
			leftover = roundMoney(leftover - offset);

			opp.payments.push({
				id: `pending-offset-${opp.tx.id}-${tx.id}`,
				amount: offset,
				paidAt: toIso(tx.occurredAt),
				note: tx.note ? `Pending offset · ${tx.note}` : "Pending counter-entry",
				kind: "offset",
				status: "pending",
				sourceRequestId: tx.id,
			});
		}
	}

	const history: LedgerHistoryEntry[] = [];
	const openLoans: ConsolidatedLoanSummary[] = [];
	let totalCredits = 0;
	let totalBorrowed = 0;

	for (const loan of allLoans) {
		const paidAmount = roundMoney(
			loan.payments
				.filter((p) => p.status !== "pending")
				.reduce((sum, p) => sum + p.amount, 0),
		);
		const pendingAmount = roundMoney(
			loan.payments
				.filter((p) => p.status === "pending")
				.reduce((sum, p) => sum + p.amount, 0),
		);
		const remainingAmount =
			loan.tx.status === "settled"
				? 0
				: roundMoney(Math.max(0, loan.remaining));
		const projectedRemainingAmount =
			loan.tx.status === "settled"
				? 0
				: roundMoney(Math.max(0, loan.projectedRemaining));

		const effectiveStatus: LedgerEntryStatus =
			loan.tx.status === "disputed"
				? "disputed"
				: remainingAmount <= 0.001
					? "settled"
					: "confirmed";

		if (effectiveStatus !== "settled") {
			if (loan.viewType === "credit") {
				totalCredits = roundMoney(totalCredits + remainingAmount);
			} else {
				totalBorrowed = roundMoney(totalBorrowed + remainingAmount);
			}

			openLoans.push({
				transactionId: loan.tx.id,
				contractId: loan.tx.contractId,
				counterpartyId: counterparty.id,
				counterpartyName: counterparty.name,
				counterpartyHandle: counterparty.handle ?? "",
				type: loan.viewType,
				amount: loan.originalAmount,
				paidAmount,
				pendingAmount,
				remainingAmount,
				projectedRemainingAmount,
				note: loan.tx.note,
				occurredAt: toIso(loan.tx.occurredAt),
			});
		}

		history.push({
			id: loan.tx.id,
			counterpartyName: counterparty.name,
			counterpartyHandle: counterparty.handle,
			type: loan.viewType,
			amount: loan.originalAmount,
			note: loan.tx.note,
			occurredAt: toIso(loan.tx.occurredAt),
			status: effectiveStatus,
			...(loan.payments.length > 0 ? { payments: loan.payments } : {}),
		});
	}

	for (const rep of standaloneRepayments) {
		const amount = roundMoney(Number(rep.tx.amount));
		if (rep.isOutgoing) {
			totalBorrowed = roundMoney(Math.max(0, totalBorrowed - amount));
		} else {
			totalCredits = roundMoney(Math.max(0, totalCredits - amount));
		}

		history.push({
			id: rep.tx.id,
			counterpartyName: counterparty.name,
			counterpartyHandle: counterparty.handle,
			type: "repayment",
			amount,
			note: rep.tx.note,
			occurredAt: toIso(rep.tx.occurredAt),
			status: rep.tx.status === "disputed" ? "disputed" : "settled",
		});
	}

	return {
		history,
		openLoans,
		totalCredits,
		totalBorrowed,
		consolidatedOffsetAmount,
	};
}
