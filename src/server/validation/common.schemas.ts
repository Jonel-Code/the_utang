import { z } from "zod";
import { roundCents } from "#/domain/ledger.types.ts";
import {
	contractStatusEnum,
	transactionStatusEnum,
	transactionTypeEnum,
} from "#/orm/schema.ts";

const HANDLE_REGEX = /^[a-z0-9][a-z0-9_.-]{1,31}$/;
const RESERVED_HANDLES = new Set([
	"admin",
	"api",
	"app",
	"auth",
	"help",
	"invite",
	"login",
	"logout",
	"me",
	"peers",
	"root",
	"settings",
	"signup",
	"support",
	"system",
]);

export function normalizeHandle(raw: string): string {
	return raw.trim().replace(/^@+/, "").toLowerCase();
}

export function validateHandle(raw: string): {
	normalized: string;
	error: string | null;
} {
	const normalized = normalizeHandle(raw);
	if (!normalized) {
		return { normalized, error: "Handle is required." };
	}
	if (!HANDLE_REGEX.test(normalized)) {
		return {
			normalized,
			error:
				"Handle must be 2-32 chars using letters, numbers, dots, hyphens, or underscores.",
		};
	}
	if (RESERVED_HANDLES.has(normalized)) {
		return { normalized, error: `Handle "@${normalized}" is reserved.` };
	}
	return { normalized, error: null };
}

export const uuidSchema = z.uuid("Invalid identifier.");

export const contractStatusSchema = z.enum(contractStatusEnum.enumValues);
export const transactionTypeSchema = z.enum(transactionTypeEnum.enumValues);
export const transactionStatusSchema = z.enum(transactionStatusEnum.enumValues);

export const handleSchema = z
	.string()
	.max(64, "Handle is too long.")
	.transform((raw, ctx) => {
		const { normalized, error } = validateHandle(raw);
		if (error) {
			ctx.addIssue({ code: "custom", message: error });
			return z.NEVER;
		}
		return normalized;
	});

export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.max(255, "Email is too long.")
	.pipe(z.email("Please enter a valid email."));

export const displayNameSchema = z
	.string()
	.trim()
	.min(1, "Please enter your name.")
	.max(120, "Display name must be 120 characters or fewer.");

export const optionalAvatarUrlSchema = z
	.union([
		z.literal(""),
		z
			.string()
			.trim()
			.max(500, "Avatar URL is too long.")
			.pipe(z.url("Enter a valid avatar URL.")),
	])
	.nullable()
	.optional()
	.transform((val) => {
		if (val === undefined) return undefined;
		return val && val.length > 0 ? val : null;
	});

export const currencySchema = z
	.string()
	.trim()
	.min(1, "Currency is required.")
	.max(10, "Currency code is too long.");

export function positiveAmountSchema(
	message = "Amount must be greater than zero.",
	maxAmount?: number,
) {
	let schema = z.number().finite(message).positive(message);
	if (maxAmount !== undefined) {
		schema = schema.max(maxAmount, `Amount cannot exceed ${maxAmount}.`);
	}
	return schema;
}

/**
 * Validates a positive currency amount (up to $1,000,000) and rounds it to cents.
 * Rejects sub-cent values that would round down to zero.
 */
export function moneyAmountSchema(
	message = "Amount must be greater than zero.",
) {
	return z
		.number()
		.finite(message)
		.positive(message)
		.max(1_000_000, "Amount cannot exceed 1,000,000.")
		.transform((val, ctx) => {
			const rounded = roundCents(val);
			if (!Number.isFinite(rounded) || rounded <= 0) {
				ctx.addIssue({ code: "custom", message });
				return z.NEVER;
			}
			return rounded;
		});
}

export function optionalTruncatedMetadataSchema(maxLength: number) {
	return z
		.string()
		.nullable()
		.optional()
		.transform((val) => (val ? val.slice(0, maxLength) : null));
}

export const distinctUuidPairArgsSchema = z
	.tuple([uuidSchema, uuidSchema])
	.refine(([userA, userB]) => userA !== userB, {
		message: "You cannot connect with yourself.",
	});
