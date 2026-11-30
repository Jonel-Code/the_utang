import { createServerFn } from "@tanstack/react-start";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { contractService } from "../services/contract.service.ts";
import {
	contractIdRequestSchema,
	listContractsRequestSchema,
} from "../validation/contract.schemas.ts";
import { createRequestValidator } from "../validation/validator.ts";
import { withServiceErrorStatus } from "./withServiceErrorStatus.ts";

/** Scoped strictly to contracts where the authenticated caller is lender or borrower. */
export const listContractsFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(listContractsRequestSchema))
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
	.validator(createRequestValidator(contractIdRequestSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			contractService.getWithTransactions(data.id, context.user.id),
		),
	);
