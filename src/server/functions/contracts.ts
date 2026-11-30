import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { contractService } from "../services/contract.service.ts";
import { contractStatusSchema, uuidSchema } from "./schemas.ts";
import { withServiceErrorStatus } from "./withServiceErrorStatus.ts";

const listContractsSchema = z
	.object({
		status: contractStatusSchema.optional(),
	})
	.optional()
	.default({});

const contractIdSchema = z.object({
	id: uuidSchema,
});

/** Scoped strictly to contracts where the authenticated caller is lender or borrower. */
export const listContractsFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => listContractsSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			contractService.list({
				userId: context.user.id,
				status: data.status,
			}),
		),
	);

export const getContractWithTransactionsFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => contractIdSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			contractService.getWithTransactions(data.id, context.user.id),
		),
	);
