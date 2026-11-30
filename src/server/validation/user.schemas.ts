import { z } from "zod";
import {
	emailSchema,
	handleSchema,
	normalizeHandle,
	optionalAvatarUrlSchema,
	uuidSchema,
} from "./common.schemas.ts";

export const findUserByEmailSchema = emailSchema;

export const findUserByHandleSchema = z
	.string()
	.trim()
	.min(1, "Handle is required.")
	.max(64, "Handle is too long.")
	.transform(normalizeHandle);

export const createUserServiceSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, "Name, handle, and email are required.")
		.max(120, "Display name must be 120 characters or fewer."),
	handle: handleSchema,
	email: emailSchema,
	avatarUrl: optionalAvatarUrlSchema.transform((val) => val ?? null),
});

export const updateUserInputSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, "Display name cannot be empty.")
		.max(120, "Display name must be 120 characters or fewer.")
		.optional(),
	handle: handleSchema.optional(),
	email: emailSchema.optional(),
	avatarUrl: optionalAvatarUrlSchema,
});

export const updateUserArgsSchema = z.tuple([
	uuidSchema,
	updateUserInputSchema,
]);

export type CreateUserInput = z.input<typeof createUserServiceSchema>;
export type UpdateUserInput = z.input<typeof updateUserInputSchema>;
