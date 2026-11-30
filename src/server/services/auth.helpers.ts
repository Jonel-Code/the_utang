import type { UserRecord } from "#/orm/index.ts";

export {
	normalizeHandle,
	validateHandle,
} from "../validation/common.schemas.ts";

export interface AuthUser {
	id: string;
	name: string;
	handle: string;
	email: string;
	avatarUrl: string | null;
	emailVerified: boolean;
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
