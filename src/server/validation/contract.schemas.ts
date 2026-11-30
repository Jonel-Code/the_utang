import { z } from "zod";
import {
	contractStatusSchema,
	currencySchema,
	positiveAmountSchema,
	uuidSchema,
} from "./common.schemas.ts";

export const listContractsRequestSchema = z
	.object({
		status: contractStatusSchema.optional(),
	})
	.optional()
	.default({});

export const contractIdRequestSchema = z.object({
	id: uuidSchema,
});

export const listContractsFilterSchema = z
	.object({
		userId: uuidSchema.optional(),
		status: contractStatusSchema.optional(),
	})
	.optional()
	.default({});

export const getContractWithTransactionsArgsSchema = z.tuple([
	uuidSchema,
	uuidSchema.optional(),
]);

export const createContractServiceSchema = z
	.object({
		lenderId: uuidSchema,
		borrowerId: uuidSchema,
		title: z
			.string()
			.trim()
			.min(1, "Contract title is required.")
			.max(255, "Contract title must be 255 characters or fewer."),
		terms: z.string().trim().nullable().optional(),
		principalAmount: positiveAmountSchema(
			"Principal amount must be greater than zero.",
		),
		currency: currencySchema.optional().default("USD"),
		status: contractStatusSchema.optional().default("active"),
		dueDate: z.date().nullable().optional(),
	})
	.refine((data) => data.lenderId !== data.borrowerId, {
		message: "Lender and borrower cannot be the same user.",
		path: ["borrowerId"],
	});

export const updateContractInputSchema = z.object({
	title: z
		.string()
		.trim()
		.min(1, "Contract title cannot be empty.")
		.max(255, "Contract title must be 255 characters or fewer.")
		.optional(),
	terms: z.string().trim().nullable().optional(),
	principalAmount: positiveAmountSchema(
		"Principal amount must be greater than zero.",
	).optional(),
	currency: currencySchema.optional(),
	status: contractStatusSchema.optional(),
	dueDate: z.date().nullable().optional(),
});

export const updateContractArgsSchema = z.tuple([
	uuidSchema,
	updateContractInputSchema,
]);

export const updateContractStatusArgsSchema = z.tuple([
	uuidSchema,
	contractStatusSchema,
]);

export type ListContractsFilter = NonNullable<
	z.input<typeof listContractsFilterSchema>
>;
export type CreateContractInput = z.input<typeof createContractServiceSchema>;
export type UpdateContractInput = z.input<typeof updateContractInputSchema>;
