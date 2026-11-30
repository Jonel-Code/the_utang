import { roundCents } from "./ledger.types.ts";

/**
 * Floating-point tolerance for settled/remaining currency comparisons ($0.001).
 * Amounts at or below this threshold are treated as zero after cent rounding.
 */
export const MONEY_EPSILON = 0.001;

export function roundMoney(value: number): number {
	return roundCents(value);
}

export function toMoney(value: number | string): number {
	return roundMoney(Number(value));
}

export function toIso(date: Date | string): string {
	return date instanceof Date
		? date.toISOString()
		: new Date(date).toISOString();
}

/**
 * Synthetic payment ID protocol shared by `consolidation.ts` (producer) and
 * mutation handlers (highlight lookup after approval).
 */
export function makeFifoSplitPaymentId(
	txId: string,
	loanTxId: string,
	isPending = false,
): string {
	const prefix = isPending ? `pending-${txId}` : txId;
	return `${prefix}-fifo-${loanTxId}`;
}

export function matchesPaymentSource(paymentId: string, txId: string): boolean {
	return paymentId === txId || paymentId.startsWith(`${txId}-fifo-`);
}
