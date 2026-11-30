import {
	type EntryPaymentProgress,
	getEntryPaymentProgress,
	type LedgerHistoryEntry,
	type LedgerHistoryFilter,
} from "../ledger.types";
import { formatCompactCurrency, getFirstName } from "../utils/formatters";

export const FILTER_OPTIONS: ReadonlyArray<{
	value: LedgerHistoryFilter;
	label: string;
}> = [
	{ value: "all", label: "All" },
	{ value: "credit", label: "Lent" },
	{ value: "borrow", label: "Borrowed" },
	{ value: "repayment", label: "Paid back" },
];

export function getEntryStorySummary(
	entry: LedgerHistoryEntry,
	currency: string,
	locale: string,
): string {
	const firstName = getFirstName(entry.counterpartyName);
	const progress = getEntryPaymentProgress(entry);
	const fmt = (val: number) => formatCompactCurrency(val, currency, locale);

	let pendingSuffix = "";
	if (progress.hasPendingPayments) {
		const projectedText =
			progress.projectedRemainingAmount === 0
				? "all even once accepted"
				: `${fmt(progress.projectedRemainingAmount)} left once accepted`;
		pendingSuffix = ` · ${fmt(progress.pendingAmount)} pending (${projectedText})`;
	}

	if (progress.hasPayments) {
		const paidText = fmt(progress.paidAmount);
		const totalText = fmt(progress.totalAmount);
		const leftText = fmt(progress.remainingAmount);
		const confirmedPayments = (entry.payments ?? []).filter(
			(p) => p.status !== "pending",
		);
		const hasOffsets = confirmedPayments.some((p) => p.kind === "offset");
		const hasDirectPayments = confirmedPayments.some(
			(p) => p.kind !== "offset",
		);
		const payer =
			entry.type === "borrow" ? "You paid back" : `${firstName} paid back`;

		if (hasOffsets && !hasDirectPayments) {
			return progress.remainingAmount === 0
				? `Consolidated ${totalText} across tabs · all even`
				: `Offset ${paidText} of ${totalText} across tabs · ${leftText} left${pendingSuffix}`;
		}

		if (hasOffsets && hasDirectPayments) {
			return progress.remainingAmount === 0
				? `Paid & offset all ${totalText} · all even`
				: `Paid & offset ${paidText} of ${totalText} · ${leftText} left${pendingSuffix}`;
		}

		return progress.remainingAmount === 0
			? `${payer} all ${totalText} · all even`
			: `${payer} ${paidText} of ${totalText} · ${leftText} left${pendingSuffix}`;
	}

	const action =
		entry.type === "credit"
			? `You covered ${firstName}`
			: entry.type === "borrow"
				? `${firstName} covered you`
				: `${firstName} paid you back`;

	if (entry.status === "disputed") {
		return `${action} · needs a quick double-check`;
	}
	if (entry.status === "settled" || entry.type === "repayment") {
		return `${action} · all even`;
	}
	if (progress.hasPendingPayments) {
		return `${action}${pendingSuffix}`;
	}
	return `${action} · still open`;
}

/**
 * Formats the secondary caption under an entry's amount when it already has
 * confirmed partial payments or offsets.
 */
export function getPartialPaymentSublabel(
	progress: EntryPaymentProgress,
	currency: string,
	locale: string,
): string {
	const fmt = (val: number) => formatCompactCurrency(val, currency, locale);
	if (progress.remainingAmount === 0) return "All paid";
	if (!progress.hasPendingPayments) return `of ${fmt(progress.totalAmount)}`;
	if (progress.projectedRemainingAmount === 0) {
		return `${fmt(progress.pendingAmount)} pending · all even if okayed`;
	}
	return `${fmt(progress.pendingAmount)} pending · ${fmt(progress.projectedRemainingAmount)} left`;
}

/**
 * Formats the pending-projection caption for an open entry with pending payments
 * (and no confirmed payments yet).
 */
export function getPendingProjectionLabel(
	progress: EntryPaymentProgress,
	currency: string,
	locale: string,
): string {
	const fmt = (val: number) => formatCompactCurrency(val, currency, locale);
	if (progress.projectedRemainingAmount === 0) {
		return `${fmt(progress.pendingAmount)} pending → all even`;
	}
	return `${fmt(progress.pendingAmount)} pending → ${fmt(progress.projectedRemainingAmount)} left`;
}
