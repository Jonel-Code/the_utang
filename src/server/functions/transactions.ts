import { createServerFn } from "@tanstack/react-start";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { transactionService } from "../services/transaction.service.ts";
import {
	listTransactionsRequestSchema,
	transactionIdRequestSchema,
} from "../validation/transaction.schemas.ts";
import { createRequestValidator } from "../validation/validator.ts";
import { withServiceErrorStatus } from "./withServiceErrorStatus.ts";

/** Scoped strictly to transactions where the authenticated caller is a participant. */
export const listTransactionsFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(listTransactionsRequestSchema))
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
	.validator(createRequestValidator(transactionIdRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			transactionService.getById(data.id, context.user.id),
		),
	);
