import { createMiddleware } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { clearSessionCookie, getSessionCookie } from "../auth/cookies.ts";
import { ServiceError } from "../errors.ts";
import { type AuthUser, authService } from "../services/auth.service.ts";

export interface OptionalAuthContext {
	user: AuthUser | null;
	sessionId: string | null;
}

export interface RequiredAuthContext {
	user: AuthUser;
	sessionId: string;
}

/**
 * Attaches the current authenticated user (or null) to server function context.
 * Automatically clears stale/invalid session cookies.
 */
export const optionalAuthMiddleware = createMiddleware({
	type: "function",
}).server(async ({ next }) => {
	let user: AuthUser | null = null;
	let sessionId: string | null = null;

	const rawToken = getSessionCookie();
	if (rawToken) {
		const session = await authService.getSessionByToken(rawToken);
		if (session) {
			user = session.user;
			sessionId = session.sessionId;
		} else {
			clearSessionCookie();
		}
	}

	return next({
		context: {
			user,
			sessionId,
		},
	});
});

/**
 * Rejects unauthenticated calls with HTTP 401 and attaches `context.user`.
 */
export const requireAuthMiddleware = createMiddleware({
	type: "function",
}).server(async ({ next }) => {
	const rawToken = getSessionCookie();
	if (!rawToken) {
		setResponseStatus(401);
		throw new ServiceError("UNAUTHORIZED", "Please sign in to continue.");
	}

	const session = await authService.getSessionByToken(rawToken);
	if (!session) {
		clearSessionCookie();
		setResponseStatus(401);
		throw new ServiceError(
			"UNAUTHORIZED",
			"Your session has expired. Please sign in again.",
		);
	}

	return next({
		context: {
			user: session.user,
			sessionId: session.sessionId,
		},
	});
});
