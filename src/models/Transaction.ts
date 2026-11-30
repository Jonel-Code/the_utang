import { and, eq } from "drizzle-orm";
import { Model } from "../orm/model.ts";
import {
	type TransactionStatus,
	type TransactionType,
	transactions,
} from "../orm/schema.ts";
import { Contract } from "./Contract.ts";
import { User } from "./User.ts";

export class Transaction extends Model<typeof transactions> {
	static override readonly table = transactions;

	declare readonly id: string;
	declare contractId: string | null;
	declare fromUserId: string;
	declare toUserId: string;
	declare type: TransactionType;
	declare amount: number;
	declare currency: string;
	declare note: string;
	declare status: TransactionStatus;
	declare occurredAt: Date;
	declare readonly createdAt: Date;
	declare updatedAt: Date;

	static pending() {
		return Transaction.where("status", "pending");
	}

	static confirmed() {
		return Transaction.where("status", "confirmed");
	}

	static forContract(contractId: string) {
		return Transaction.where("contractId", contractId);
	}

	static forUser(userId: string) {
		return Transaction.query().whereAnyColumn(
			["fromUserId", "toUserId"],
			userId,
		);
	}

	/** Match transactions exchanged in either direction between `userA` and `userB`. */
	static betweenUsers(userA: string, userB: string) {
		return Transaction.query().whereAnyRaw(
			and(eq(transactions.fromUserId, userA), eq(transactions.toUserId, userB)),
			and(eq(transactions.fromUserId, userB), eq(transactions.toUserId, userA)),
		);
	}

	/** Loads the linked contract row (issues a DB query; avoid inside loops). */
	contract(): Promise<Contract | null> {
		if (!this.contractId) return Promise.resolve(null);
		return Contract.find(this.contractId);
	}

	/** Loads the sender row (issues a DB query; avoid inside loops). */
	fromUser(): Promise<User | null> {
		return User.find(this.fromUserId);
	}

	/** Loads the recipient row (issues a DB query; avoid inside loops). */
	toUser(): Promise<User | null> {
		return User.find(this.toUserId);
	}
}
