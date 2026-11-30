import { z } from "zod";
import {
	displayNameSchema,
	emailSchema,
	handleSchema,
	optionalAvatarUrlSchema,
	optionalTruncatedMetadataSchema,
	uuidSchema,
} from "./common.schemas.ts";

export const signupRequestSchema = z.object({
	name: displayNameSchema,
	handle: handleSchema,
	email: emailSchema,
	password: z
		.string()
		.min(8, "Password must be at least 8 characters long.")
		.max(128, "Password is too long."),
});

export const signupServiceSchema = signupRequestSchema.extend({
	userAgent: optionalTruncatedMetadataSchema(512),
	ipAddress: optionalTruncatedMetadataSchema(64),
});

export const loginRequestSchema = z.object({
	identifier: z
		.string()
		.trim()
		.min(1, "Email/handle and password are required.")
		.max(255, "Email or handle is too long."),
	password: z
		.string()
		.min(1, "Email/handle and password are required.")
		.max(128, "Password is too long."),
});

export const loginServiceSchema = loginRequestSchema.extend({
	userAgent: optionalTruncatedMetadataSchema(512),
	ipAddress: optionalTruncatedMetadataSchema(64),
});

// Intentionally accepts raw/empty strings so `authService.checkHandleAvailability`
// can return structured `{ available, reason }` feedback during typing.
export const rawHandleInputSchema = z.string().max(64, "Handle is too long.");

export const handleCheckRequestSchema = z.object({
	handle: rawHandleInputSchema,
});

export const sessionTokenSchema = z
	.string()
	.optional()
	.transform((token) => (token && token.length >= 16 ? token : null));

export const logoutTokenSchema = z
	.string()
	.optional()
	.transform((token) => (token && token.length > 0 ? token : null));

export const updateProfileRequestSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, "Display name cannot be empty.")
		.max(120, "Display name must be 120 characters or fewer.")
		.optional(),
	handle: handleSchema.optional(),
	avatarUrl: optionalAvatarUrlSchema,
});

export const updateProfileArgsSchema = z.tuple([
	uuidSchema,
	updateProfileRequestSchema,
]);

export const changePasswordRequestSchema = z.object({
	currentPassword: z
		.string()
		.min(1, "Current password is required.")
		.max(128, "Password is too long."),
	newPassword: z
		.string()
		.min(8, "New password must be 8-128 characters.")
		.max(128, "New password must be 8-128 characters."),
});

export const changePasswordArgsSchema = z.tuple([
	uuidSchema,
	uuidSchema,
	changePasswordRequestSchema,
]);

export type SignupInput = z.input<typeof signupServiceSchema>;
export type ValidatedSignupInput = z.output<typeof signupServiceSchema>;

export type LoginInput = z.input<typeof loginServiceSchema>;
export type ValidatedLoginInput = z.output<typeof loginServiceSchema>;

export type UpdateProfileInput = z.input<typeof updateProfileRequestSchema>;
export type ValidatedUpdateProfileInput = z.output<
	typeof updateProfileRequestSchema
>;

export type ChangePasswordInput = z.input<typeof changePasswordRequestSchema>;
export type ValidatedChangePasswordInput = z.output<
	typeof changePasswordRequestSchema
>;
