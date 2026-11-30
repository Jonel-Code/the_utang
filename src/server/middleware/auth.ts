import { createMiddleware } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { clearSessionCookie, getSessionCookie } from "../auth/cookies.ts";
import { ServiceError } from "../errors.ts";
import {
	type AuthUser,
	authService,
	type SessionContext,
} from "../services/auth.service.ts";

export interface OptionalAuthContext {
	user: AuthUser | null;
	sessionId: string | null;
}

export interface RequiredAuthContext {
	user: AuthUser;
	sessionId: string;
}

/**
 * Shared cookie -> session resolution used by both optional and required auth middleware.
 * Automatically clears stale or revoked session cookies.
 */
async function resolveSessionFromCookie(): Promise<{
	hadCookie: boolean;
	session: SessionContext | null;
}> {
	const rawToken = getSessionCookie();
	if (!rawToken) {
		return { hadCookie: false, session: null };
	}

	const session = await authService.getSessionByToken(rawToken);
	if (!session) {
		clearSessionCookie();
		return { hadCookie: true, session: null };
	}

	return { hadCookie: true, session };
}

/**
 * Attaches the current authenticated user (or null) to server function context.
 * Automatically clears stale/invalid session cookies.
 */
export const optionalAuthMiddleware = createMiddleware({
	type: "function",
}).server(async ({ next }) => {
	const { session } = await resolveSessionFromCookie();
	const context: OptionalAuthContext = {
		user: session?.user ?? null,
		sessionId: session?.sessionId ?? null,
	};
	return next({ context });
});

/**
 * Rejects unauthenticated calls with HTTP 401 and attaches `context.user`.
 */
export const requireAuthMiddleware = createMiddleware({
	type: "function",
}).server(async ({ next }) => {
	const { hadCookie, session } = await resolveSessionFromCookie();
	if (!session) {
		setResponseStatus(401);
		throw new ServiceError(
			"UNAUTHORIZED",
			hadCookie
				? "Your session has expired. Please sign in again."
				: "Please sign in to continue.",
		);
	}

	const context: RequiredAuthContext = {
		user: session.user,
		sessionId: session.sessionId,
	};
	return next({ context });
});
