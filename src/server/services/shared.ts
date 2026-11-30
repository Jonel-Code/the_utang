import { roundCents } from "#/domain/ledger.types.ts";
import { Contract } from "#/models/index.ts";
import type { TransactionType, UserRecord } from "#/orm/index.ts";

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

export interface UserSummary {
	id: string;
	name: string;
	handle: string;
	avatarUrl: string | null;
}

export function toUserSummary(user: UserRecord): UserSummary {
	return {
		id: user.id,
		name: user.name,
		handle: user.handle,
		avatarUrl: user.avatarUrl,
	};
}

/**
 * Synthetic payment ID protocol shared by `consolidation.ts` (producer) and
 * `ledger.mutations.ts` (highlight lookup after approval).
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

/**
 * When a pending credit/borrow request is cancelled or declined, any draft
 * contract created for it should also be marked `cancelled`.
 */
export async function cancelDraftContractIfNeeded(
	contractId: string | null,
	txType: TransactionType,
): Promise<void> {
	if (!contractId || txType === "repayment") return;
	const contract = await Contract.find(contractId);
	if (contract && contract.status === "draft") {
		await contract.update({ status: "cancelled" });
	}
}
