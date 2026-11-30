import { User } from "#/models/index.ts";
import type { NewUserRecord, UserRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import { normalizeHandle, validateHandle } from "./auth.helpers.ts";

/**
 * Low-level user CRUD service.
 * Prefer `authService` for signup/profile flows and `peerService` for user search
 * so handle validation, password hashing, and privacy rules stay consistent.
 */
export type PublicUserRecord = Omit<UserRecord, "passwordHash">;

export type CreateUserInput = Pick<
	NewUserRecord,
	"name" | "handle" | "email" | "avatarUrl"
>;

export type UpdateUserInput = Partial<CreateUserInput>;

function toPublicUser(user: UserRecord): PublicUserRecord {
	const { passwordHash: _omitted, ...safe } = user;
	return safe;
}

export const userService = {
	async list(): Promise<PublicUserRecord[]> {
		const rows = await User.latest().get();
		return rows.map((user) => toPublicUser(user.toJSON()));
	},

	async getById(id: string): Promise<PublicUserRecord> {
		const user = await User.find(id);
		if (!user) {
			throw new ServiceError("NOT_FOUND", `User "${id}" not found.`);
		}
		return toPublicUser(user.toJSON());
	},

	async findByEmail(email: string): Promise<PublicUserRecord | null> {
		const user = await User.findByEmail(email.trim().toLowerCase());
		return user ? toPublicUser(user.toJSON()) : null;
	},

	async findByHandle(handle: string): Promise<PublicUserRecord | null> {
		const user = await User.findByHandle(normalizeHandle(handle));
		return user ? toPublicUser(user.toJSON()) : null;
	},

	async create(input: CreateUserInput): Promise<PublicUserRecord> {
		const name = input.name.trim();
		const { normalized: handle, error: handleError } = validateHandle(
			input.handle,
		);
		const email = input.email.trim().toLowerCase();

		if (!name || !email) {
			throw new ServiceError(
				"VALIDATION",
				"Name, handle, and email are required.",
			);
		}
		if (handleError) {
			throw new ServiceError("VALIDATION", handleError);
		}

		const [existingEmail, existingHandle] = await Promise.all([
			User.findByEmail(email),
			User.findByHandle(handle),
		]);

		if (existingEmail) {
			throw new ServiceError("CONFLICT", `Email "${email}" is already in use.`);
		}
		if (existingHandle) {
			throw new ServiceError(
				"CONFLICT",
				`Handle "${handle}" is already taken.`,
			);
		}

		const created = await User.create({
			name,
			handle,
			email,
			avatarUrl: input.avatarUrl ?? null,
		});
		return toPublicUser(created.toJSON());
	},

	async update(id: string, input: UpdateUserInput): Promise<PublicUserRecord> {
		const user = await User.find(id);
		if (!user) {
			throw new ServiceError("NOT_FOUND", `User "${id}" not found.`);
		}

		const patch: UpdateUserInput = {};
		if (input.name !== undefined) patch.name = input.name.trim();
		if (input.handle !== undefined)
			patch.handle = input.handle.trim().toLowerCase();
		if (input.email !== undefined)
			patch.email = input.email.trim().toLowerCase();
		if (input.avatarUrl !== undefined) patch.avatarUrl = input.avatarUrl;

		const updated = await user.update(patch);
		return toPublicUser(updated.toJSON());
	},

	async remove(id: string): Promise<{ deleted: boolean }> {
		const user = await User.find(id);
		if (!user) {
			throw new ServiceError("NOT_FOUND", `User "${id}" not found.`);
		}
		const deleted = await user.delete();
		return { deleted };
	},
};
