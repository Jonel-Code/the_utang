import { z } from "zod";
import {
	currencySchema,
	positiveAmountSchema,
	transactionStatusSchema,
	transactionTypeSchema,
	uuidSchema,
} from "./common.schemas.ts";

export const listTransactionsRequestSchema = z
	.object({
		contractId: uuidSchema.optional(),
		status: transactionStatusSchema.optional(),
	})
	.optional()
	.default({});

export const transactionIdRequestSchema = z.object({
	id: uuidSchema,
});

export const listTransactionsFilterSchema = z
	.object({
		userId: uuidSchema.optional(),
		contractId: uuidSchema.optional(),
		status: transactionStatusSchema.optional(),
	})
	.optional()
	.default({});

export const getTransactionByIdArgsSchema = z.tuple([
	uuidSchema,
	uuidSchema.optional(),
]);

export const createTransactionServiceSchema = z
	.object({
		contractId: uuidSchema
			.nullable()
			.optional()
			.transform((val) => val ?? null),
		fromUserId: uuidSchema,
		toUserId: uuidSchema,
		type: transactionTypeSchema,
		amount: positiveAmountSchema(
			"Transaction amount must be greater than zero.",
		),
		currency: currencySchema.optional().default("USD"),
		note: z
			.string()
			.trim()
			.max(255, "Note must be 255 characters or fewer.")
			.optional()
			.default(""),
		status: transactionStatusSchema.optional().default("pending"),
		occurredAt: z.date().optional(),
	})
	.refine((data) => data.fromUserId !== data.toUserId, {
		message: "Sender and recipient cannot be the same user.",
		path: ["toUserId"],
	});

export const updateTransactionInputSchema = z.object({
	amount: positiveAmountSchema(
		"Transaction amount must be greater than zero.",
	).optional(),
	currency: currencySchema.optional(),
	note: z
		.string()
		.trim()
		.max(255, "Note must be 255 characters or fewer.")
		.optional(),
	status: transactionStatusSchema.optional(),
	occurredAt: z.date().optional(),
});

export const updateTransactionArgsSchema = z.tuple([
	uuidSchema,
	updateTransactionInputSchema,
]);

export const updateTransactionStatusArgsSchema = z.tuple([
	uuidSchema,
	transactionStatusSchema,
]);

export type ListTransactionsFilter = NonNullable<
	z.input<typeof listTransactionsFilterSchema>
>;
export type CreateTransactionInput = z.input<
	typeof createTransactionServiceSchema
>;
export type UpdateTransactionInput = z.input<
	typeof updateTransactionInputSchema
>;
