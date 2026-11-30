export interface PublicAuthConfig {
	/** True when AUTH_GOOGLE_ENABLED is on AND Google OAuth credentials are configured. */
	googleEnabled: boolean;
	/** True unless AUTH_PASSWORD_ENABLED is explicitly disabled ("false" / "0" / "no"). */
	passwordEnabled: boolean;
}

export interface AuthConfig extends PublicAuthConfig {
	googleFlagEnabled: boolean;
	googleClientId: string | null;
	googleClientSecret: string | null;
	appUrl: string | null;
}

function parseBoolFlag(
	raw: string | undefined,
	defaultValue: boolean,
): boolean {
	if (raw === undefined) return defaultValue;
	const normalized = raw.trim().toLowerCase();
	if (normalized === "") return defaultValue;
	if (["1", "true", "yes", "on"].includes(normalized)) return true;
	if (["0", "false", "no", "off"].includes(normalized)) return false;
	return defaultValue;
}

function readTrimmed(raw: string | undefined): string | null {
	const trimmed = raw?.trim();
	return trimmed ? trimmed : null;
}

/**
 * Resolves runtime authentication feature flags and OAuth credentials.
 *
 * Defaults:
 * - Local dev: `AUTH_PASSWORD_ENABLED=true`, `AUTH_GOOGLE_ENABLED=false`
 * - Production SSO: set `AUTH_GOOGLE_ENABLED=true`, `AUTH_PASSWORD_ENABLED=false`,
 *   `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`.
 */
export function getAuthConfig(
	env: Record<string, string | undefined> = process.env,
): AuthConfig {
	const googleFlagEnabled = parseBoolFlag(env.AUTH_GOOGLE_ENABLED, false);
	const passwordEnabled = parseBoolFlag(env.AUTH_PASSWORD_ENABLED, true);
	const googleClientId = readTrimmed(env.GOOGLE_CLIENT_ID);
	const googleClientSecret = readTrimmed(env.GOOGLE_CLIENT_SECRET);
	const appUrl = readTrimmed(env.APP_URL);
	const googleConfigured = Boolean(googleClientId && googleClientSecret);

	return {
		googleFlagEnabled,
		googleEnabled: googleFlagEnabled && googleConfigured,
		passwordEnabled,
		googleClientId,
		googleClientSecret,
		appUrl,
	};
}

export function getPublicAuthConfig(
	env: Record<string, string | undefined> = process.env,
): PublicAuthConfig {
	const { googleEnabled, passwordEnabled } = getAuthConfig(env);
	return { googleEnabled, passwordEnabled };
}

/**
 * Builds the canonical Google OAuth callback URL.
 * Prefers `APP_URL` when configured, falling back to the incoming request origin.
 */
export function resolveGoogleCallbackUrl(
	requestUrl: string,
	env: Record<string, string | undefined> = process.env,
): string {
	const configured = readTrimmed(env.APP_URL);
	const origin = configured
		? new URL(configured).origin
		: new URL(requestUrl).origin;
	return `${origin}/api/auth/google/callback`;
}
