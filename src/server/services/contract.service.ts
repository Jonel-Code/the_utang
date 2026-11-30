import { Contract } from "#/models/index.ts";
import type {
	ContractRecord,
	ContractStatus,
	NewContractRecord,
	TransactionRecord,
} from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";

export interface ListContractsFilter {
	userId?: string;
	status?: ContractStatus;
}

export type CreateContractInput = Pick<
	NewContractRecord,
	| "lenderId"
	| "borrowerId"
	| "title"
	| "terms"
	| "principalAmount"
	| "currency"
	| "status"
	| "dueDate"
>;

export type UpdateContractInput = Partial<
	Pick<
		NewContractRecord,
		"title" | "terms" | "principalAmount" | "currency" | "status" | "dueDate"
	>
>;

export const contractService = {
	async list(filter: ListContractsFilter = {}): Promise<ContractRecord[]> {
		const query = filter.userId
			? Contract.forUser(filter.userId)
			: Contract.query();

		if (filter.status) {
			query.where("status", filter.status);
		}

		const rows = await query.latest().get();
		return rows.map((contract) => contract.toJSON());
	},

	async getById(id: string): Promise<ContractRecord> {
		const contract = await Contract.find(id);
		if (!contract) {
			throw new ServiceError("NOT_FOUND", `Contract "${id}" not found.`);
		}
		return contract.toJSON();
	},

	async getWithTransactions(
		id: string,
		viewerUserId?: string,
	): Promise<{
		contract: ContractRecord;
		transactions: TransactionRecord[];
	}> {
		const contract = await Contract.find(id);
		if (!contract) {
			throw new ServiceError("NOT_FOUND", `Contract "${id}" not found.`);
		}
		if (
			viewerUserId &&
			contract.lenderId !== viewerUserId &&
			contract.borrowerId !== viewerUserId
		) {
			throw new ServiceError(
				"FORBIDDEN",
				"You do not have access to this contract.",
			);
		}
		const txns = await contract.transactions().latest("occurredAt").get();
		return {
			contract: contract.toJSON(),
			transactions: txns.map((tx) => tx.toJSON()),
		};
	},

	async create(input: CreateContractInput): Promise<ContractRecord> {
		if (input.lenderId === input.borrowerId) {
			throw new ServiceError(
				"VALIDATION",
				"Lender and borrower cannot be the same user.",
			);
		}
		if (input.principalAmount <= 0) {
			throw new ServiceError(
				"VALIDATION",
				"Principal amount must be greater than zero.",
			);
		}

		const title = input.title.trim();
		if (!title) {
			throw new ServiceError("VALIDATION", "Contract title is required.");
		}

		const created = await Contract.create({
			...input,
			title,
			currency: input.currency ?? "USD",
			status: input.status ?? "active",
		});
		return created.toJSON();
	},

	async update(
		id: string,
		input: UpdateContractInput,
	): Promise<ContractRecord> {
		const contract = await Contract.find(id);
		if (!contract) {
			throw new ServiceError("NOT_FOUND", `Contract "${id}" not found.`);
		}
		if (input.principalAmount !== undefined && input.principalAmount <= 0) {
			throw new ServiceError(
				"VALIDATION",
				"Principal amount must be greater than zero.",
			);
		}

		const updated = await contract.update({
			...input,
			...(input.title !== undefined ? { title: input.title.trim() } : {}),
		});
		return updated.toJSON();
	},

	async updateStatus(
		id: string,
		status: ContractStatus,
	): Promise<ContractRecord> {
		const contract = await Contract.find(id);
		if (!contract) {
			throw new ServiceError("NOT_FOUND", `Contract "${id}" not found.`);
		}
		const updated = await contract.update({ status });
		return updated.toJSON();
	},

	async remove(id: string): Promise<{ deleted: boolean }> {
		const contract = await Contract.find(id);
		if (!contract) {
			throw new ServiceError("NOT_FOUND", `Contract "${id}" not found.`);
		}
		const deleted = await contract.delete();
		return { deleted };
	},
};
