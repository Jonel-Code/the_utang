import { z } from "zod";
import {
	moneyAmountSchema,
	transactionTypeSchema,
	uuidSchema,
} from "./common.schemas.ts";

export const createLedgerRequestPayloadSchema = z.object({
	toUserId: uuidSchema,
	type: transactionTypeSchema,
	amount: moneyAmountSchema("Amount must be greater than zero."),
	note: z
		.string()
		.trim()
		.min(1, "Add a short note so you both remember what this was for.")
		.max(255, "Note must be 255 characters or fewer."),
	contractId: uuidSchema
		.nullable()
		.optional()
		.transform((val) => val ?? null),
});

export const createLedgerRequestServiceSchema = createLedgerRequestPayloadSchema
	.extend({
		fromUserId: uuidSchema,
	})
	.refine((data) => data.fromUserId !== data.toUserId, {
		message: "You cannot create a ledger entry with yourself.",
		path: ["toUserId"],
	});

export const ledgerRequestActionSchema = z.object({
	transactionId: uuidSchema,
});

export const ledgerActionArgsSchema = z.tuple([uuidSchema, uuidSchema]);

export const recordPartialPaymentPayloadSchema = z.object({
	transactionId: uuidSchema,
	amount: moneyAmountSchema("Payment amount must be greater than zero."),
	note: z
		.string()
		.trim()
		.max(255, "Note must be 255 characters or fewer.")
		.optional()
		.transform((val) => (val && val.length > 0 ? val : "Partial payment")),
});

export const recordPartialPaymentServiceSchema =
	recordPartialPaymentPayloadSchema.extend({
		actorUserId: uuidSchema,
	});

export type CreateLedgerRequestInput = z.input<
	typeof createLedgerRequestServiceSchema
>;
export type ValidatedCreateLedgerRequestInput = z.output<
	typeof createLedgerRequestServiceSchema
>;

export type RecordPartialPaymentInput = z.input<
	typeof recordPartialPaymentServiceSchema
>;
export type ValidatedRecordPartialPaymentInput = z.output<
	typeof recordPartialPaymentServiceSchema
>;
