import { createServerFn } from "@tanstack/react-start";
import type { ContractStatus } from "#/orm/index.ts";
import {
	type CreateContractInput,
	contractService,
	type ListContractsFilter,
	type UpdateContractInput,
} from "../services/contract.service.ts";

export const listContractsFn = createServerFn({ method: "GET" })
	.validator((data?: ListContractsFilter) => data ?? {})
	.handler(({ data }) => contractService.list(data));

export const getContractFn = createServerFn({ method: "GET" })
	.validator((data: { id: string }) => data)
	.handler(({ data }) => contractService.getById(data.id));

export const getContractWithTransactionsFn = createServerFn({ method: "GET" })
	.validator((data: { id: string }) => data)
	.handler(({ data }) => contractService.getWithTransactions(data.id));

export const createContractFn = createServerFn({ method: "POST" })
	.validator((data: CreateContractInput) => data)
	.handler(({ data }) => contractService.create(data));

export const updateContractFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; patch: UpdateContractInput }) => data)
	.handler(({ data }) => contractService.update(data.id, data.patch));

export const updateContractStatusFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; status: ContractStatus }) => data)
	.handler(({ data }) => contractService.updateStatus(data.id, data.status));

export const deleteContractFn = createServerFn({ method: "POST" })
	.validator((data: { id: string }) => data)
	.handler(({ data }) => contractService.remove(data.id));
