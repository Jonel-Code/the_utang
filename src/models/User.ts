import { and, ilike, ne } from "drizzle-orm";
import { Model } from "../orm/model.ts";
import { users } from "../orm/schema.ts";
import { Contract } from "./Contract.ts";
import { Transaction } from "./Transaction.ts";

export class User extends Model<typeof users> {
	static override readonly table = users;

	declare readonly id: string;
	declare name: string;
	declare handle: string;
	declare email: string;
	declare emailVerified: boolean;
	declare passwordHash: string | null;
	declare googleSub: string | null;
	declare avatarUrl: string | null;
	declare readonly createdAt: Date;
	declare updatedAt: Date;

	static findByEmail(email: string): Promise<User | null> {
		return User.where("email", email).first();
	}

	static findByHandle(handle: string): Promise<User | null> {
		return User.where("handle", handle).first();
	}

	static findByGoogleSub(googleSub: string): Promise<User | null> {
		return User.where("googleSub", googleSub).first();
	}

	/**
	 * Search users by escaped handle prefix (`prefix%`), excluding the caller.
	 * Handles are stored lowercase without a leading `@`.
	 */
	static searchByHandlePrefix(
		excludeUserId: string,
		escapedPrefix: string,
		limit = 25,
	): Promise<User[]> {
		const pattern = `${escapedPrefix}%`;
		return User.query()
			.whereAnyRaw(
				and(ne(users.id, excludeUserId), ilike(users.handle, pattern)),
			)
			.orderBy("handle", "asc")
			.limit(limit)
			.get();
	}

	contractsAsLender() {
		return Contract.where("lenderId", this.id);
	}

	contractsAsBorrower() {
		return Contract.where("borrowerId", this.id);
	}

	contracts() {
		return Contract.forUser(this.id);
	}

	sentTransactions() {
		return Transaction.where("fromUserId", this.id);
	}

	receivedTransactions() {
		return Transaction.where("toUserId", this.id);
	}

	transactions() {
		return Transaction.forUser(this.id);
	}
}
