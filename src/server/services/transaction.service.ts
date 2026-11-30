import { Transaction } from "#/models/index.ts";
import type { TransactionRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import { uuidSchema } from "../validation/common.schemas.ts";
import {
	type CreateTransactionInput,
	createTransactionServiceSchema,
	getTransactionByIdArgsSchema,
	type ListTransactionsFilter,
	listTransactionsFilterSchema,
	type UpdateTransactionInput,
	updateTransactionArgsSchema,
	updateTransactionStatusArgsSchema,
} from "../validation/transaction.schemas.ts";
import { withArgsValidation, withValidation } from "../validation/validator.ts";

export type {
	CreateTransactionInput,
	ListTransactionsFilter,
	UpdateTransactionInput,
};

export const transactionService = {
	list: withValidation(
		listTransactionsFilterSchema,
		async (filter): Promise<TransactionRecord[]> => {
			const query = filter.userId
				? Transaction.forUser(filter.userId)
				: Transaction.query();

			if (filter.contractId) {
				query.where("contractId", filter.contractId);
			}
			if (filter.status) {
				query.where("status", filter.status);
			}

			const rows = await query.latest("occurredAt").get();
			return rows.map((tx) => tx.toJSON());
		},
	),

	getById: withArgsValidation(
		getTransactionByIdArgsSchema,
		async (id, viewerUserId): Promise<TransactionRecord> => {
			const tx = await Transaction.find(id);
			if (!tx) {
				throw new ServiceError("NOT_FOUND", `Transaction "${id}" not found.`);
			}
			if (
				viewerUserId &&
				tx.fromUserId !== viewerUserId &&
				tx.toUserId !== viewerUserId
			) {
				throw new ServiceError(
					"FORBIDDEN",
					"You do not have access to this transaction.",
				);
			}
			return tx.toJSON();
		},
	),

	create: withValidation(
		createTransactionServiceSchema,
		async (input): Promise<TransactionRecord> => {
			const created = await Transaction.create(input);
			return created.toJSON();
		},
	),

	update: withArgsValidation(
		updateTransactionArgsSchema,
		async (id, input): Promise<TransactionRecord> => {
			const tx = await Transaction.find(id);
			if (!tx) {
				throw new ServiceError("NOT_FOUND", `Transaction "${id}" not found.`);
			}
			const updated = await tx.update(input);
			return updated.toJSON();
		},
	),

	updateStatus: withArgsValidation(
		updateTransactionStatusArgsSchema,
		async (id, status): Promise<TransactionRecord> => {
			const tx = await Transaction.find(id);
			if (!tx) {
				throw new ServiceError("NOT_FOUND", `Transaction "${id}" not found.`);
			}
			const updated = await tx.update({ status });
			return updated.toJSON();
		},
	),

	remove: withValidation(
		uuidSchema,
		async (id): Promise<{ deleted: boolean }> => {
			const tx = await Transaction.find(id);
			if (!tx) {
				throw new ServiceError("NOT_FOUND", `Transaction "${id}" not found.`);
			}
			const deleted = await tx.delete();
			return { deleted };
		},
	),
};
