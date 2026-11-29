import { afterEach, describe, expect, it, vi } from "vitest";
import { type Database, setDb } from "../db.ts";
import { Contract, Transaction, User } from "../models/index.ts";
import { ModelNotFoundError } from "./model.ts";

function createMockDb(returnRows: unknown[] = []) {
	const selectChain = Object.assign(Promise.resolve(returnRows), {
		from: vi.fn().mockReturnThis(),
		$dynamic: vi.fn().mockReturnThis(),
		where: vi.fn().mockReturnThis(),
		orderBy: vi.fn().mockReturnThis(),
		limit: vi.fn().mockReturnThis(),
		offset: vi.fn().mockReturnThis(),
	});

	const insertChain = {
		values: vi.fn().mockReturnThis(),
		returning: vi.fn().mockResolvedValue(returnRows),
	};

	const updateChain = {
		set: vi.fn().mockReturnThis(),
		$dynamic: vi.fn().mockReturnThis(),
		where: vi.fn().mockReturnThis(),
		returning: vi.fn().mockResolvedValue(returnRows),
	};

	const deleteChain = {
		$dynamic: vi.fn().mockReturnThis(),
		where: vi.fn().mockReturnThis(),
		returning: vi.fn().mockResolvedValue(returnRows),
	};

	const db = {
		select: vi.fn().mockReturnValue(selectChain),
		insert: vi.fn().mockReturnValue(insertChain),
		update: vi.fn().mockReturnValue(updateChain),
		delete: vi.fn().mockReturnValue(deleteChain),
	};

	return {
		db: db as unknown as Database,
		selectChain,
		insertChain,
		updateChain,
		deleteChain,
	};
}

describe("Eloquent-style ORM", () => {
	afterEach(() => {
		setDb(undefined);
	});

	it("hydrates User instances from User.find and serializes via toJSON", async () => {
		const now = new Date();
		const row = {
			id: "u-1",
			name: "Maya Lin",
			handle: "@maya",
			email: "maya@example.com",
			emailVerified: false,
			passwordHash: null,
			avatarUrl: null,
			createdAt: now,
			updatedAt: now,
		};
		const { db, selectChain } = createMockDb([row]);
		setDb(db);

		const user = await User.find("u-1");
		expect(user).toBeInstanceOf(User);
		expect(user?.name).toBe("Maya Lin");
		expect(user?.handle).toBe("@maya");
		expect(user?.toJSON()).toEqual(row);
		expect(selectChain.where).toHaveBeenCalledTimes(1);
		expect(selectChain.limit).toHaveBeenCalledWith(1);
	});

	it("throws ModelNotFoundError on findOrFail when no record matches", async () => {
		const { db } = createMockDb([]);
		setDb(db);

		await expect(User.findOrFail("missing-id")).rejects.toThrow(
			ModelNotFoundError,
		);
	});

	it("creates and updates a Contract instance", async () => {
		const now = new Date();
		const createdRow = {
			id: "c-1",
			lenderId: "u-1",
			borrowerId: "u-2",
			title: "Laptop loan",
			terms: "Repay in 30 days",
			principalAmount: 500,
			currency: "USD",
			status: "active" as const,
			dueDate: null,
			createdAt: now,
			updatedAt: now,
		};
		const { db: insertDb, insertChain } = createMockDb([createdRow]);
		setDb(insertDb);

		const contract = await Contract.create({
			lenderId: "u-1",
			borrowerId: "u-2",
			title: "Laptop loan",
			terms: "Repay in 30 days",
			principalAmount: 500,
		});

		expect(contract).toBeInstanceOf(Contract);
		expect(contract.principalAmount).toBe(500);
		expect(insertChain.values).toHaveBeenCalledTimes(1);

		const settledRow = { ...createdRow, status: "settled" as const };
		const { db: updateDb, updateChain } = createMockDb([settledRow]);
		setDb(updateDb);

		await contract.update({ status: "settled" });
		expect(contract.status).toBe("settled");
		expect(updateChain.set).toHaveBeenCalledTimes(1);
		expect(updateChain.where).toHaveBeenCalledTimes(1);
	});

	it("chains where, orderBy, limit, and offset on Transaction queries", async () => {
		const now = new Date();
		const txRow = {
			id: "t-1",
			contractId: "c-1",
			fromUserId: "u-1",
			toUserId: "u-2",
			type: "borrow" as const,
			amount: 120.5,
			currency: "USD",
			note: "Rent split",
			status: "confirmed" as const,
			occurredAt: now,
			createdAt: now,
			updatedAt: now,
		};
		const { db, selectChain } = createMockDb([txRow]);
		setDb(db);

		const rows = await Transaction.where("status", "confirmed")
			.where("amount", ">", 50)
			.latest("occurredAt")
			.limit(10)
			.offset(0)
			.get();

		expect(rows).toHaveLength(1);
		expect(rows[0]).toBeInstanceOf(Transaction);
		expect(rows[0].amount).toBe(120.5);
		expect(selectChain.where).toHaveBeenCalledTimes(1);
		expect(selectChain.orderBy).toHaveBeenCalledTimes(1);
		expect(selectChain.limit).toHaveBeenCalledWith(10);
		expect(selectChain.offset).toHaveBeenCalledWith(0);
	});

	it("supports relationship queries from model instances", async () => {
		const now = new Date();
		const lenderRow = {
			id: "u-1",
			name: "Maya Lin",
			handle: "@maya",
			email: "maya@example.com",
			emailVerified: false,
			passwordHash: null,
			avatarUrl: null,
			createdAt: now,
			updatedAt: now,
		};
		const { db } = createMockDb([lenderRow]);
		setDb(db);

		const contract = new Contract({
			id: "c-1",
			lenderId: "u-1",
			borrowerId: "u-2",
			title: "Laptop loan",
			terms: null,
			principalAmount: 500,
			currency: "USD",
			status: "active",
			dueDate: null,
			createdAt: now,
			updatedAt: now,
		});

		const lender = await contract.lender();
		expect(lender).toBeInstanceOf(User);
		expect(lender?.id).toBe("u-1");
	});
});
