import {
	deleteCookie,
	getCookie,
	getRequestProtocol,
	setCookie,
} from "@tanstack/react-start/server";

export const SESSION_COOKIE_NAME = "pb_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

function getBaseCookieOptions() {
	return {
		httpOnly: true,
		sameSite: "lax" as const,
		secure: getRequestProtocol() === "https",
		path: "/",
	};
}

export function getSessionCookie(): string | undefined {
	return getCookie(SESSION_COOKIE_NAME);
}

export function setSessionCookie(rawToken: string, expiresAt: Date): void {
	setCookie(SESSION_COOKIE_NAME, rawToken, {
		...getBaseCookieOptions(),
		expires: expiresAt,
		maxAge: SESSION_TTL_SECONDS,
	});
}

export function clearSessionCookie(): void {
	deleteCookie(SESSION_COOKIE_NAME, getBaseCookieOptions());
}
