import { Contract, PeerConnection, Transaction, User } from "#/models/index.ts";
import type { ContractStatus, TransactionStatus } from "#/orm/index.ts";
import { hashPassword } from "./auth/crypto.ts";
import { canonicalPair } from "./services/peer.helpers.ts";

export const DEMO_USER_PASSWORD = "password123";

type DemoHandle = "alex" | "maya" | "devon" | "elena" | "samir" | "noah";

const DEMO_USERS: ReadonlyArray<{
	name: string;
	handle: DemoHandle;
	email: string;
}> = [
	{ name: "Alex Rivera", handle: "alex", email: "alex@peerborrow.local" },
	{ name: "Maya Lin", handle: "maya", email: "maya@peerborrow.local" },
	{ name: "Devon Brooks", handle: "devon", email: "devon@peerborrow.local" },
	{ name: "Elena Cruz", handle: "elena", email: "elena@peerborrow.local" },
	{ name: "Samir Patel", handle: "samir", email: "samir@peerborrow.local" },
	{ name: "Noah Kim", handle: "noah", email: "noah@peerborrow.local" },
];

interface LoanFixture {
	lender: DemoHandle;
	borrower: DemoHandle;
	title: string;
	terms?: string;
	amount: number;
	contractStatus: ContractStatus;
	loanStatus: TransactionStatus;
	daysAgo: [days: number, hours?: number];
	repayments?: ReadonlyArray<{
		amount: number;
		note: string;
		status: TransactionStatus;
		daysAgo: [days: number, hours?: number];
	}>;
}

const DEMO_LOANS: readonly LoanFixture[] = [
	{
		lender: "alex",
		borrower: "maya",
		title: "Weekend cabin split",
		terms: "Pay back whenever convenient",
		amount: 100,
		contractStatus: "active",
		loanStatus: "confirmed",
		daysAgo: [5, 3],
		repayments: [
			{
				amount: 25,
				note: "Coffee & pastries",
				status: "settled",
				daysAgo: [4, 1],
			},
			{
				amount: 50,
				note: "Sent via transfer",
				status: "settled",
				daysAgo: [2, 4],
			},
		],
	},
	{
		lender: "alex",
		borrower: "devon",
		title: "Board game night & snacks",
		amount: 85,
		contractStatus: "active",
		loanStatus: "confirmed",
		daysAgo: [6, 2],
		repayments: [
			{
				amount: 25,
				note: "Board game night — first chunk",
				status: "pending",
				daysAgo: [0, 4],
			},
		],
	},
	{
		lender: "alex",
		borrower: "devon",
		title: "Concert tickets",
		amount: 60,
		contractStatus: "settled",
		loanStatus: "settled",
		daysAgo: [9, 5],
		repayments: [
			{ amount: 60, note: "Paid in full", status: "settled", daysAgo: [3, 2] },
		],
	},
	{
		lender: "alex",
		borrower: "elena",
		title: "Road trip gas & snacks",
		amount: 65,
		contractStatus: "active",
		loanStatus: "confirmed",
		daysAgo: [8, 1],
	},
	{
		lender: "samir",
		borrower: "alex",
		title: "Pizza & drinks",
		amount: 38.5,
		contractStatus: "active",
		loanStatus: "confirmed",
		daysAgo: [4, 6],
	},
	{
		lender: "noah",
		borrower: "alex",
		title: "Matcha & croissants",
		amount: 22,
		contractStatus: "active",
		loanStatus: "confirmed",
		daysAgo: [7, 2],
	},
	{
		lender: "maya",
		borrower: "alex",
		title: "Ramen & boba night",
		amount: 45,
		contractStatus: "draft",
		loanStatus: "pending",
		daysAgo: [0, 2],
	},
	{
		lender: "alex",
		borrower: "elena",
		title: "Parking & tolls split",
		amount: 32.5,
		contractStatus: "draft",
		loanStatus: "pending",
		daysAgo: [0, 7],
	},
];

let seedPromise: Promise<void> | null = null;

/**
 * Seeds the database with a realistic set of friends, active loans,
 * partial repayments, and pending ledger update requests when empty.
 * Safe to call repeatedly — no-ops if users already exist.
 */
export async function ensureSeeded(): Promise<void> {
	if (!seedPromise) {
		seedPromise = runSeedIfEmpty().catch((err) => {
			seedPromise = null;
			throw err;
		});
	}
	return seedPromise;
}

async function seedDemoUsers(): Promise<Record<DemoHandle, User>> {
	const passwordHash = await hashPassword(DEMO_USER_PASSWORD);
	const created = await Promise.all(
		DEMO_USERS.map((fixture) =>
			User.create({
				...fixture,
				emailVerified: true,
				passwordHash,
			}),
		),
	);

	return Object.fromEntries(
		DEMO_USERS.map((fixture, index) => [fixture.handle, created[index]]),
	) as Record<DemoHandle, User>;
}

async function seedDemoConnections(
	users: Record<DemoHandle, User>,
): Promise<void> {
	const alex = users.alex;
	const friends = [
		users.maya,
		users.devon,
		users.elena,
		users.samir,
		users.noah,
	];

	await Promise.all(
		friends.map((friend) => {
			const { userLowId, userHighId } = canonicalPair(alex.id, friend.id);
			return PeerConnection.create({
				userLowId,
				userHighId,
				requestedById: alex.id,
				status: "accepted",
				blockedById: null,
			});
		}),
	);
}

async function seedDemoLoans(users: Record<DemoHandle, User>): Promise<void> {
	const now = Date.now();
	const daysAgo = ([days, hours = 0]: [number, number?]) =>
		new Date(now - (days * 24 + hours) * 60 * 60 * 1000);

	for (const loan of DEMO_LOANS) {
		const lender = users[loan.lender];
		const borrower = users[loan.borrower];
		const contract = await Contract.create({
			lenderId: lender.id,
			borrowerId: borrower.id,
			title: loan.title,
			...(loan.terms ? { terms: loan.terms } : {}),
			principalAmount: loan.amount,
			currency: "USD",
			status: loan.contractStatus,
		});

		await Transaction.create({
			contractId: contract.id,
			fromUserId: lender.id,
			toUserId: borrower.id,
			type: "credit",
			amount: loan.amount,
			currency: "USD",
			note: loan.title,
			status: loan.loanStatus,
			occurredAt: daysAgo(loan.daysAgo),
		});

		for (const repayment of loan.repayments ?? []) {
			await Transaction.create({
				contractId: contract.id,
				fromUserId: borrower.id,
				toUserId: lender.id,
				type: "repayment",
				amount: repayment.amount,
				currency: "USD",
				note: repayment.note,
				status: repayment.status,
				occurredAt: daysAgo(repayment.daysAgo),
			});
		}
	}
}

async function runSeedIfEmpty(): Promise<void> {
	const existing = await User.query().limit(1).get();
	if (existing.length > 0) return;

	const users = await seedDemoUsers();
	await seedDemoConnections(users);
	await seedDemoLoans(users);
}
