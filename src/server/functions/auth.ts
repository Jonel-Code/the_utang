import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { z } from "zod";
import {
	clearSessionCookie,
	getSessionCookie,
	setSessionCookie,
} from "../auth/cookies.ts";
import {
	optionalAuthMiddleware,
	requireAuthMiddleware,
} from "../middleware/auth.ts";
import { type AuthUser, authService } from "../services/auth.service.ts";
import { withServiceErrorStatus } from "./withServiceErrorStatus.ts";

const signupSchema = z.object({
	name: z.string().trim().min(1, "Name is required.").max(120),
	handle: z.string().trim().min(2, "Handle is required.").max(64),
	email: z.string().trim().email("Enter a valid email address.").max(255),
	password: z
		.string()
		.min(8, "Password must be at least 8 characters.")
		.max(128),
});

const loginSchema = z.object({
	identifier: z.string().trim().min(1, "Email or handle is required.").max(255),
	password: z.string().min(1, "Password is required.").max(128),
});

// Intentionally accepts raw/empty strings so `authService.checkHandleAvailability`
// can return structured `{ available, reason }` feedback during typing.
const handleCheckSchema = z.object({
	handle: z.string().max(64),
});

const updateProfileSchema = z.object({
	name: z.string().trim().min(1).max(120).optional(),
	handle: z.string().trim().min(2).max(64).optional(),
	avatarUrl: z.string().url().max(500).nullable().optional(),
});

const changePasswordSchema = z.object({
	currentPassword: z.string().min(1).max(128),
	newPassword: z.string().min(8).max(128),
});

export const getSessionFn = createServerFn({ method: "GET" })
	.middleware([optionalAuthMiddleware])
	.handler(({ context }): { user: AuthUser | null } => ({
		user: context.user,
	}));

export const signupFn = createServerFn({ method: "POST" })
	.validator((data: unknown) => signupSchema.parse(data))
	.handler(
		({ data }): Promise<{ user: AuthUser }> =>
			withServiceErrorStatus(async () => {
				const res = await authService.signup({
					...data,
					userAgent: getRequestHeader("user-agent") ?? null,
					ipAddress: getRequestIP({ xForwardedFor: true }) ?? null,
				});
				setSessionCookie(res.sessionToken, res.expiresAt);
				return { user: res.user };
			}),
	);

export const loginFn = createServerFn({ method: "POST" })
	.validator((data: unknown) => loginSchema.parse(data))
	.handler(
		({ data }): Promise<{ user: AuthUser }> =>
			withServiceErrorStatus(async () => {
				const res = await authService.login({
					...data,
					userAgent: getRequestHeader("user-agent") ?? null,
					ipAddress: getRequestIP({ xForwardedFor: true }) ?? null,
				});
				setSessionCookie(res.sessionToken, res.expiresAt);
				return { user: res.user };
			}),
	);

/** Idempotent sign-out: clears the session cookie even if the token is already invalid. */
export const logoutFn = createServerFn({ method: "POST" }).handler(
	(): Promise<{ ok: true }> =>
		withServiceErrorStatus(async () => {
			const rawToken = getSessionCookie();
			await authService.logoutByToken(rawToken);
			clearSessionCookie();
			return { ok: true };
		}),
);

export const checkHandleAvailabilityFn = createServerFn({ method: "GET" })
	.validator((data: unknown) => handleCheckSchema.parse(data))
	.handler(({ data }) =>
		withServiceErrorStatus(() =>
			authService.checkHandleAvailability(data.handle),
		),
	);

export const updateProfileFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => updateProfileSchema.parse(data))
	.handler(
		({ data, context }): Promise<{ user: AuthUser }> =>
			withServiceErrorStatus(async () => {
				const user = await authService.updateProfile(context.user.id, data);
				return { user };
			}),
	);

export const changePasswordFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator((data: unknown) => changePasswordSchema.parse(data))
	.handler(
		({ data, context }): Promise<{ ok: true }> =>
			withServiceErrorStatus(async () => {
				await authService.changePassword(
					context.user.id,
					context.sessionId,
					data,
				);
				return { ok: true };
			}),
	);
