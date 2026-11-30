import { relations, sql } from "drizzle-orm";
import {
	boolean,
	check,
	index,
	numeric,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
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

export const peerConnectionStatusEnum = pgEnum("peer_connection_status", [
	"pending",
	"accepted",
	"declined",
	"blocked",
]);

export const peerInviteStatusEnum = pgEnum("peer_invite_status", [
	"pending",
	"accepted",
	"revoked",
	"expired",
]);

export const users = pgTable("users", {
	id: uuid("id").defaultRandom().primaryKey(),
	name: varchar("name", { length: 255 }).notNull(),
	handle: varchar("handle", { length: 64 }).notNull().unique(),
	email: varchar("email", { length: 255 }).notNull().unique(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	passwordHash: text("password_hash"),
	googleSub: varchar("google_sub", { length: 255 }).unique(),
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

export const peerConnections = pgTable(
	"peer_connections",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		userLowId: uuid("user_low_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		userHighId: uuid("user_high_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		requestedById: uuid("requested_by_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		status: peerConnectionStatusEnum("status").default("pending").notNull(),
		blockedById: uuid("blocked_by_id").references(() => users.id, {
			onDelete: "set null",
		}),
		nicknameByLow: varchar("nickname_by_low", { length: 80 }),
		nicknameByHigh: varchar("nickname_by_high", { length: 80 }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		uniqueIndex("peer_connections_pair_unique_idx").on(
			table.userLowId,
			table.userHighId,
		),
		index("peer_connections_user_low_idx").on(table.userLowId),
		index("peer_connections_user_high_idx").on(table.userHighId),
		index("peer_connections_status_idx").on(table.status),
		check(
			"peer_connections_canonical_order_check",
			sql`${table.userLowId} < ${table.userHighId}`,
		),
	],
);

export const peerInvites = pgTable(
	"peer_invites",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		inviterId: uuid("inviter_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
		inviteeEmail: varchar("invitee_email", { length: 255 }),
		inviteeLabel: varchar("invitee_label", { length: 120 }),
		status: peerInviteStatusEnum("status").default("pending").notNull(),
		acceptedByUserId: uuid("accepted_by_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		index("peer_invites_inviter_idx").on(table.inviterId),
		index("peer_invites_status_idx").on(table.status),
		index("peer_invites_expires_idx").on(table.expiresAt),
	],
);

export const usersRelations = relations(users, ({ many }) => ({
	sessions: many(sessions),
	contractsAsLender: many(contracts, { relationName: "lender" }),
	contractsAsBorrower: many(contracts, { relationName: "borrower" }),
	sentTransactions: many(transactions, { relationName: "fromUser" }),
	receivedTransactions: many(transactions, { relationName: "toUser" }),
	peerConnectionsAsLow: many(peerConnections, { relationName: "peerLowUser" }),
	peerConnectionsAsHigh: many(peerConnections, {
		relationName: "peerHighUser",
	}),
	peerInvitesSent: many(peerInvites, { relationName: "peerInviter" }),
	peerInvitesAccepted: many(peerInvites, {
		relationName: "peerInviteAcceptor",
	}),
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

export const peerConnectionsRelations = relations(
	peerConnections,
	({ one }) => ({
		userLow: one(users, {
			fields: [peerConnections.userLowId],
			references: [users.id],
			relationName: "peerLowUser",
		}),
		userHigh: one(users, {
			fields: [peerConnections.userHighId],
			references: [users.id],
			relationName: "peerHighUser",
		}),
		requestedBy: one(users, {
			fields: [peerConnections.requestedById],
			references: [users.id],
			relationName: "peerRequestedBy",
		}),
		blockedBy: one(users, {
			fields: [peerConnections.blockedById],
			references: [users.id],
			relationName: "peerBlockedBy",
		}),
	}),
);

export const peerInvitesRelations = relations(peerInvites, ({ one }) => ({
	inviter: one(users, {
		fields: [peerInvites.inviterId],
		references: [users.id],
		relationName: "peerInviter",
	}),
	acceptedBy: one(users, {
		fields: [peerInvites.acceptedByUserId],
		references: [users.id],
		relationName: "peerInviteAcceptor",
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

export type PeerConnectionRecord = typeof peerConnections.$inferSelect;
export type NewPeerConnectionRecord = typeof peerConnections.$inferInsert;
export type PeerConnectionStatus =
	(typeof peerConnectionStatusEnum.enumValues)[number];

export type PeerInviteRecord = typeof peerInvites.$inferSelect;
export type NewPeerInviteRecord = typeof peerInvites.$inferInsert;
export type PeerInviteStatus = (typeof peerInviteStatusEnum.enumValues)[number];
