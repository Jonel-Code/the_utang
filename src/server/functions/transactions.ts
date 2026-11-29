import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ServiceError } from "../errors.ts";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { transactionService } from "../services/transaction.service.ts";

const listTransactionsSchema = z
	.object({
		contractId: z.string().uuid().optional(),
		status: z
			.enum([
				"pending",
				"confirmed",
				"settled",
				"disputed",
				"declined",
				"cancelled",
			])
			.optional(),
	})
	.optional();

const transactionIdSchema = z.object({
	id: z.string().uuid("Invalid transaction id."),
});

/** Scoped strictly to transactions where the authenticated caller is a participant. */
export const listTransactionsFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => listTransactionsSchema.parse(data) ?? {})
	.handler(({ data, context }) =>
		transactionService.list({
			userId: context.user.id,
			contractId: data.contractId,
			status: data.status,
		}),
	);

export const getTransactionFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => transactionIdSchema.parse(data))
	.handler(async ({ data, context }) => {
		const tx = await transactionService.getById(data.id);
		if (tx.fromUserId !== context.user.id && tx.toUserId !== context.user.id) {
			throw new ServiceError(
				"FORBIDDEN",
				"You do not have access to this transaction.",
			);
		}
		return tx;
	});
