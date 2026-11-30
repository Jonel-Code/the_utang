import { Model } from "../orm/model.ts";
import { sessions } from "../orm/schema.ts";
import { User } from "./User.ts";

export class Session extends Model<typeof sessions> {
	static override readonly table = sessions;

	declare readonly id: string;
	declare userId: string;
	declare tokenHash: string;
	declare expiresAt: Date;
	declare userAgent: string | null;
	declare ipAddress: string | null;
	declare readonly createdAt: Date;
	declare updatedAt: Date;

	static findByTokenHash(tokenHash: string): Promise<Session | null> {
		return Session.where("tokenHash", tokenHash).first();
	}

	static forUser(userId: string) {
		return Session.where("userId", userId);
	}

	/** Revoke every session belonging to `userId` except `keepSessionId` in a single DELETE. */
	static revokeOthersForUser(
		userId: string,
		keepSessionId: string,
	): Promise<number> {
		return Session.where("userId", userId)
			.where("id", "!=", keepSessionId)
			.delete();
	}

	user(): Promise<User | null> {
		return User.find(this.userId);
	}
}
