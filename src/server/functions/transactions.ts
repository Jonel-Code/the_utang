import { createServerFn } from "@tanstack/react-start";
import type { TransactionStatus } from "#/orm/index.ts";
import {
	type CreateTransactionInput,
	type ListTransactionsFilter,
	transactionService,
	type UpdateTransactionInput,
} from "../services/transaction.service.ts";

export const listTransactionsFn = createServerFn({ method: "GET" })
	.validator((data?: ListTransactionsFilter) => data ?? {})
	.handler(({ data }) => transactionService.list(data));

export const getTransactionFn = createServerFn({ method: "GET" })
	.validator((data: { id: string }) => data)
	.handler(({ data }) => transactionService.getById(data.id));

export const createTransactionFn = createServerFn({ method: "POST" })
	.validator((data: CreateTransactionInput) => data)
	.handler(({ data }) => transactionService.create(data));

export const updateTransactionFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; patch: UpdateTransactionInput }) => data)
	.handler(({ data }) => transactionService.update(data.id, data.patch));

export const updateTransactionStatusFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; status: TransactionStatus }) => data)
	.handler(({ data }) => transactionService.updateStatus(data.id, data.status));

export const deleteTransactionFn = createServerFn({ method: "POST" })
	.validator((data: { id: string }) => data)
	.handler(({ data }) => transactionService.remove(data.id));
