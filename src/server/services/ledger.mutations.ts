import { Contract, Transaction, User } from "#/models/index.ts";
import type { TransactionRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import { roundMoney } from "./consolidation.ts";
import { getLedgerOverview } from "./ledger.overview.ts";
import type {
	CreateLedgerRequestInput,
	LedgerOverviewData,
	RecordPartialPaymentInput,
} from "./ledger.types.ts";
import { assertConnected, isBlockedBetween } from "./peer.queries.ts";
import {
	cancelDraftContractIfNeeded,
	matchesPaymentSource,
	toMoney,
} from "./shared.ts";

function getLenderAndBorrower(
	tx: Pick<TransactionRecord, "fromUserId" | "toUserId" | "type">,
): { lenderId: string; borrowerId: string } {
	if (tx.type === "credit") {
		return { lenderId: tx.fromUserId, borrowerId: tx.toUserId };
	}
	return { lenderId: tx.toUserId, borrowerId: tx.fromUserId };
}

async function loadPendingTransaction(
	transactionId: string,
): Promise<Transaction> {
	const tx = await Transaction.find(transactionId);
	if (!tx) {
		throw new ServiceError("NOT_FOUND", "Ledger request not found.");
	}
	if (tx.status !== "pending") {
		throw new ServiceError(
			"CONFLICT",
			"This request has already been resolved.",
		);
	}
	return tx;
}

/**
 * Recomputes whether a contract's confirmed repayments cover its principal,
 * settling both the contract and its parent loan if so.
 * Returns the parent loan ID so callers don't need a second `Transaction.forContract` query.
 */
async function syncContractSettlement(
	contractId: string,
): Promise<{ parentLoanId: string | null }> {
	const contract = await Contract.find(contractId);
	if (!contract) {
		return { parentLoanId: null };
	}

	const contractTxns = await Transaction.forContract(contractId).get();
	const parentLoan = contractTxns.find(
		(row) => row.type === "credit" || row.type === "borrow",
	);
	const settledRepayments = contractTxns
		.filter(
			(tx) =>
				tx.type === "repayment" &&
				(tx.status === "settled" || tx.status === "confirmed"),
		)
		.reduce((sum, tx) => sum + Number(tx.amount), 0);

	if (roundMoney(settledRepayments) >= toMoney(contract.principalAmount)) {
		if (contract.status !== "settled") {
			await contract.update({ status: "settled" });
		}
		if (parentLoan && parentLoan.status === "confirmed") {
			await parentLoan.update({ status: "settled" });
		}
	}

	return { parentLoanId: parentLoan?.id ?? null };
}

/**
 * Computes UI feedback after approving a request:
 * - `highlightEntryId`: points to the parent/absorbed loan row when a repayment was folded in.
 * - `consolidatedAmount`: total confirmed cross-entry offset absorbed by the approved slip.
 */
function resolveApprovalFeedback(
	txType: TransactionRecord["type"],
	updatedTxId: string,
	initialHighlightId: string,
	overview: LedgerOverviewData,
): { highlightEntryId: string; consolidatedAmount: number } {
	let highlightEntryId = initialHighlightId;

	if (
		txType === "repayment" &&
		!overview.history.some((entry) => entry.id === highlightEntryId)
	) {
		const absorbedInto = overview.history.find((entry) =>
			entry.payments?.some((p) => matchesPaymentSource(p.id, updatedTxId)),
		);
		if (absorbedInto) {
			highlightEntryId = absorbedInto.id;
		}
	}

	const approvedHistoryEntry = overview.history.find(
		(entry) => entry.id === updatedTxId,
	);
	const consolidatedAmount = roundMoney(
		(approvedHistoryEntry?.payments ?? [])
			.filter((p) => p.kind === "offset" && p.status !== "pending")
			.reduce((sum, p) => sum + p.amount, 0),
	);

	return { highlightEntryId, consolidatedAmount };
}

export async function createLedgerRequest(
	input: CreateLedgerRequestInput,
): Promise<{ transaction: TransactionRecord; overview: LedgerOverviewData }> {
	const amount = toMoney(input.amount);
	const note = input.note.trim();

	if (!input.fromUserId || !input.toUserId) {
		throw new ServiceError("VALIDATION", "Both users are required.");
	}
	if (input.fromUserId === input.toUserId) {
		throw new ServiceError(
			"VALIDATION",
			"You cannot create a ledger entry with yourself.",
		);
	}
	if (!Number.isFinite(amount) || amount <= 0) {
		throw new ServiceError("VALIDATION", "Amount must be greater than zero.");
	}
	if (!note) {
		throw new ServiceError(
			"VALIDATION",
			"Add a short note so you both remember what this was for.",
		);
	}

	const [fromUser, toUser] = await Promise.all([
		User.find(input.fromUserId),
		User.find(input.toUserId),
	]);
	if (!fromUser || !toUser) {
		throw new ServiceError("NOT_FOUND", "Selected friend was not found.");
	}

	// Enforce explicit peer graph: only accepted (non-blocked) peers can create new slips.
	await assertConnected(input.fromUserId, input.toUserId);

	let contractId: string | null = input.contractId ?? null;

	if ((input.type === "credit" || input.type === "borrow") && !contractId) {
		const { lenderId, borrowerId } = getLenderAndBorrower({
			fromUserId: input.fromUserId,
			toUserId: input.toUserId,
			type: input.type,
		});
		const contract = await Contract.create({
			lenderId,
			borrowerId,
			title: note.slice(0, 255),
			principalAmount: amount,
			currency: "USD",
			status: "draft",
		});
		contractId = contract.id;
	}

	const created = await Transaction.create({
		contractId,
		fromUserId: input.fromUserId,
		toUserId: input.toUserId,
		type: input.type,
		amount,
		currency: "USD",
		note,
		status: "pending",
		occurredAt: new Date(),
	});

	const overview = await getLedgerOverview(input.fromUserId);
	return { transaction: created.toJSON(), overview };
}

export async function approveLedgerRequest(
	transactionId: string,
	actorUserId: string,
): Promise<{
	transaction: TransactionRecord;
	highlightEntryId: string;
	consolidatedAmount: number;
	overview: LedgerOverviewData;
}> {
	const tx = await loadPendingTransaction(transactionId);
	if (tx.toUserId !== actorUserId) {
		throw new ServiceError(
			"FORBIDDEN",
			"Only the recipient of a request can approve it.",
		);
	}

	// Prevent approving new loans across an active block while still allowing repayments on existing debt.
	if (
		tx.type !== "repayment" &&
		(await isBlockedBetween(tx.fromUserId, tx.toUserId))
	) {
		throw new ServiceError(
			"FORBIDDEN",
			"Cannot approve a new loan slip while a block is active between peers.",
		);
	}

	const nextStatus = tx.type === "repayment" ? "settled" : "confirmed";
	const updated = await tx.update({ status: nextStatus });

	let initialHighlightId = updated.id;

	if (tx.contractId) {
		if (tx.type === "repayment") {
			const { parentLoanId } = await syncContractSettlement(tx.contractId);
			if (parentLoanId) {
				initialHighlightId = parentLoanId;
			}
		} else {
			const contract = await Contract.find(tx.contractId);
			if (contract && contract.status === "draft") {
				await contract.update({ status: "active" });
			}
		}
	}

	const overview = await getLedgerOverview(actorUserId);
	const { highlightEntryId, consolidatedAmount } = resolveApprovalFeedback(
		tx.type,
		updated.id,
		initialHighlightId,
		overview,
	);

	return {
		transaction: updated.toJSON(),
		highlightEntryId,
		consolidatedAmount,
		overview,
	};
}

export async function declineLedgerRequest(
	transactionId: string,
	actorUserId: string,
): Promise<{ transaction: TransactionRecord; overview: LedgerOverviewData }> {
	const tx = await loadPendingTransaction(transactionId);
	if (tx.toUserId !== actorUserId) {
		throw new ServiceError(
			"FORBIDDEN",
			"Only the recipient of a request can decline it.",
		);
	}

	const updated = await tx.update({ status: "declined" });
	await cancelDraftContractIfNeeded(tx.contractId, tx.type);

	const overview = await getLedgerOverview(actorUserId);
	return { transaction: updated.toJSON(), overview };
}

export async function cancelLedgerRequest(
	transactionId: string,
	actorUserId: string,
): Promise<{ transaction: TransactionRecord; overview: LedgerOverviewData }> {
	const tx = await loadPendingTransaction(transactionId);
	if (tx.fromUserId !== actorUserId) {
		throw new ServiceError(
			"FORBIDDEN",
			"Only the sender of a request can cancel it.",
		);
	}

	const updated = await tx.update({ status: "cancelled" });
	await cancelDraftContractIfNeeded(tx.contractId, tx.type);

	const overview = await getLedgerOverview(actorUserId);
	return { transaction: updated.toJSON(), overview };
}

export async function recordPartialPayment(
	input: RecordPartialPaymentInput,
): Promise<{
	transaction: TransactionRecord;
	mode: "settled" | "pending_confirmation";
	highlightEntryId: string;
	overview: LedgerOverviewData;
}> {
	const amount = toMoney(input.amount);
	if (!Number.isFinite(amount) || amount <= 0) {
		throw new ServiceError(
			"VALIDATION",
			"Payment amount must be greater than zero.",
		);
	}

	const parentTx = await Transaction.find(input.transactionId);
	if (!parentTx) {
		throw new ServiceError("NOT_FOUND", "Original ledger entry not found.");
	}
	if (parentTx.type !== "credit" && parentTx.type !== "borrow") {
		throw new ServiceError(
			"VALIDATION",
			"Payments can only be logged against a loan or borrow entry.",
		);
	}
	if (parentTx.status !== "confirmed") {
		throw new ServiceError(
			"CONFLICT",
			"This entry is already settled or not yet confirmed.",
		);
	}

	const { lenderId, borrowerId } = getLenderAndBorrower(parentTx);
	if (input.actorUserId !== lenderId && input.actorUserId !== borrowerId) {
		throw new ServiceError(
			"FORBIDDEN",
			"You are not a participant in this ledger entry.",
		);
	}

	// When the lender records receiving money, settle immediately.
	// When the borrower logs paying back, send a pending receipt for the lender to confirm.
	const actorIsLender = input.actorUserId === lenderId;

	// Authorize BEFORE any database writes (such as lazy contract creation below).
	// Existing confirmed loans remain settleable by the lender even if blocked or unfriended,
	// so blocking cannot erase owed balances. However, a blocked borrower cannot send new
	// pending repayment notifications.
	if (!actorIsLender && (await isBlockedBetween(lenderId, borrowerId))) {
		throw new ServiceError(
			"FORBIDDEN",
			"Cannot send a pending repayment request while a block is active between peers.",
		);
	}

	let contractId = parentTx.contractId;
	if (!contractId) {
		const contract = await Contract.create({
			lenderId,
			borrowerId,
			title: parentTx.note || "Shared expense",
			principalAmount: Number(parentTx.amount),
			currency: parentTx.currency,
			status: "active",
		});
		contractId = contract.id;
		await parentTx.update({ contractId });
	}

	const created = await Transaction.create({
		contractId,
		fromUserId: borrowerId,
		toUserId: lenderId,
		type: "repayment",
		amount,
		currency: parentTx.currency,
		note: input.note?.trim() || "Partial payment",
		status: actorIsLender ? "settled" : "pending",
		occurredAt: new Date(),
	});

	if (actorIsLender) {
		await syncContractSettlement(contractId);
	}

	const overview = await getLedgerOverview(input.actorUserId);
	return {
		transaction: created.toJSON(),
		mode: actorIsLender ? "settled" : "pending_confirmation",
		highlightEntryId: parentTx.id,
		overview,
	};
}
