import { Session, User } from "#/models/index.ts";
import type { UserRecord } from "#/orm/index.ts";
import { SESSION_TTL_MS } from "../auth/cookies.ts";
import {
	generateSecureToken,
	hashPassword,
	sha256Hex,
	verifyPassword,
} from "../auth/crypto.ts";
import { ServiceError } from "../errors.ts";

export interface AuthUser {
	id: string;
	name: string;
	handle: string;
	email: string;
	avatarUrl: string | null;
	emailVerified: boolean;
}

export interface AuthSessionResult {
	user: AuthUser;
	sessionId: string;
	sessionToken: string;
	expiresAt: Date;
}

export interface SessionContext {
	user: AuthUser;
	sessionId: string;
	expiresAt: Date;
}

export interface SignupInput {
	name: string;
	handle: string;
	email: string;
	password: string;
	userAgent?: string | null;
	ipAddress?: string | null;
}

export interface LoginInput {
	/** Email address or @handle */
	identifier: string;
	password: string;
	userAgent?: string | null;
	ipAddress?: string | null;
}

export interface UpdateProfileInput {
	name?: string;
	handle?: string;
	avatarUrl?: string | null;
}

export interface ChangePasswordInput {
	currentPassword: string;
	newPassword: string;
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

async function createSessionForUser(
	user: UserRecord,
	meta?: { userAgent?: string | null; ipAddress?: string | null },
): Promise<AuthSessionResult> {
	const sessionToken = generateSecureToken(32);
	const tokenHash = await sha256Hex(sessionToken);
	const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

	const created = await Session.create({
		userId: user.id,
		tokenHash,
		expiresAt,
		userAgent: meta?.userAgent?.slice(0, 512) ?? null,
		ipAddress: meta?.ipAddress?.slice(0, 64) ?? null,
	});

	return {
		user: toAuthUser(user),
		sessionId: created.id,
		sessionToken,
		expiresAt,
	};
}

export const authService = {
	async checkHandleAvailability(rawHandle: string): Promise<{
		normalized: string;
		available: boolean;
		reason?: string;
	}> {
		const { normalized, error } = validateHandle(rawHandle);
		if (error) {
			return { normalized, available: false, reason: error };
		}
		const existing = await User.findByHandle(normalized);
		if (existing) {
			return {
				normalized,
				available: false,
				reason: `Handle "@${normalized}" is already taken.`,
			};
		}
		return { normalized, available: true };
	},

	async signup(input: SignupInput): Promise<AuthSessionResult> {
		const name = input.name.trim();
		const email = input.email.trim().toLowerCase();
		const { normalized: handle, error: handleError } = validateHandle(
			input.handle,
		);

		if (name.length < 1 || name.length > 120) {
			throw new ServiceError("VALIDATION", "Please enter your name.");
		}
		if (handleError) {
			throw new ServiceError("VALIDATION", handleError);
		}
		if (!email || !email.includes("@")) {
			throw new ServiceError("VALIDATION", "Please enter a valid email.");
		}
		if (input.password.length < 8) {
			throw new ServiceError(
				"VALIDATION",
				"Password must be at least 8 characters long.",
			);
		}
		if (input.password.length > 128) {
			throw new ServiceError("VALIDATION", "Password is too long.");
		}

		const [existingEmail, existingHandle] = await Promise.all([
			User.findByEmail(email),
			User.findByHandle(handle),
		]);

		if (existingEmail) {
			throw new ServiceError(
				"CONFLICT",
				`An account with "${email}" already exists.`,
			);
		}
		if (existingHandle) {
			throw new ServiceError(
				"CONFLICT",
				`Handle "@${handle}" is already taken.`,
			);
		}

		const passwordHash = await hashPassword(input.password);
		const created = await User.create({
			name,
			handle,
			email,
			emailVerified: false,
			passwordHash,
			avatarUrl: null,
		});

		return createSessionForUser(created.toJSON(), {
			userAgent: input.userAgent,
			ipAddress: input.ipAddress,
		});
	},

	async login(input: LoginInput): Promise<AuthSessionResult> {
		const rawIdentifier = input.identifier.trim();
		if (!rawIdentifier || !input.password) {
			throw new ServiceError(
				"VALIDATION",
				"Email/handle and password are required.",
			);
		}

		const user =
			rawIdentifier.includes("@") && !rawIdentifier.startsWith("@")
				? await User.findByEmail(rawIdentifier.toLowerCase())
				: await User.findByHandle(normalizeHandle(rawIdentifier));

		if (!user || !user.passwordHash) {
			throw new ServiceError(
				"UNAUTHORIZED",
				"Invalid email/handle or password.",
			);
		}

		const valid = await verifyPassword(input.password, user.passwordHash);
		if (!valid) {
			throw new ServiceError(
				"UNAUTHORIZED",
				"Invalid email/handle or password.",
			);
		}

		return createSessionForUser(user.toJSON(), {
			userAgent: input.userAgent,
			ipAddress: input.ipAddress,
		});
	},

	async getSessionByToken(
		rawToken: string | undefined,
	): Promise<SessionContext | null> {
		if (!rawToken || rawToken.length < 16) return null;
		const tokenHash = await sha256Hex(rawToken);
		const session = await Session.findByTokenHash(tokenHash);
		if (!session) return null;

		if (session.expiresAt.getTime() <= Date.now()) {
			await session.delete().catch(() => {});
			return null;
		}

		const user = await User.find(session.userId);
		if (!user) {
			await session.delete().catch(() => {});
			return null;
		}

		return {
			user: toAuthUser(user.toJSON()),
			sessionId: session.id,
			expiresAt: session.expiresAt,
		};
	},

	async logoutByToken(rawToken: string | undefined): Promise<void> {
		if (!rawToken) return;
		const tokenHash = await sha256Hex(rawToken);
		const session = await Session.findByTokenHash(tokenHash);
		if (session) {
			await session.delete();
		}
	},

	async updateProfile(
		userId: string,
		input: UpdateProfileInput,
	): Promise<AuthUser> {
		const user = await User.find(userId);
		if (!user) {
			throw new ServiceError("NOT_FOUND", "Account not found.");
		}

		const patch: Partial<Pick<UserRecord, "name" | "handle" | "avatarUrl">> =
			{};
		if (input.name !== undefined) {
			const cleanName = input.name.trim();
			if (!cleanName || cleanName.length > 120) {
				throw new ServiceError("VALIDATION", "Display name cannot be empty.");
			}
			patch.name = cleanName;
		}

		if (input.handle !== undefined) {
			const { normalized, error } = validateHandle(input.handle);
			if (error) {
				throw new ServiceError("VALIDATION", error);
			}
			if (normalized !== user.handle) {
				const existing = await User.findByHandle(normalized);
				if (existing && existing.id !== user.id) {
					throw new ServiceError(
						"CONFLICT",
						`Handle "@${normalized}" is already taken.`,
					);
				}
				patch.handle = normalized;
			}
		}

		if (input.avatarUrl !== undefined) {
			patch.avatarUrl = input.avatarUrl ? input.avatarUrl.trim() : null;
		}

		const updated =
			Object.keys(patch).length > 0 ? await user.update(patch) : user;
		return toAuthUser(updated.toJSON());
	},

	async changePassword(
		userId: string,
		currentSessionId: string,
		input: ChangePasswordInput,
	): Promise<void> {
		const user = await User.find(userId);
		if (!user) {
			throw new ServiceError("NOT_FOUND", "Account not found.");
		}
		if (input.newPassword.length < 8 || input.newPassword.length > 128) {
			throw new ServiceError(
				"VALIDATION",
				"New password must be 8-128 characters.",
			);
		}
		if (user.passwordHash) {
			const ok = await verifyPassword(input.currentPassword, user.passwordHash);
			if (!ok) {
				throw new ServiceError(
					"UNAUTHORIZED",
					"Current password is incorrect.",
				);
			}
		}

		const nextHash = await hashPassword(input.newPassword);
		await user.update({ passwordHash: nextHash });

		// Revoke all other sessions on password change
		const userSessions = await Session.forUser(userId).get();
		await Promise.all(
			userSessions
				.filter((s) => s.id !== currentSessionId)
				.map((s) => s.delete()),
		);
	},
};
