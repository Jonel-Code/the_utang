export interface AuthRedirectSearch {
	redirect?: string;
	invite?: string;
	error?: string;
}

/**
 * Only allow relative in-app paths (starting with `/` and not `//`) to prevent
 * open-redirect vulnerabilities on `/login` and `/signup`.
 */
export function sanitizeRedirect(raw: unknown): string | undefined {
	if (typeof raw !== "string") return undefined;
	const trimmed = raw.trim();
	if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
	return trimmed;
}

export function validateAuthSearch(
	search: Record<string, unknown>,
): AuthRedirectSearch {
	return {
		redirect: sanitizeRedirect(search.redirect),
		invite:
			typeof search.invite === "string" && search.invite.trim()
				? search.invite.trim()
				: undefined,
		error:
			typeof search.error === "string" && search.error.trim()
				? search.error.trim()
				: undefined,
	};
}

export function resolvePostAuthDestination(search: AuthRedirectSearch): string {
	if (search.invite) {
		return `/invite/${encodeURIComponent(search.invite)}`;
	}
	return search.redirect ?? "/app";
}

export function buildGoogleAuthStartHref(search: AuthRedirectSearch): string {
	const params = new URLSearchParams();
	if (search.redirect) {
		params.set("redirect", search.redirect);
	}
	if (search.invite) {
		params.set("invite", search.invite);
	}
	const qs = params.toString();
	return qs ? `/api/auth/google?${qs}` : "/api/auth/google";
}

export function getAuthErrorMessage(code: string | undefined): string | null {
	switch (code) {
		case "google_cancelled":
			return "Google sign-in was cancelled. Try again whenever you're ready.";
		case "google_invalid_state":
			return "Your sign-in session expired. Please try signing in with Google again.";
		case "google_disabled":
			return "Google sign-in is not currently enabled on this environment.";
		case "google_failed":
			return "Could not complete Google sign-in. Please try again.";
		default:
			return null;
	}
}

export function slugifyHandle(name: string): string {
	return name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "")
		.slice(0, 24);
}
