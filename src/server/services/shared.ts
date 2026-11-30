import {
	MONEY_EPSILON,
	makeFifoSplitPaymentId,
	matchesPaymentSource,
	roundMoney,
	toIso,
	toMoney,
} from "#/domain/money.ts";
import { Contract } from "#/models/index.ts";
import type { TransactionType, UserRecord } from "#/orm/index.ts";

export {
	MONEY_EPSILON,
	makeFifoSplitPaymentId,
	matchesPaymentSource,
	roundMoney,
	toIso,
	toMoney,
};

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
