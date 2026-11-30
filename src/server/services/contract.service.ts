import { Contract } from "#/models/index.ts";
import type { ContractRecord, TransactionRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import { uuidSchema } from "../validation/common.schemas.ts";
import {
	type CreateContractInput,
	createContractServiceSchema,
	getContractWithTransactionsArgsSchema,
	type ListContractsFilter,
	listContractsFilterSchema,
	type UpdateContractInput,
	updateContractArgsSchema,
	updateContractStatusArgsSchema,
} from "../validation/contract.schemas.ts";
import { withArgsValidation, withValidation } from "../validation/validator.ts";

export type { CreateContractInput, ListContractsFilter, UpdateContractInput };

export const contractService = {
	list: withValidation(
		listContractsFilterSchema,
		async (filter): Promise<ContractRecord[]> => {
			const query = filter.userId
				? Contract.forUser(filter.userId)
				: Contract.query();

			if (filter.status) {
				query.where("status", filter.status);
			}

			const rows = await query.latest().get();
			return rows.map((contract) => contract.toJSON());
		},
	),

	getById: withValidation(uuidSchema, async (id): Promise<ContractRecord> => {
		const contract = await Contract.find(id);
		if (!contract) {
			throw new ServiceError("NOT_FOUND", `Contract "${id}" not found.`);
		}
		return contract.toJSON();
	}),

	getWithTransactions: withArgsValidation(
		getContractWithTransactionsArgsSchema,
		async (
			id,
			viewerUserId,
		): Promise<{
			contract: ContractRecord;
			transactions: TransactionRecord[];
		}> => {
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
	),

	create: withValidation(
		createContractServiceSchema,
		async (input): Promise<ContractRecord> => {
			const created = await Contract.create(input);
			return created.toJSON();
		},
	),

	update: withArgsValidation(
		updateContractArgsSchema,
		async (id, input): Promise<ContractRecord> => {
			const contract = await Contract.find(id);
			if (!contract) {
				throw new ServiceError("NOT_FOUND", `Contract "${id}" not found.`);
			}
			const updated = await contract.update(input);
			return updated.toJSON();
		},
	),

	updateStatus: withArgsValidation(
		updateContractStatusArgsSchema,
		async (id, status): Promise<ContractRecord> => {
			const contract = await Contract.find(id);
			if (!contract) {
				throw new ServiceError("NOT_FOUND", `Contract "${id}" not found.`);
			}
			const updated = await contract.update({ status });
			return updated.toJSON();
		},
	),

	remove: withValidation(
		uuidSchema,
		async (id): Promise<{ deleted: boolean }> => {
			const contract = await Contract.find(id);
			if (!contract) {
				throw new ServiceError("NOT_FOUND", `Contract "${id}" not found.`);
			}
			const deleted = await contract.delete();
			return { deleted };
		},
	),
};
