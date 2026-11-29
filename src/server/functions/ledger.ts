import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { ledgerService } from "../services/ledger.service.ts";
import { withServiceErrorStatus } from "./withServiceErrorStatus.ts";

const uuidSchema = z.string().uuid("Invalid identifier.");

const createLedgerRequestSchema = z.object({
	toUserId: uuidSchema,
	type: z.enum(["credit", "borrow", "repayment"]),
	amount: z
		.number()
		.finite()
		.positive("Amount must be greater than zero.")
		.max(1_000_000),
	note: z.string().trim().min(1, "Add a short note.").max(255),
	contractId: uuidSchema.nullable().optional(),
});

const requestActionSchema = z.object({
	transactionId: uuidSchema,
});

const recordPartialPaymentSchema = z.object({
	transactionId: uuidSchema,
	amount: z
		.number()
		.finite()
		.positive("Payment amount must be greater than zero.")
		.max(1_000_000),
	note: z.string().trim().max(255).optional(),
});

export const getLedgerOverviewFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.handler(({ context }) =>
		withServiceErrorStatus(() => ledgerService.getOverview(context.user.id)),
	);

export const createLedgerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => createLedgerRequestSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.createRequest({
				fromUserId: context.user.id,
				toUserId: data.toUserId,
				type: data.type,
				amount: data.amount,
				note: data.note,
				contractId: data.contractId ?? null,
			}),
		),
	);

export const approveLedgerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => requestActionSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.approveRequest(data.transactionId, context.user.id),
		),
	);

export const declineLedgerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => requestActionSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.declineRequest(data.transactionId, context.user.id),
		),
	);

export const cancelLedgerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => requestActionSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.cancelRequest(data.transactionId, context.user.id),
		),
	);

export const recordPartialPaymentFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => recordPartialPaymentSchema.parse(data))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.recordPartialPayment({
				transactionId: data.transactionId,
				actorUserId: context.user.id,
				amount: data.amount,
				note: data.note,
			}),
		),
	);
