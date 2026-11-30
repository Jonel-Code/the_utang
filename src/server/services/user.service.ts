import { User } from "#/models/index.ts";
import type { UserRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import { uuidSchema } from "../validation/common.schemas.ts";
import {
	type CreateUserInput,
	createUserServiceSchema,
	findUserByEmailSchema,
	findUserByHandleSchema,
	type UpdateUserInput,
	updateUserArgsSchema,
} from "../validation/user.schemas.ts";
import { withArgsValidation, withValidation } from "../validation/validator.ts";

/**
 * Low-level user CRUD service.
 * Prefer `authService` for signup/profile flows and `peerService` for user search
 * so handle validation, password hashing, and privacy rules stay consistent.
 */
export type PublicUserRecord = Omit<UserRecord, "passwordHash">;

export type { CreateUserInput, UpdateUserInput };

function toPublicUser(user: UserRecord): PublicUserRecord {
	const { passwordHash: _omitted, ...safe } = user;
	return safe;
}

export const userService = {
	async list(): Promise<PublicUserRecord[]> {
		const rows = await User.latest().get();
		return rows.map((user) => toPublicUser(user.toJSON()));
	},

	getById: withValidation(uuidSchema, async (id): Promise<PublicUserRecord> => {
		const user = await User.find(id);
		if (!user) {
			throw new ServiceError("NOT_FOUND", `User "${id}" not found.`);
		}
		return toPublicUser(user.toJSON());
	}),

	findByEmail: withValidation(
		findUserByEmailSchema,
		async (email): Promise<PublicUserRecord | null> => {
			const user = await User.findByEmail(email);
			return user ? toPublicUser(user.toJSON()) : null;
		},
	),

	findByHandle: withValidation(
		findUserByHandleSchema,
		async (handle): Promise<PublicUserRecord | null> => {
			const user = await User.findByHandle(handle);
			return user ? toPublicUser(user.toJSON()) : null;
		},
	),

	create: withValidation(
		createUserServiceSchema,
		async (input): Promise<PublicUserRecord> => {
			const [existingEmail, existingHandle] = await Promise.all([
				User.findByEmail(input.email),
				User.findByHandle(input.handle),
			]);

			if (existingEmail) {
				throw new ServiceError(
					"CONFLICT",
					`Email "${input.email}" is already in use.`,
				);
			}
			if (existingHandle) {
				throw new ServiceError(
					"CONFLICT",
					`Handle "${input.handle}" is already taken.`,
				);
			}

			const created = await User.create({
				name: input.name,
				handle: input.handle,
				email: input.email,
				avatarUrl: input.avatarUrl,
			});
			return toPublicUser(created.toJSON());
		},
	),

	update: withArgsValidation(
		updateUserArgsSchema,
		async (id, input): Promise<PublicUserRecord> => {
			const user = await User.find(id);
			if (!user) {
				throw new ServiceError("NOT_FOUND", `User "${id}" not found.`);
			}

			const updated = await user.update(input);
			return toPublicUser(updated.toJSON());
		},
	),

	remove: withValidation(
		uuidSchema,
		async (id): Promise<{ deleted: boolean }> => {
			const user = await User.find(id);
			if (!user) {
				throw new ServiceError("NOT_FOUND", `User "${id}" not found.`);
			}
			const deleted = await user.delete();
			return { deleted };
		},
	),
};
