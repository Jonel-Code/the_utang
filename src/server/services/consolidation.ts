import type {
	LedgerEntryStatus,
	LedgerEntryType,
	LedgerHistoryEntry,
	LedgerPartialPayment,
} from "#/domain/ledger.types.ts";
import {
	MONEY_EPSILON,
	makeFifoSplitPaymentId,
	roundMoney,
	toIso,
	toMoney,
} from "#/domain/money.ts";

export { roundMoney };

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
	/** Authoritative remaining balance after Pass 1 (confirmed entries only). */
	remaining: number;
	/** Preview remaining balance after Pass 2 (confirmed + pending entries). */
	projectedRemaining: number;
	payments: LedgerPartialPayment[];
}

interface StandaloneRepayment {
	tx: ConsolidatableTransaction;
	unappliedAmount: number;
	isOutgoing: boolean;
}

function toTimestamp(date?: Date | string): number {
	if (!date) return 0;
	return date instanceof Date ? date.getTime() : Date.parse(date);
}

/**
 * Translates a transaction's stored `type` (from `fromUserId`'s perspective) into
 * what `viewerId` sees: a counterparty's `"credit"` is the viewer's `"borrow"`,
 * and vice versa. Repayments stay `"repayment"`.
 */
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
 * A loan marked `settled` WITH recorded repayments on its contract starts at full
 * `amount` so chronological replay can attach those repayments and decrement it to 0.
 * A loan marked `settled` WITHOUT recorded repayments (manually settled) starts at 0
 * so it never absorbs future opposite-direction offsets.
 */
function computeInitialLoanRemaining(
	tx: ConsolidatableTransaction,
	amount: number,
	contractsWithRepayments: ReadonlySet<string>,
): number {
	const manuallySettledWithoutRepayment =
		tx.status === "settled" &&
		(!tx.contractId || !contractsWithRepayments.has(tx.contractId));
	return manuallySettledWithoutRepayment ? 0 : amount;
}

/**
 * Applies a repayment to a FIFO queue of same-direction open loans:
 * 1. Explicit `contractId` match first (if any).
 * 2. Remaining amount across oldest open loans in FIFO order.
 *
 * Used by both Pass 1 (`mode = "confirmed"`, mutating `loan.remaining`) and
 * Pass 2 (`mode = "pending"`, mutating `loan.projectedRemaining`).
 */
function applyRepaymentToQueue(
	targetQueue: LoanSlot[],
	tx: ConsolidatableTransaction,
	amount: number,
	mode: "confirmed" | "pending",
): { appliedCount: number; leftover: number } {
	const isPending = mode === "pending";
	const balanceField = isPending ? "projectedRemaining" : "remaining";
	let leftover = amount;
	let appliedCount = 0;

	const recordAllocation = (loan: LoanSlot, fallbackNote?: string) => {
		const available = loan[balanceField];
		if (leftover <= MONEY_EPSILON || available <= MONEY_EPSILON) return;

		const applied = roundMoney(Math.min(leftover, available));
		if (applied <= 0) return;

		loan[balanceField] = roundMoney(available - applied);
		leftover = roundMoney(leftover - applied);
		appliedCount += 1;

		const paymentId =
			appliedCount === 1
				? isPending
					? `pending-${tx.id}`
					: tx.id
				: makeFifoSplitPaymentId(tx.id, loan.tx.id, isPending);

		loan.payments.push({
			id: paymentId,
			amount: applied,
			paidAt: toIso(tx.occurredAt),
			note: tx.note || fallbackNote,
			kind: "payment",
			status: mode,
			...(isPending ? { sourceRequestId: tx.id } : {}),
		});
	};

	if (tx.contractId) {
		const linkedLoan = targetQueue.find(
			(loan) =>
				loan.tx.contractId === tx.contractId &&
				loan[balanceField] > MONEY_EPSILON,
		);
		if (linkedLoan) {
			recordAllocation(linkedLoan, undefined);
		}
	}

	const fifoFallbackNote = isPending
		? "Pending payment"
		: "Consolidated payment";
	for (const loan of targetQueue) {
		if (leftover <= MONEY_EPSILON) break;
		recordAllocation(loan, fifoFallbackNote);
	}

	return { appliedCount, leftover };
}

/**
 * Pass 1 bilateral netting: offsets a newly confirmed loan against open opposite-direction
 * loans (FIFO) and records symmetrical `"offset"` entries on both loans.
 */
function applyConfirmedBilateralOffset(
	oppositeQueue: LoanSlot[],
	newLoan: LoanSlot,
): number {
	let offsetTotal = 0;

	for (const opp of oppositeQueue) {
		if (newLoan.remaining <= MONEY_EPSILON) break;
		if (opp.remaining <= MONEY_EPSILON) continue;

		const offset = roundMoney(Math.min(newLoan.remaining, opp.remaining));
		if (offset <= 0) continue;

		opp.remaining = roundMoney(opp.remaining - offset);
		newLoan.remaining = roundMoney(newLoan.remaining - offset);
		offsetTotal = roundMoney(offsetTotal + offset);

		opp.payments.push({
			id: `offset-${opp.tx.id}-${newLoan.tx.id}`,
			amount: offset,
			paidAt: toIso(newLoan.tx.occurredAt),
			note: newLoan.tx.note
				? `Offset by ${newLoan.tx.note}`
				: "Offset by counter-entry",
			kind: "offset",
			status: "confirmed",
		});

		newLoan.payments.push({
			id: `offset-${newLoan.tx.id}-${opp.tx.id}`,
			amount: offset,
			paidAt: toIso(newLoan.tx.occurredAt),
			note: opp.tx.note
				? `Offset against ${opp.tx.note}`
				: "Offset against open tab",
			kind: "offset",
			status: "confirmed",
		});
	}

	return offsetTotal;
}

