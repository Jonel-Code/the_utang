import { canonicalPair } from "#/server/services/peer.helpers.ts";
import type {
	TryConnection,
	TryContract,
	TryInvite,
	TryModeState,
	TryTransaction,
	TryUser,
} from "./types.ts";

export const DEMO_ACTIVE_USER_ID = "try-user-alex";

interface SeedUserFixture {
	id: string;
	name: string;
	handle: string;
}

const SEED_USERS: readonly SeedUserFixture[] = [
	{ id: "try-user-alex", name: "Alex Rivera", handle: "alex" },
	{ id: "try-user-maya", name: "Maya Lin", handle: "maya" },
	{ id: "try-user-devon", name: "Devon Brooks", handle: "devon" },
	{ id: "try-user-elena", name: "Elena Cruz", handle: "elena" },
	{ id: "try-user-samir", name: "Samir Patel", handle: "samir" },
	{ id: "try-user-noah", name: "Noah Kim", handle: "noah" },
	{ id: "try-user-casey", name: "Casey Morgan", handle: "casey" },
	{ id: "try-user-jordan", name: "Jordan Lee", handle: "jordan" },
	{ id: "try-user-priya", name: "Priya Nair", handle: "priya" },
	{ id: "try-user-mateo", name: "Mateo Silva", handle: "mateo" },
];

