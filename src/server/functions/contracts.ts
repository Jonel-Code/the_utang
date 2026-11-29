import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ServiceError } from "../errors.ts";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { contractService } from "../services/contract.service.ts";

const listContractsSchema = z
	.object({
		status: z
			.enum(["draft", "active", "settled", "disputed", "cancelled"])
			.optional(),
	})
	.optional();

const contractIdSchema = z.object({
	id: z.string().uuid("Invalid contract id."),
});

/** Scoped strictly to contracts where the authenticated caller is lender or borrower. */
export const listContractsFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => listContractsSchema.parse(data) ?? {})
	.handler(({ data, context }) =>
		contractService.list({
			userId: context.user.id,
			status: data.status,
		}),
	);

export const getContractWithTransactionsFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => contractIdSchema.parse(data))
	.handler(async ({ data, context }) => {
		const res = await contractService.getWithTransactions(data.id);
		if (
			res.contract.lenderId !== context.user.id &&
			res.contract.borrowerId !== context.user.id
		) {
			throw new ServiceError(
				"FORBIDDEN",
				"You do not have access to this contract.",
			);
		}
		return res;
	});
