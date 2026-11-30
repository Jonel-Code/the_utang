import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { transactionService } from "../services/transaction.service.ts";
import { transactionStatusSchema, uuidSchema } from "./schemas.ts";
import { withServiceErrorStatus } from "./withServiceErrorStatus.ts";

const listTransactionsSchema = z
	.object({
		contractId: uuidSchema.optional(),
		status: transactionStatusSchema.optional(),
	})
	.optional()
	.default({});

const transactionIdSchema = z.object({
	id: uuidSchema,
});

/** Scoped strictly to transactions where the authenticated caller is a participant. */
export const listTransactionsFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => listTransactionsSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			transactionService.list({
				userId: context.user.id,
				contractId: data.contractId,
				status: data.status,
			}),
		),
	);

export const getTransactionFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => transactionIdSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			transactionService.getById(data.id, context.user.id),
		),
	);
