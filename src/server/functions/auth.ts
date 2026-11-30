import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import {
	getAuthConfig,
	getPublicAuthConfig,
	type PublicAuthConfig,
} from "../auth/config.ts";
import {
	clearSessionCookie,
	getSessionCookie,
	setSessionCookie,
} from "../auth/cookies.ts";
import { ServiceError } from "../errors.ts";
import {
	optionalAuthMiddleware,
	requireAuthMiddleware,
} from "../middleware/auth.ts";
import { type AuthUser, authService } from "../services/auth.service.ts";
import {
	changePasswordRequestSchema,
	handleCheckRequestSchema,
	loginRequestSchema,
	signupRequestSchema,
	updateProfileRequestSchema,
} from "../validation/auth.schemas.ts";
import { createRequestValidator } from "../validation/validator.ts";
import { withServiceErrorStatus } from "./withServiceErrorStatus.ts";

export type { PublicAuthConfig };

export const getAuthConfigFn = createServerFn({ method: "GET" }).handler(
	(): PublicAuthConfig => getPublicAuthConfig(),
);

export const getSessionFn = createServerFn({ method: "GET" })
	.middleware([optionalAuthMiddleware])
	.handler(({ context }): { user: AuthUser | null } => ({
		user: context.user,
	}));

export const signupFn = createServerFn({ method: "POST" })
	.validator(createRequestValidator(signupRequestSchema))
	.handler(
		({ data }): Promise<{ user: AuthUser }> =>
			withServiceErrorStatus(async () => {
				if (!getAuthConfig().passwordEnabled) {
					throw new ServiceError(
						"FORBIDDEN",
						"Username and password sign-up is disabled. Please continue with Google.",
					);
				}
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
	.validator(createRequestValidator(loginRequestSchema))
	.handler(
		({ data }): Promise<{ user: AuthUser }> =>
			withServiceErrorStatus(async () => {
				if (!getAuthConfig().passwordEnabled) {
					throw new ServiceError(
						"FORBIDDEN",
						"Username and password sign-in is disabled. Please continue with Google.",
					);
				}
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
	.validator(createRequestValidator(handleCheckRequestSchema))
	.handler(({ data }) =>
		withServiceErrorStatus(() =>
			authService.checkHandleAvailability(data.handle),
		),
	);

export const updateProfileFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(updateProfileRequestSchema))
	.handler(
		({ data, context }): Promise<{ user: AuthUser }> =>
			withServiceErrorStatus(async () => {
				const user = await authService.updateProfile(context.user.id, data);
				return { user };
			}),
	);

export const changePasswordFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(changePasswordRequestSchema))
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
