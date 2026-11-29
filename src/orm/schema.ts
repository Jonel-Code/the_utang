import { relations } from "drizzle-orm";
import {
	boolean,
	index,
	numeric,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";

export const contractStatusEnum = pgEnum("contract_status", [
	"draft",
	"active",
	"settled",
	"disputed",
	"cancelled",
]);

export const transactionTypeEnum = pgEnum("transaction_type", [
	"credit",
	"borrow",
	"repayment",
]);

export const transactionStatusEnum = pgEnum("transaction_status", [
	"pending",
	"confirmed",
	"settled",
	"disputed",
	"declined",
	"cancelled",
]);

export const users = pgTable("users", {
	id: uuid("id").defaultRandom().primaryKey(),
	name: varchar("name", { length: 255 }).notNull(),
	handle: varchar("handle", { length: 64 }).notNull().unique(),
	email: varchar("email", { length: 255 }).notNull().unique(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	passwordHash: text("password_hash"),
	avatarUrl: text("avatar_url"),
	createdAt: timestamp("created_at", { withTimezone: true })
		.defaultNow()
		.notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.notNull(),
});

export const sessions = pgTable(
	"sessions",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		userAgent: text("user_agent"),
		ipAddress: varchar("ip_address", { length: 64 }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		index("sessions_user_idx").on(table.userId),
		index("sessions_expires_idx").on(table.expiresAt),
	],
);

export const contracts = pgTable(
	"contracts",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		lenderId: uuid("lender_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		borrowerId: uuid("borrower_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		title: varchar("title", { length: 255 }).notNull(),
		terms: text("terms"),
		principalAmount: numeric("principal_amount", {
			precision: 12,
			scale: 2,
			mode: "number",
		}).notNull(),
		currency: varchar("currency", { length: 3 }).default("USD").notNull(),
		status: contractStatusEnum("status").default("active").notNull(),
		dueDate: timestamp("due_date", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		index("contracts_lender_idx").on(table.lenderId),
		index("contracts_borrower_idx").on(table.borrowerId),
		index("contracts_status_idx").on(table.status),
	],
);

export const transactions = pgTable(
	"transactions",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		contractId: uuid("contract_id").references(() => contracts.id, {
			onDelete: "set null",
		}),
		fromUserId: uuid("from_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		toUserId: uuid("to_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		type: transactionTypeEnum("type").notNull(),
		amount: numeric("amount", {
			precision: 12,
			scale: 2,
			mode: "number",
		}).notNull(),
		currency: varchar("currency", { length: 3 }).default("USD").notNull(),
		note: text("note").default("").notNull(),
		status: transactionStatusEnum("status").default("pending").notNull(),
		occurredAt: timestamp("occurred_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		index("transactions_contract_idx").on(table.contractId),
		index("transactions_from_user_idx").on(table.fromUserId),
		index("transactions_to_user_idx").on(table.toUserId),
		index("transactions_status_idx").on(table.status),
	],
);

export const usersRelations = relations(users, ({ many }) => ({
	sessions: many(sessions),
	contractsAsLender: many(contracts, { relationName: "lender" }),
	contractsAsBorrower: many(contracts, { relationName: "borrower" }),
	sentTransactions: many(transactions, { relationName: "fromUser" }),
	receivedTransactions: many(transactions, { relationName: "toUser" }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
	user: one(users, {
		fields: [sessions.userId],
		references: [users.id],
	}),
}));

export const contractsRelations = relations(contracts, ({ one, many }) => ({
	lender: one(users, {
		fields: [contracts.lenderId],
		references: [users.id],
		relationName: "lender",
	}),
	borrower: one(users, {
		fields: [contracts.borrowerId],
		references: [users.id],
		relationName: "borrower",
	}),
	transactions: many(transactions),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
	contract: one(contracts, {
		fields: [transactions.contractId],
		references: [contracts.id],
	}),
	fromUser: one(users, {
		fields: [transactions.fromUserId],
		references: [users.id],
		relationName: "fromUser",
	}),
	toUser: one(users, {
		fields: [transactions.toUserId],
		references: [users.id],
		relationName: "toUser",
	}),
}));

export type UserRecord = typeof users.$inferSelect;
export type NewUserRecord = typeof users.$inferInsert;

export type SessionRecord = typeof sessions.$inferSelect;
export type NewSessionRecord = typeof sessions.$inferInsert;

export type ContractRecord = typeof contracts.$inferSelect;
export type NewContractRecord = typeof contracts.$inferInsert;
export type ContractStatus = (typeof contractStatusEnum.enumValues)[number];

export type TransactionRecord = typeof transactions.$inferSelect;
export type NewTransactionRecord = typeof transactions.$inferInsert;
export type TransactionType = (typeof transactionTypeEnum.enumValues)[number];
export type TransactionStatus =
	(typeof transactionStatusEnum.enumValues)[number];
