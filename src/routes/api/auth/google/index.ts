import { createFileRoute } from "@tanstack/react-router";
import { sanitizeRedirect } from "#/lib/authRedirect.ts";
import {
	getAuthConfig,
	resolveGoogleCallbackUrl,
} from "#/server/auth/config.ts";
import { generateSecureToken, sha256Base64Url } from "#/server/auth/crypto.ts";
import {
	buildGoogleAuthorizationUrl,
	encodeOAuthStateCookie,
	OAUTH_STATE_COOKIE_NAME,
	OAUTH_STATE_TTL_SECONDS,
	serializeCookie,
} from "#/server/auth/google.ts";

export const Route = createFileRoute("/api/auth/google/")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const config = getAuthConfig();
				const requestUrl = new URL(request.url);

				if (!config.googleEnabled || !config.googleClientId) {
					const fallback = new URL("/login", requestUrl.origin);
					fallback.searchParams.set("error", "google_disabled");
					return Response.redirect(fallback.toString(), 302);
				}

				const redirectParam = sanitizeRedirect(
					requestUrl.searchParams.get("redirect"),
				);
				const rawInvite = requestUrl.searchParams.get("invite")?.trim();
				const inviteParam = rawInvite || undefined;

				const state = generateSecureToken(32);
				const codeVerifier = generateSecureToken(32);
				const codeChallenge = await sha256Base64Url(codeVerifier);
				const redirectUri = resolveGoogleCallbackUrl(request.url);

				const cookieValue = encodeOAuthStateCookie({
					state,
					codeVerifier,
					redirect: redirectParam,
					invite: inviteParam,
				});

				const isHttps =
					requestUrl.protocol === "https:" ||
					request.headers.get("x-forwarded-proto") === "https";

				const authUrl = buildGoogleAuthorizationUrl({
					clientId: config.googleClientId,
					redirectUri,
					state,
					codeChallenge,
				});

				const headers = new Headers({
					location: authUrl,
					"cache-control": "no-store",
				});
				headers.append(
					"set-cookie",
					serializeCookie(OAUTH_STATE_COOKIE_NAME, cookieValue, {
						httpOnly: true,
						sameSite: "Lax",
						secure: isHttps,
						path: "/",
						maxAge: OAUTH_STATE_TTL_SECONDS,
					}),
				);

				return new Response(null, { status: 302, headers });
			},
		},
	},
});
