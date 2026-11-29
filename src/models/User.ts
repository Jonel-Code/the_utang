import { eq, or } from "drizzle-orm";
import { Model } from "../orm/model.ts";
import { contracts, transactions, users } from "../orm/schema.ts";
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
	declare avatarUrl: string | null;
	declare readonly createdAt: Date;
	declare updatedAt: Date;

	static findByEmail(email: string): Promise<User | null> {
		return User.where("email", email).first();
	}

	static findByHandle(handle: string): Promise<User | null> {
		return User.where("handle", handle).first();
	}

	contractsAsLender() {
		return Contract.where("lenderId", this.id);
	}

	contractsAsBorrower() {
		return Contract.where("borrowerId", this.id);
	}

	contracts() {
		const condition = or(
			eq(contracts.lenderId, this.id),
			eq(contracts.borrowerId, this.id),
		);
		const qb = Contract.query();
		return condition ? qb.whereRaw(condition) : qb;
	}

	sentTransactions() {
		return Transaction.where("fromUserId", this.id);
	}

	receivedTransactions() {
		return Transaction.where("toUserId", this.id);
	}

	transactions() {
		const condition = or(
			eq(transactions.fromUserId, this.id),
			eq(transactions.toUserId, this.id),
		);
		const qb = Transaction.query();
		return condition ? qb.whereRaw(condition) : qb;
	}
}
