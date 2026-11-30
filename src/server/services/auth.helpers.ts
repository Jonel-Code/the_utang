import type { UserRecord } from "#/orm/index.ts";

export interface AuthUser {
	id: string;
	name: string;
	handle: string;
	email: string;
	avatarUrl: string | null;
	emailVerified: boolean;
}

const HANDLE_REGEX = /^[a-z0-9][a-z0-9_.-]{1,31}$/;
const RESERVED_HANDLES = new Set([
	"admin",
	"api",
	"app",
	"auth",
	"help",
	"invite",
	"login",
	"logout",
	"me",
	"peers",
	"root",
	"settings",
	"signup",
	"support",
	"system",
]);

export function normalizeHandle(raw: string): string {
	return raw.trim().replace(/^@+/, "").toLowerCase();
}

export function validateHandle(raw: string): {
	normalized: string;
	error: string | null;
} {
	const normalized = normalizeHandle(raw);
	if (!normalized) {
		return { normalized, error: "Handle is required." };
	}
	if (!HANDLE_REGEX.test(normalized)) {
		return {
			normalized,
			error:
				"Handle must be 2-32 chars using letters, numbers, dots, hyphens, or underscores.",
		};
	}
	if (RESERVED_HANDLES.has(normalized)) {
		return { normalized, error: `Handle "@${normalized}" is reserved.` };
	}
	return { normalized, error: null };
}

export function toAuthUser(user: UserRecord): AuthUser {
	return {
		id: user.id,
		name: user.name,
		handle: user.handle,
		email: user.email,
		avatarUrl: user.avatarUrl,
		emailVerified: user.emailVerified,
	};
}
