import { eq, or } from "drizzle-orm";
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
		const condition = or(
			eq(transactions.fromUserId, userId),
			eq(transactions.toUserId, userId),
		);
		const qb = Transaction.query();
		return condition ? qb.whereRaw(condition) : qb;
	}

	contract(): Promise<Contract | null> {
		if (!this.contractId) return Promise.resolve(null);
		return Contract.find(this.contractId);
	}

	fromUser(): Promise<User | null> {
		return User.find(this.fromUserId);
	}

	toUser(): Promise<User | null> {
		return User.find(this.toUserId);
	}
}
