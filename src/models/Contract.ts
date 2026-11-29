import { eq, or } from "drizzle-orm";
import { Model } from "../orm/model.ts";
import { type ContractStatus, contracts } from "../orm/schema.ts";
import { Transaction } from "./Transaction.ts";
import { User } from "./User.ts";

export class Contract extends Model<typeof contracts> {
	static override readonly table = contracts;

	declare readonly id: string;
	declare lenderId: string;
	declare borrowerId: string;
	declare title: string;
	declare terms: string | null;
	declare principalAmount: number;
	declare currency: string;
	declare status: ContractStatus;
	declare dueDate: Date | null;
	declare readonly createdAt: Date;
	declare updatedAt: Date;

	static active() {
		return Contract.where("status", "active");
	}

	static forUser(userId: string) {
		const condition = or(
			eq(contracts.lenderId, userId),
			eq(contracts.borrowerId, userId),
		);
		const qb = Contract.query();
		return condition ? qb.whereRaw(condition) : qb;
	}

	lender(): Promise<User | null> {
		return User.find(this.lenderId);
	}

	borrower(): Promise<User | null> {
		return User.find(this.borrowerId);
	}

	transactions() {
		return Transaction.where("contractId", this.id);
	}
}

export { Contract as Contracts };
