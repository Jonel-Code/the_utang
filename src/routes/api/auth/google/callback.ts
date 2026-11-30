import { createFileRoute } from "@tanstack/react-router";
import { resolvePostAuthDestination } from "#/lib/authRedirect.ts";
import {
	getAuthConfig,
	resolveGoogleCallbackUrl,
} from "#/server/auth/config.ts";
import {
	SESSION_COOKIE_NAME,
	SESSION_TTL_SECONDS,
} from "#/server/auth/cookies.ts";
import { constantTimeEqualStrings } from "#/server/auth/crypto.ts";
import {
	decodeOAuthStateCookie,
	exchangeGoogleCodeForTokens,
	fetchGoogleUserInfo,
	OAUTH_STATE_COOKIE_NAME,
	parseCookieHeader,
	serializeCookie,
} from "#/server/auth/google.ts";
import { authService } from "#/server/services/auth.service.ts";

function buildErrorRedirect(
	origin: string,
	errorCode: string,
	isHttps: boolean,
): Response {
	const target = new URL("/login", origin);
	target.searchParams.set("error", errorCode);

	const headers = new Headers({
		location: target.toString(),
		"cache-control": "no-store",
	});
	headers.append(
		"set-cookie",
		serializeCookie(OAUTH_STATE_COOKIE_NAME, "", {
			httpOnly: true,
			sameSite: "Lax",
			secure: isHttps,
			path: "/",
			maxAge: 0,
		}),
	);

	return new Response(null, { status: 302, headers });
}

export const Route = createFileRoute("/api/auth/google/callback")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const requestUrl = new URL(request.url);
				const isHttps =
					requestUrl.protocol === "https:" ||
					request.headers.get("x-forwarded-proto") === "https";

				const config = getAuthConfig();
				if (
					!config.googleEnabled ||
					!config.googleClientId ||
					!config.googleClientSecret
				) {
					return buildErrorRedirect(
						requestUrl.origin,
						"google_disabled",
						isHttps,
					);
				}

				const providerError = requestUrl.searchParams.get("error");
				if (providerError) {
					const code =
						providerError === "access_denied"
							? "google_cancelled"
							: "google_failed";
					return buildErrorRedirect(requestUrl.origin, code, isHttps);
				}

				const code = requestUrl.searchParams.get("code")?.trim() ?? "";
				const state = requestUrl.searchParams.get("state")?.trim() ?? "";
				const cookies = parseCookieHeader(request.headers.get("cookie"));
				const rawStateCookie = cookies[OAUTH_STATE_COOKIE_NAME];
				const stored = rawStateCookie
					? decodeOAuthStateCookie(rawStateCookie)
					: null;

				if (
					!code ||
					!state ||
					!stored ||
					!constantTimeEqualStrings(state, stored.state)
				) {
					return buildErrorRedirect(
						requestUrl.origin,
						"google_invalid_state",
						isHttps,
					);
				}

				try {
					const redirectUri = resolveGoogleCallbackUrl(request.url);
					const tokens = await exchangeGoogleCodeForTokens({
						code,
						codeVerifier: stored.codeVerifier,
						clientId: config.googleClientId,
						clientSecret: config.googleClientSecret,
						redirectUri,
					});

					const profile = await fetchGoogleUserInfo({
						accessToken: tokens.access_token,
					});

					const ipHeader =
						request.headers.get("cf-connecting-ip") ??
						request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
						null;

					const session = await authService.loginOrSignupWithGoogle({
						googleSub: profile.sub,
						email: profile.email,
						emailVerified: profile.emailVerified,
						name: profile.name,
						avatarUrl: profile.avatarUrl,
						userAgent: request.headers.get("user-agent"),
						ipAddress: ipHeader,
					});

					const destination = resolvePostAuthDestination({
						redirect: stored.redirect,
						invite: stored.invite,
					});
					const target = new URL(destination, requestUrl.origin);

					const headers = new Headers({
						location: target.toString(),
						"cache-control": "no-store",
					});
					headers.append(
						"set-cookie",
						serializeCookie(OAUTH_STATE_COOKIE_NAME, "", {
							httpOnly: true,
							sameSite: "Lax",
							secure: isHttps,
							path: "/",
							maxAge: 0,
						}),
					);
					headers.append(
						"set-cookie",
						serializeCookie(SESSION_COOKIE_NAME, session.sessionToken, {
							httpOnly: true,
							sameSite: "Lax",
							secure: isHttps,
							path: "/",
							maxAge: SESSION_TTL_SECONDS,
							expires: session.expiresAt,
						}),
					);

					return new Response(null, { status: 302, headers });
				} catch {
					return buildErrorRedirect(
						requestUrl.origin,
						"google_failed",
						isHttps,
					);
				}
			},
		},
	},
});