/**
 * Pass 2 pending netting: previews how an unverified counter-loan will offset
 * existing open obligations without altering confirmed balances.
 */
function projectPendingCounterLoanOffset(
	oppositeQueue: LoanSlot[],
	tx: ConsolidatableTransaction,
	amount: number,
): void {
	let leftover = amount;

	for (const opp of oppositeQueue) {
		if (leftover <= MONEY_EPSILON) break;
		if (opp.projectedRemaining <= MONEY_EPSILON) continue;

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

function replayConfirmedTransactions(
	activeUserId: string,
	activeTxns: ConsolidatableTransaction[],
) {
	const contractsWithRepayments = new Set<string>();
	for (const tx of activeTxns) {
		if (tx.type === "repayment" && tx.contractId) {
			contractsWithRepayments.add(tx.contractId);
		}
	}

	const openCredits: LoanSlot[] = []; // counterparty owes activeUser
	const openBorrows: LoanSlot[] = []; // activeUser owes counterparty
	const allLoans: LoanSlot[] = [];
	const standaloneRepayments: StandaloneRepayment[] = [];
	let consolidatedOffsetAmount = 0;

	for (const tx of activeTxns) {
		const amount = toMoney(tx.amount);
		if (!Number.isFinite(amount) || amount <= 0) continue;

		const viewType = viewTypeForUser(tx, activeUserId);

		if (viewType === "repayment") {
			const isOutgoing = tx.fromUserId === activeUserId;
			// Outgoing repayment (activeUser paid counterparty) reduces borrows;
			// incoming repayment (counterparty paid activeUser) reduces credits.
			const targetQueue = isOutgoing ? openBorrows : openCredits;
			const { appliedCount, leftover } = applyRepaymentToQueue(
				targetQueue,
				tx,
				amount,
				"confirmed",
			);

			if (appliedCount === 0) {
				standaloneRepayments.push({
					tx,
					unappliedAmount: leftover,
					isOutgoing,
				});
			}
			continue;
		}

		const initialRemaining = computeInitialLoanRemaining(
			tx,
			amount,
			contractsWithRepayments,
		);
		const newLoan: LoanSlot = {
			tx,
			viewType,
			originalAmount: amount,
			remaining: initialRemaining,
			projectedRemaining: initialRemaining,
			payments: [],
		};

		const oppositeQueue = viewType === "credit" ? openBorrows : openCredits;
		consolidatedOffsetAmount = roundMoney(
			consolidatedOffsetAmount +
				applyConfirmedBilateralOffset(oppositeQueue, newLoan),
		);

		allLoans.push(newLoan);
		if (viewType === "credit") {
			openCredits.push(newLoan);
		} else {
			openBorrows.push(newLoan);
		}
	}

	return {
		openCredits,
		openBorrows,
		allLoans,
		standaloneRepayments,
		consolidatedOffsetAmount,
	};
}

function projectPendingTransactions(
	activeUserId: string,
	pendingTxns: ConsolidatableTransaction[],
	allLoans: LoanSlot[],
	openCredits: LoanSlot[],
	openBorrows: LoanSlot[],
): void {
	for (const loan of allLoans) {
		loan.projectedRemaining =
			loan.tx.status === "settled"
				? 0
				: roundMoney(Math.max(0, loan.remaining));
	}

	for (const tx of pendingTxns) {
		const amount = toMoney(tx.amount);
		if (!Number.isFinite(amount) || amount <= 0) continue;

		const viewType = viewTypeForUser(tx, activeUserId);

		if (viewType === "repayment") {
			const isOutgoing = tx.fromUserId === activeUserId;
			const targetQueue = isOutgoing ? openBorrows : openCredits;
			applyRepaymentToQueue(targetQueue, tx, amount, "pending");
			continue;
		}

		const oppositeQueue = viewType === "credit" ? openBorrows : openCredits;
		projectPendingCounterLoanOffset(oppositeQueue, tx, amount);
	}
}

function buildConsolidatedOutput(
	counterparty: CounterpartyInfo,
	allLoans: LoanSlot[],
	standaloneRepayments: StandaloneRepayment[],
	consolidatedOffsetAmount: number,
): ConsolidatedPairResult {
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
				: remainingAmount <= MONEY_EPSILON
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
		const amount = toMoney(rep.tx.amount);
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

	const {
		openCredits,
		openBorrows,
		allLoans,
		standaloneRepayments,
		consolidatedOffsetAmount,
	} = replayConfirmedTransactions(activeUserId, activeTxns);

	projectPendingTransactions(
		activeUserId,
		pendingTxns,
		allLoans,
		openCredits,
		openBorrows,
	);

	return buildConsolidatedOutput(
		counterparty,
		allLoans,
		standaloneRepayments,
		consolidatedOffsetAmount,
	);
}
