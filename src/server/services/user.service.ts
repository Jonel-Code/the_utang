import { User } from "#/models/index.ts";
import type { NewUserRecord, UserRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";

export type CreateUserInput = Pick<
	NewUserRecord,
	"name" | "handle" | "email" | "avatarUrl"
>;

export type UpdateUserInput = Partial<CreateUserInput>;

export const userService = {
	async list(): Promise<UserRecord[]> {
		const rows = await User.latest().get();
		return rows.map((user) => user.toJSON());
	},

	async getById(id: string): Promise<UserRecord> {
		const user = await User.find(id);
		if (!user) {
			throw new ServiceError("NOT_FOUND", `User "${id}" not found.`);
		}
		return user.toJSON();
	},

	async findByEmail(email: string): Promise<UserRecord | null> {
		const user = await User.findByEmail(email.trim().toLowerCase());
		return user ? user.toJSON() : null;
	},

	async findByHandle(handle: string): Promise<UserRecord | null> {
		const user = await User.findByHandle(handle.trim());
		return user ? user.toJSON() : null;
	},

	async create(input: CreateUserInput): Promise<UserRecord> {
		const name = input.name.trim();
		const handle = input.handle.trim();
		const email = input.email.trim().toLowerCase();

		if (!name || !handle || !email) {
			throw new ServiceError(
				"VALIDATION",
				"Name, handle, and email are required.",
			);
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
		return created.toJSON();
	},

	async update(id: string, input: UpdateUserInput): Promise<UserRecord> {
		const user = await User.find(id);
		if (!user) {
			throw new ServiceError("NOT_FOUND", `User "${id}" not found.`);
		}

		const patch: UpdateUserInput = {};
		if (input.name !== undefined) patch.name = input.name.trim();
		if (input.handle !== undefined) patch.handle = input.handle.trim();
		if (input.email !== undefined)
			patch.email = input.email.trim().toLowerCase();
		if (input.avatarUrl !== undefined) patch.avatarUrl = input.avatarUrl;

		const updated = await user.update(patch);
		return updated.toJSON();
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
