import {
	deleteCookie,
	getCookie,
	getRequestProtocol,
	setCookie,
} from "@tanstack/react-start/server";

export const SESSION_COOKIE_NAME = "pb_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

export function getSessionCookie(): string | undefined {
	return getCookie(SESSION_COOKIE_NAME);
}

export function setSessionCookie(rawToken: string, expiresAt: Date): void {
	const protocol = getRequestProtocol();
	const isHttps = protocol === "https";
	setCookie(SESSION_COOKIE_NAME, rawToken, {
		httpOnly: true,
		sameSite: "lax",
		secure: isHttps,
		path: "/",
		expires: expiresAt,
		maxAge: SESSION_TTL_SECONDS,
	});
}

export function clearSessionCookie(): void {
	const protocol = getRequestProtocol();
	const isHttps = protocol === "https";
	deleteCookie(SESSION_COOKIE_NAME, {
		httpOnly: true,
		sameSite: "lax",
		secure: isHttps,
		path: "/",
	});
}