export function createInitialTryModeState(nowMs = Date.now()): TryModeState {
	const isoAgo = (days: number, hours = 0) =>
		new Date(nowMs - (days * 24 + hours) * 60 * 60 * 1000).toISOString();
	const isoAhead = (days: number) =>
		new Date(nowMs + days * 24 * 60 * 60 * 1000).toISOString();

	const users: TryUser[] = SEED_USERS.map((u, idx) => ({
		id: u.id,
		name: u.name,
		handle: u.handle,
		avatarUrl: null,
		createdAt: isoAgo(30 - idx),
	}));

	const makeConn = (
		id: string,
		a: string,
		b: string,
		requestedById: string,
		status: TryConnection["status"],
		daysAgo: number,
	): TryConnection => {
		const { userLowId, userHighId } = canonicalPair(a, b);
		const ts = isoAgo(daysAgo);
		return {
			id,
			userLowId,
			userHighId,
			requestedById,
			status,
			blockedById: null,
			nicknameByLow: null,
			nicknameByHigh: null,
			createdAt: ts,
			updatedAt: ts,
		};
	};

	const connections: TryConnection[] = [
		makeConn(
			"try-conn-alex-maya",
			"try-user-alex",
			"try-user-maya",
			"try-user-alex",
			"accepted",
			20,
		),
		makeConn(
			"try-conn-alex-devon",
			"try-user-alex",
			"try-user-devon",
			"try-user-alex",
			"accepted",
			18,
		),
		makeConn(
			"try-conn-alex-elena",
			"try-user-alex",
			"try-user-elena",
			"try-user-alex",
			"accepted",
			16,
		),
		makeConn(
			"try-conn-alex-samir",
			"try-user-alex",
			"try-user-samir",
			"try-user-alex",
			"accepted",
			14,
		),
		makeConn(
			"try-conn-alex-noah",
			"try-user-alex",
			"try-user-noah",
			"try-user-alex",
			"accepted",
			12,
		),
		// Incoming peer request to Alex so the Peers badge and request card are immediately testable
		makeConn(
			"try-conn-casey-alex",
			"try-user-casey",
			"try-user-alex",
			"try-user-casey",
			"pending",
			1,
		),
	];

	const contracts: TryContract[] = [
		{
			id: "try-contract-cabin",
			lenderId: "try-user-alex",
			borrowerId: "try-user-maya",
			title: "Weekend cabin split",
			terms: "Pay back whenever convenient",
			principalAmount: 100,
			currency: "USD",
			status: "active",
			createdAt: isoAgo(5, 3),
			updatedAt: isoAgo(2, 4),
		},
		{
			id: "try-contract-games",
			lenderId: "try-user-alex",
			borrowerId: "try-user-devon",
			title: "Board game night & snacks",
			terms: null,
			principalAmount: 85,
			currency: "USD",
			status: "active",
			createdAt: isoAgo(6, 2),
			updatedAt: isoAgo(0, 4),
		},
		{
			id: "try-contract-concert",
			lenderId: "try-user-alex",
			borrowerId: "try-user-devon",
			title: "Concert tickets",
			terms: null,
			principalAmount: 60,
			currency: "USD",
			status: "settled",
			createdAt: isoAgo(9, 5),
			updatedAt: isoAgo(3, 2),
		},
		{
			id: "try-contract-roadtrip",
			lenderId: "try-user-alex",
			borrowerId: "try-user-elena",
			title: "Road trip gas & snacks",
			terms: null,
			principalAmount: 65,
			currency: "USD",
			status: "active",
			createdAt: isoAgo(8, 1),
			updatedAt: isoAgo(8, 1),
		},
		{
			id: "try-contract-pizza",
			lenderId: "try-user-samir",
			borrowerId: "try-user-alex",
			title: "Pizza & drinks",
			terms: null,
			principalAmount: 38.5,
			currency: "USD",
			status: "active",
			createdAt: isoAgo(4, 6),
			updatedAt: isoAgo(4, 6),
		},
		{
			id: "try-contract-matcha",
			lenderId: "try-user-noah",
			borrowerId: "try-user-alex",
			title: "Matcha & croissants",
			terms: null,
			principalAmount: 22,
			currency: "USD",
			status: "active",
			createdAt: isoAgo(7, 2),
			updatedAt: isoAgo(7, 2),
		},
		{
			id: "try-contract-ramen",
			lenderId: "try-user-maya",
			borrowerId: "try-user-alex",
			title: "Ramen & boba night",
			terms: null,
			principalAmount: 45,
			currency: "USD",
			status: "draft",
			createdAt: isoAgo(0, 2),
			updatedAt: isoAgo(0, 2),
		},
		{
			id: "try-contract-parking",
			lenderId: "try-user-alex",
			borrowerId: "try-user-elena",
			title: "Parking & tolls split",
			terms: null,
			principalAmount: 32.5,
			currency: "USD",
			status: "draft",
			createdAt: isoAgo(0, 7),
			updatedAt: isoAgo(0, 7),
		},
	];

	const makeTx = (
		id: string,
		contractId: string | null,
		fromUserId: string,
		toUserId: string,
		type: TryTransaction["type"],
		amount: number,
		note: string,
		status: TryTransaction["status"],
		days: number,
		hours = 0,
	): TryTransaction => {
		const ts = isoAgo(days, hours);
		return {
			id,
			contractId,
			fromUserId,
			toUserId,
			type,
			amount,
			currency: "USD",
			note,
			status,
			occurredAt: ts,
			createdAt: ts,
			updatedAt: ts,
		};
	};

	const transactions: TryTransaction[] = [
		// Weekend cabin split + 2 settled repayments
		makeTx(
			"try-tx-cabin-loan",
			"try-contract-cabin",
			"try-user-alex",
			"try-user-maya",
			"credit",
			100,
			"Weekend cabin split",
			"confirmed",
			5,
			3,
		),
		makeTx(
			"try-tx-cabin-rep-1",
			"try-contract-cabin",
			"try-user-maya",
			"try-user-alex",
			"repayment",
			25,
			"Coffee & pastries",
			"settled",
			4,
			1,
		),
		makeTx(
			"try-tx-cabin-rep-2",
			"try-contract-cabin",
			"try-user-maya",
			"try-user-alex",
			"repayment",
			50,
			"Sent via transfer",
			"settled",
			2,
			4,
		),
		// Board game night + 1 pending repayment from Devon
		makeTx(
			"try-tx-games-loan",
			"try-contract-games",
			"try-user-alex",
			"try-user-devon",
			"credit",
			85,
			"Board game night & snacks",
			"confirmed",
			6,
			2,
		),
		makeTx(
			"try-tx-games-rep-1",
			"try-contract-games",
			"try-user-devon",
			"try-user-alex",
			"repayment",
			25,
			"Board game night — first chunk",
			"pending",
			0,
			4,
		),
		// Concert tickets (settled)
		makeTx(
			"try-tx-concert-loan",
			"try-contract-concert",
			"try-user-alex",
			"try-user-devon",
			"credit",
			60,
			"Concert tickets",
			"settled",
			9,
			5,
		),
		makeTx(
			"try-tx-concert-rep-1",
			"try-contract-concert",
			"try-user-devon",
			"try-user-alex",
			"repayment",
			60,
			"Paid in full",
			"settled",
			3,
			2,
		),
		// Road trip gas & snacks
		makeTx(
			"try-tx-roadtrip-loan",
			"try-contract-roadtrip",
			"try-user-alex",
			"try-user-elena",
			"credit",
			65,
			"Road trip gas & snacks",
			"confirmed",
			8,
			1,
		),
		// Pizza & drinks (Samir lent Alex)
		makeTx(
			"try-tx-pizza-loan",
			"try-contract-pizza",
			"try-user-samir",
			"try-user-alex",
			"credit",
			38.5,
			"Pizza & drinks",
			"confirmed",
			4,
			6,
		),
		// Matcha & croissants (Noah lent Alex)
		makeTx(
			"try-tx-matcha-loan",
			"try-contract-matcha",
			"try-user-noah",
			"try-user-alex",
			"credit",
			22,
			"Matcha & croissants",
			"confirmed",
			7,
			2,
		),
		// Incoming pending slip from Maya (Ramen & boba night)
		makeTx(
			"try-tx-ramen-pending",
			"try-contract-ramen",
			"try-user-maya",
			"try-user-alex",
			"credit",
			45,
			"Ramen & boba night",
			"pending",
			0,
			2,
		),
		// Outgoing pending slip to Elena (Parking & tolls split)
		makeTx(
			"try-tx-parking-pending",
			"try-contract-parking",
			"try-user-alex",
			"try-user-elena",
			"credit",
			32.5,
			"Parking & tolls split",
			"pending",
			0,
			7,
		),
	];

	const invites: TryInvite[] = [
		{
			id: "try-invite-cabin",
			inviterId: "try-user-alex",
			token: "demo-cabin-invite",
			inviteeEmail: null,
			inviteeLabel: "Jordan from cabin trip",
			status: "pending",
			acceptedByUserId: null,
			expiresAt: isoAhead(7),
			createdAt: isoAgo(1),
			updatedAt: isoAgo(1),
		},
	];

	return {
		version: 1,
		activeUserId: DEMO_ACTIVE_USER_ID,
		users,
		connections,
		contracts,
		transactions,
		invites,
	};
}
