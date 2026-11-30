import type { AuthUser } from "#/server/services/auth.service.ts";

const CLIENT_SESSION_TTL_MS = 30_000;

interface CachedSession {
	user: AuthUser | null;
	fetchedAt: number;
}

let clientCache: CachedSession | null = null;
let inflight: Promise<{ user: AuthUser | null }> | null = null;

/**
 * Resolves the current session, deduplicating and briefly caching on the client
 * so child route transitions (`/app` <-> `/app/peers`) never block on redundant
 * session roundtrips. Always queries fresh during SSR.
 */
export async function getCachedSession(
	fetcher: () => Promise<{ user: AuthUser | null }>,
): Promise<{ user: AuthUser | null }> {
	if (typeof window === "undefined") {
		return fetcher();
	}

	const now = Date.now();
	if (clientCache && now - clientCache.fetchedAt < CLIENT_SESSION_TTL_MS) {
		return { user: clientCache.user };
	}

	if (!inflight) {
		inflight = fetcher()
			.then((res) => {
				clientCache = { user: res.user, fetchedAt: Date.now() };
				return res;
			})
			.finally(() => {
				inflight = null;
			});
	}

	return inflight;
}

export function setCachedSession(user: AuthUser | null): void {
	if (typeof window === "undefined") return;
	clientCache = { user, fetchedAt: Date.now() };
}

export function clearCachedSession(): void {
	clientCache = null;
	inflight = null;
}
