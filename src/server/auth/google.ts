import { sanitizeRedirect } from "#/lib/authRedirect.ts";

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_USERINFO_URL =
	"https://openidconnect.googleapis.com/v1/userinfo";

export const OAUTH_STATE_COOKIE_NAME = "pb_oauth_state";
export const OAUTH_STATE_TTL_SECONDS = 10 * 60; // 10 minutes

export interface OAuthStatePayload {
	state: string;
	codeVerifier: string;
	redirect?: string;
	invite?: string;
}

export interface GoogleTokenResponse {
	access_token: string;
	token_type?: string;
	expires_in?: number;
	id_token?: string;
	scope?: string;
}

export interface GoogleUserProfile {
	sub: string;
	email: string;
	emailVerified: boolean;
	name: string;
	avatarUrl: string | null;
}

function encodeBase64UrlUtf8(value: string): string {
	const bytes = new TextEncoder().encode(value);
	let binary = "";
	for (let i = 0; i < bytes.length; i += 1) {
		binary += String.fromCharCode(bytes[i]);
	}
	return btoa(binary)
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
}

function decodeBase64UrlUtf8(value: string): string {
	const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
	const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
	const binary = atob(padded);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i += 1) {
		bytes[i] = binary.charCodeAt(i);
	}
	return new TextDecoder().decode(bytes);
}

export function encodeOAuthStateCookie(payload: OAuthStatePayload): string {
	return encodeBase64UrlUtf8(JSON.stringify(payload));
}

export function decodeOAuthStateCookie(raw: string): OAuthStatePayload | null {
	try {
		const parsed = JSON.parse(
			decodeBase64UrlUtf8(raw),
		) as Partial<OAuthStatePayload>;
		if (
			typeof parsed.state !== "string" ||
			!parsed.state ||
			typeof parsed.codeVerifier !== "string" ||
			!parsed.codeVerifier
		) {
			return null;
		}
		return {
			state: parsed.state,
			codeVerifier: parsed.codeVerifier,
			redirect: sanitizeRedirect(parsed.redirect),
			invite:
				typeof parsed.invite === "string" && parsed.invite.trim()
					? parsed.invite.trim()
					: undefined,
		};
	} catch {
		return null;
	}
}

export function parseCookieHeader(
	headerValue: string | null,
): Record<string, string> {
	if (!headerValue) return {};
	const out: Record<string, string> = {};
	for (const part of headerValue.split(";")) {
		const idx = part.indexOf("=");
		if (idx <= 0) continue;
		const key = part.slice(0, idx).trim();
		const val = part.slice(idx + 1).trim();
		if (key) {
			out[key] = decodeURIComponent(val);
		}
	}
	return out;
}

export function serializeCookie(
	name: string,
	value: string,
	options: {
		httpOnly?: boolean;
		sameSite?: "Lax" | "Strict" | "None";
		secure?: boolean;
		path?: string;
		maxAge?: number;
		expires?: Date;
	},
): string {
	const parts = [`${name}=${encodeURIComponent(value)}`];
	parts.push(`Path=${options.path ?? "/"}`);
	if (options.maxAge !== undefined) {
		parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
	}
	if (options.expires) {
		parts.push(`Expires=${options.expires.toUTCString()}`);
	}
	if (options.httpOnly) {
		parts.push("HttpOnly");
	}
	if (options.sameSite) {
		parts.push(`SameSite=${options.sameSite}`);
	}
	if (options.secure) {
		parts.push("Secure");
	}
	return parts.join("; ");
}

export function buildGoogleAuthorizationUrl(params: {
	clientId: string;
	redirectUri: string;
	state: string;
	codeChallenge: string;
}): string {
	const url = new URL(GOOGLE_AUTH_URL);
	url.searchParams.set("client_id", params.clientId);
	url.searchParams.set("redirect_uri", params.redirectUri);
	url.searchParams.set("response_type", "code");
	url.searchParams.set("scope", "openid email profile");
	url.searchParams.set("state", params.state);
	url.searchParams.set("code_challenge", params.codeChallenge);
	url.searchParams.set("code_challenge_method", "S256");
	url.searchParams.set("prompt", "select_account");
	return url.toString();
}

export async function exchangeGoogleCodeForTokens(params: {
	code: string;
	codeVerifier: string;
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	fetchImpl?: typeof fetch;
}): Promise<GoogleTokenResponse> {
	const fetchFn = params.fetchImpl ?? fetch;
	const body = new URLSearchParams({
		code: params.code,
		client_id: params.clientId,
		client_secret: params.clientSecret,
		redirect_uri: params.redirectUri,
		grant_type: "authorization_code",
		code_verifier: params.codeVerifier,
	});

	const response = await fetchFn(GOOGLE_TOKEN_URL, {
		method: "POST",
		headers: {
			"content-type": "application/x-www-form-urlencoded",
			accept: "application/json",
		},
		body: body.toString(),
	});

	if (!response.ok) {
		throw new Error(`Google token exchange failed (${response.status}).`);
	}

	const data = (await response.json()) as Partial<GoogleTokenResponse>;
	if (typeof data.access_token !== "string" || !data.access_token) {
		throw new Error("Google token response did not include an access_token.");
	}

	return data as GoogleTokenResponse;
}

export async function fetchGoogleUserInfo(params: {
	accessToken: string;
	fetchImpl?: typeof fetch;
}): Promise<GoogleUserProfile> {
	const fetchFn = params.fetchImpl ?? fetch;
	const response = await fetchFn(GOOGLE_USERINFO_URL, {
		headers: {
			authorization: `Bearer ${params.accessToken}`,
			accept: "application/json",
		},
	});

	if (!response.ok) {
		throw new Error(`Google userinfo request failed (${response.status}).`);
	}

	const raw = (await response.json()) as {
		sub?: unknown;
		email?: unknown;
		email_verified?: unknown;
		name?: unknown;
		picture?: unknown;
	};

	const sub = typeof raw.sub === "string" ? raw.sub.trim() : "";
	const email =
		typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
	const emailVerified = raw.email_verified === true;
	const fallbackName = email.includes("@")
		? email.split("@")[0]
		: "Google User";
	const name =
		typeof raw.name === "string" && raw.name.trim()
			? raw.name.trim()
			: fallbackName;
	const avatarUrl =
		typeof raw.picture === "string" && raw.picture.trim()
			? raw.picture.trim()
			: null;

	if (!sub || !email) {
		throw new Error("Google userinfo response is missing sub or email.");
	}

	return {
		sub,
		email,
		emailVerified,
		name,
		avatarUrl,
	};
}
