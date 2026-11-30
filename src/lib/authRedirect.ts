export interface AuthRedirectSearch {
	redirect?: string;
	invite?: string;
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
	};
}

export function resolvePostAuthDestination(search: AuthRedirectSearch): string {
	if (search.invite) {
		return `/invite/${encodeURIComponent(search.invite)}`;
	}
	return search.redirect ?? "/app";
}

export function slugifyHandle(name: string): string {
	return name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "")
		.slice(0, 24);
}
