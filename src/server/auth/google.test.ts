import { describe, expect, it, vi } from "vitest";
import {
	getAuthConfig,
	getPublicAuthConfig,
	resolveGoogleCallbackUrl,
} from "./config.ts";
import { constantTimeEqualStrings, sha256Base64Url } from "./crypto.ts";
import {
	buildGoogleAuthorizationUrl,
	decodeOAuthStateCookie,
	encodeOAuthStateCookie,
	exchangeGoogleCodeForTokens,
	fetchGoogleUserInfo,
	parseCookieHeader,
	serializeCookie,
} from "./google.ts";

describe("auth feature flag config", () => {
	it("defaults to password-only for local development", () => {
		const config = getAuthConfig({});
		expect(config.googleFlagEnabled).toBe(false);
		expect(config.googleEnabled).toBe(false);
		expect(config.passwordEnabled).toBe(true);
		expect(getPublicAuthConfig({})).toEqual({
			googleEnabled: false,
			passwordEnabled: true,
		});
	});

	it("enables Google-only SSO when configured for production", () => {
		const env = {
			AUTH_GOOGLE_ENABLED: "true",
			AUTH_PASSWORD_ENABLED: "false",
			GOOGLE_CLIENT_ID: "client-id.apps.googleusercontent.com",
			GOOGLE_CLIENT_SECRET: "secret-value",
		};
		expect(getPublicAuthConfig(env)).toEqual({
			googleEnabled: true,
			passwordEnabled: false,
		});
	});

	it("keeps googleEnabled false if flag is true but credentials are missing", () => {
		const env = {
			AUTH_GOOGLE_ENABLED: "true",
			AUTH_PASSWORD_ENABLED: "true",
			GOOGLE_CLIENT_ID: "only-id-no-secret",
		};
		const config = getAuthConfig(env);
		expect(config.googleFlagEnabled).toBe(true);
		expect(config.googleEnabled).toBe(false);
	});

	it("resolves callback URL from APP_URL when set, otherwise request origin", () => {
		expect(
			resolveGoogleCallbackUrl("http://localhost:3000/api/auth/google", {}),
		).toBe("http://localhost:3000/api/auth/google/callback");
		expect(
			resolveGoogleCallbackUrl("http://internal.worker/api/auth/google", {
				APP_URL: "https://peerborrow.app/some/path",
			}),
		).toBe("https://peerborrow.app/api/auth/google/callback");
	});
});

describe("google oauth helpers", () => {
	it("builds an authorization URL with PKCE S256 and state", async () => {
		const challenge = await sha256Base64Url("verifier-123");
		expect(challenge).toMatch(/^[A-Za-z0-9_-]+$/);

		const url = new URL(
			buildGoogleAuthorizationUrl({
				clientId: "cid",
				redirectUri: "https://example.com/api/auth/google/callback",
				state: "state-abc",
				codeChallenge: challenge,
			}),
		);
		expect(url.origin + url.pathname).toBe(
			"https://accounts.google.com/o/oauth2/v2/auth",
		);
		expect(url.searchParams.get("client_id")).toBe("cid");
		expect(url.searchParams.get("code_challenge_method")).toBe("S256");
		expect(url.searchParams.get("code_challenge")).toBe(challenge);
		expect(url.searchParams.get("state")).toBe("state-abc");
		expect(url.searchParams.get("scope")).toBe("openid email profile");
	});

	it("round-trips state cookie and strips unsafe redirects", () => {
		const encoded = encodeOAuthStateCookie({
			state: "s1",
			codeVerifier: "v1",
			redirect: "//evil.com",
			invite: "inv_123",
		});
		const decoded = decodeOAuthStateCookie(encoded);
		expect(decoded).toEqual({
			state: "s1",
			codeVerifier: "v1",
			redirect: undefined,
			invite: "inv_123",
		});
	});

	it("parses and serializes cookies", () => {
		const header = serializeCookie("pb_oauth_state", "val-1", {
			httpOnly: true,
			sameSite: "Lax",
			secure: true,
			path: "/",
			maxAge: 600,
		});
		expect(header).toContain("pb_oauth_state=val-1");
		expect(header).toContain("HttpOnly");
		expect(header).toContain("SameSite=Lax");
		expect(header).toContain("Secure");

		const parsed = parseCookieHeader("foo=bar; pb_oauth_state=val-1");
		expect(parsed).toEqual({ foo: "bar", pb_oauth_state: "val-1" });
	});

	it("compares strings in constant time", () => {
		expect(constantTimeEqualStrings("abc123", "abc123")).toBe(true);
		expect(constantTimeEqualStrings("abc123", "abc124")).toBe(false);
		expect(constantTimeEqualStrings("abc", "abcd")).toBe(false);
	});

	it("exchanges code for tokens and fetches normalized user profile", async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ access_token: "tok_123" }), {
					status: 200,
				}),
			)
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						sub: "google-sub-1",
						email: "Alex@Example.com",
						email_verified: true,
						name: "Alex Rivera",
						picture: "https://lh3.googleusercontent.com/avatar.png",
					}),
					{ status: 200 },
				),
			);

		const tokens = await exchangeGoogleCodeForTokens({
			code: "auth-code",
			codeVerifier: "verifier",
			clientId: "cid",
			clientSecret: "csec",
			redirectUri: "https://example.com/api/auth/google/callback",
			fetchImpl: fetchMock,
		});
		expect(tokens.access_token).toBe("tok_123");

		const profile = await fetchGoogleUserInfo({
			accessToken: tokens.access_token,
			fetchImpl: fetchMock,
		});
		expect(profile).toEqual({
			sub: "google-sub-1",
			email: "alex@example.com",
			emailVerified: true,
			name: "Alex Rivera",
			avatarUrl: "https://lh3.googleusercontent.com/avatar.png",
		});
	});
});
