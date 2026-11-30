import { Transaction } from "#/models/index.ts";
import type {
	NewTransactionRecord,
	TransactionRecord,
	TransactionStatus,
} from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";

export interface ListTransactionsFilter {
	userId?: string;
	contractId?: string;
	status?: TransactionStatus;
}

export type CreateTransactionInput = Pick<
	NewTransactionRecord,
	| "contractId"
	| "fromUserId"
	| "toUserId"
	| "type"
	| "amount"
	| "currency"
	| "note"
	| "status"
	| "occurredAt"
>;

export type UpdateTransactionInput = Partial<
	Pick<
		NewTransactionRecord,
		"amount" | "currency" | "note" | "status" | "occurredAt"
	>
>;

export const transactionService = {
	async list(
		filter: ListTransactionsFilter = {},
	): Promise<TransactionRecord[]> {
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

	async getById(id: string, viewerUserId?: string): Promise<TransactionRecord> {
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

	async create(input: CreateTransactionInput): Promise<TransactionRecord> {
		if (input.fromUserId === input.toUserId) {
			throw new ServiceError(
				"VALIDATION",
				"Sender and recipient cannot be the same user.",
			);
		}
		if (input.amount <= 0) {
			throw new ServiceError(
				"VALIDATION",
				"Transaction amount must be greater than zero.",
			);
		}

		const created = await Transaction.create({
			...input,
			currency: input.currency ?? "USD",
			note: input.note?.trim() ?? "",
			status: input.status ?? "pending",
		});
		return created.toJSON();
	},

	async update(
		id: string,
		input: UpdateTransactionInput,
	): Promise<TransactionRecord> {
		const tx = await Transaction.find(id);
		if (!tx) {
			throw new ServiceError("NOT_FOUND", `Transaction "${id}" not found.`);
		}
		if (input.amount !== undefined && input.amount <= 0) {
			throw new ServiceError(
				"VALIDATION",
				"Transaction amount must be greater than zero.",
			);
		}

		const updated = await tx.update({
			...input,
			...(input.note !== undefined ? { note: input.note.trim() } : {}),
		});
		return updated.toJSON();
	},

	async updateStatus(
		id: string,
		status: TransactionStatus,
	): Promise<TransactionRecord> {
		const tx = await Transaction.find(id);
		if (!tx) {
			throw new ServiceError("NOT_FOUND", `Transaction "${id}" not found.`);
		}
		const updated = await tx.update({ status });
		return updated.toJSON();
	},

	async remove(id: string): Promise<{ deleted: boolean }> {
		const tx = await Transaction.find(id);
		if (!tx) {
			throw new ServiceError("NOT_FOUND", `Transaction "${id}" not found.`);
		}
		const deleted = await tx.delete();
		return { deleted };
	},
};
