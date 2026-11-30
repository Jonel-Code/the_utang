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
import {
	type ChangePasswordInput,
	changePasswordArgsSchema,
	type LoginInput,
	loginServiceSchema,
	logoutTokenSchema,
	rawHandleInputSchema,
	type SignupInput,
	sessionTokenSchema,
	signupServiceSchema,
	type UpdateProfileInput,
	updateProfileArgsSchema,
} from "../validation/auth.schemas.ts";
import { withArgsValidation, withValidation } from "../validation/validator.ts";
import {
	type AuthUser,
	normalizeHandle,
	toAuthUser,
	validateHandle,
} from "./auth.helpers.ts";

export {
	type AuthUser,
	type ChangePasswordInput,
	type LoginInput,
	normalizeHandle,
	type SignupInput,
	toAuthUser,
	type UpdateProfileInput,
	validateHandle,
};

export interface AuthSessionResult {
	user: AuthUser;
	sessionId: string;
	sessionToken: string;
	expiresAt: Date;
}

export interface GoogleAuthInput {
	googleSub: string;
	email: string;
	emailVerified: boolean;
	name: string;
	avatarUrl: string | null;
	userAgent: string | null;
	ipAddress: string | null;
}

export interface SessionContext {
	user: AuthUser;
	sessionId: string;
	expiresAt: Date;
}

function buildHandleBase(name: string, email: string): string {
	const fromName = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "")
		.slice(0, 20);
	if (fromName.length >= 2) return fromName;

	const emailLocal = (email.split("@")[0] ?? "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "")
		.slice(0, 20);
	if (emailLocal.length >= 2) return emailLocal;

	return "user";
}

function randomHandleSuffix(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(2));
	return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function generateUniqueHandle(
	name: string,
	email: string,
): Promise<string> {
	const base = buildHandleBase(name, email);
	if (!(await User.findByHandle(base))) {
		return base;
	}

	const prefix = base.slice(0, 19);
	for (let attempt = 0; attempt < 8; attempt += 1) {
		const candidate = `${prefix}${randomHandleSuffix()}`;
		if (!(await User.findByHandle(candidate))) {
			return candidate;
		}
	}

	return `u${generateSecureToken(6)
		.toLowerCase()
		.replace(/[^a-z0-9]/g, "")
		.slice(0, 10)}`;
}

async function createSessionForUser(
	user: UserRecord,
	meta: { userAgent: string | null; ipAddress: string | null },
): Promise<AuthSessionResult> {
	const sessionToken = generateSecureToken(32);
	const tokenHash = await sha256Hex(sessionToken);
	const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

	const created = await Session.create({
		userId: user.id,
		tokenHash,
		expiresAt,
		userAgent: meta.userAgent,
		ipAddress: meta.ipAddress,
	});

	return {
		user: toAuthUser(user),
		sessionId: created.id,
		sessionToken,
		expiresAt,
	};
}

export const authService = {
	checkHandleAvailability: withValidation(
		rawHandleInputSchema,
		async (
			rawHandle,
		): Promise<{
			normalized: string;
			available: boolean;
			reason?: string;
		}> => {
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
	),

	signup: withValidation(
		signupServiceSchema,
		async (input): Promise<AuthSessionResult> => {
			const [existingEmail, existingHandle] = await Promise.all([
				User.findByEmail(input.email),
				User.findByHandle(input.handle),
			]);

			if (existingEmail) {
				throw new ServiceError(
					"CONFLICT",
					`An account with "${input.email}" already exists.`,
				);
			}
			if (existingHandle) {
				throw new ServiceError(
					"CONFLICT",
					`Handle "@${input.handle}" is already taken.`,
				);
			}

			const passwordHash = await hashPassword(input.password);
			const created = await User.create({
				name: input.name,
				handle: input.handle,
				email: input.email,
				emailVerified: false,
				passwordHash,
				avatarUrl: null,
			});

			return createSessionForUser(created.toJSON(), {
				userAgent: input.userAgent,
				ipAddress: input.ipAddress,
			});
		},
	),

	login: withValidation(
		loginServiceSchema,
		async (input): Promise<AuthSessionResult> => {
			const user =
				input.identifier.includes("@") && !input.identifier.startsWith("@")
					? await User.findByEmail(input.identifier.toLowerCase())
					: await User.findByHandle(normalizeHandle(input.identifier));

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
	),

	loginOrSignupWithGoogle: async (
		input: GoogleAuthInput,
	): Promise<AuthSessionResult> => {
		const googleSub = input.googleSub.trim();
		const email = input.email.trim().toLowerCase();
		const name = input.name.trim() || email.split("@")[0] || "Google User";

		if (!googleSub || !email) {
			throw new ServiceError(
				"VALIDATION",
				"Google account response was missing required identity fields.",
			);
		}

		if (!input.emailVerified) {
			throw new ServiceError(
				"UNAUTHORIZED",
				"Your Google account email must be verified to sign in.",
			);
		}

		let user = await User.findByGoogleSub(googleSub);

		if (!user) {
			const existingByEmail = await User.findByEmail(email);
			if (existingByEmail) {
				if (
					existingByEmail.googleSub &&
					existingByEmail.googleSub !== googleSub
				) {
					throw new ServiceError(
						"CONFLICT",
						"This email is already linked to another Google account.",
					);
				}
				const patch: Partial<
					Pick<UserRecord, "googleSub" | "emailVerified" | "avatarUrl">
				> = {
					googleSub,
					emailVerified: true,
				};
				if (!existingByEmail.avatarUrl && input.avatarUrl) {
					patch.avatarUrl = input.avatarUrl;
				}
				user = await existingByEmail.update(patch);
			}
		}

		if (!user) {
			const handle = await generateUniqueHandle(name, email);
			user = await User.create({
				name: name.slice(0, 255),
				handle,
				email,
				emailVerified: true,
				passwordHash: null,
				googleSub,
				avatarUrl: input.avatarUrl,
			});
		}

		return createSessionForUser(user.toJSON(), {
			userAgent: input.userAgent,
			ipAddress: input.ipAddress,
		});
	},

	getSessionByToken: withValidation(
		sessionTokenSchema,
		async (token): Promise<SessionContext | null> => {
			if (!token) return null;
			const tokenHash = await sha256Hex(token);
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
	),

	logoutByToken: withValidation(
		logoutTokenSchema,
		async (token): Promise<void> => {
			if (!token) return;
			const tokenHash = await sha256Hex(token);
			const session = await Session.findByTokenHash(tokenHash);
			if (session) {
				await session.delete();
			}
		},
	),

	updateProfile: withArgsValidation(
		updateProfileArgsSchema,
		async (userId, input): Promise<AuthUser> => {
			const user = await User.find(userId);
			if (!user) {
				throw new ServiceError("NOT_FOUND", "Account not found.");
			}

			const patch: Partial<Pick<UserRecord, "name" | "handle" | "avatarUrl">> =
				{};
			if (input.name !== undefined) {
				patch.name = input.name;
			}

			if (input.handle !== undefined && input.handle !== user.handle) {
				const existing = await User.findByHandle(input.handle);
				if (existing && existing.id !== user.id) {
					throw new ServiceError(
						"CONFLICT",
						`Handle "@${input.handle}" is already taken.`,
					);
				}
				patch.handle = input.handle;
			}

			if (input.avatarUrl !== undefined) {
				patch.avatarUrl = input.avatarUrl;
			}

			const updated =
				Object.keys(patch).length > 0 ? await user.update(patch) : user;
			return toAuthUser(updated.toJSON());
		},
	),

	changePassword: withArgsValidation(
		changePasswordArgsSchema,
		async (userId, currentSessionId, input): Promise<void> => {
			const user = await User.find(userId);
			if (!user) {
				throw new ServiceError("NOT_FOUND", "Account not found.");
			}
			if (user.passwordHash) {
				const ok = await verifyPassword(
					input.currentPassword,
					user.passwordHash,
				);
				if (!ok) {
					throw new ServiceError(
						"UNAUTHORIZED",
						"Current password is incorrect.",
					);
				}
			}

			const nextHash = await hashPassword(input.newPassword);
			await user.update({ passwordHash: nextHash });

			// Revoke all other active sessions in one SQL DELETE.
			await Session.revokeOthersForUser(userId, currentSessionId);
		},
	),
};
