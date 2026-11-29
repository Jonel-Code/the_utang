import { Contract, PeerConnection, Transaction, User } from "#/models/index.ts";
import { hashPassword } from "./auth/crypto.ts";
import { canonicalPair } from "./services/peer.helpers.ts";

export const DEMO_USER_PASSWORD = "password123";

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

async function runSeedIfEmpty(): Promise<void> {
	const existing = await User.query().limit(1).get();
	if (existing.length > 0) return;

	const passwordHash = await hashPassword(DEMO_USER_PASSWORD);

	const [alex, maya, devon, elena, samir, noah] = await Promise.all([
		User.create({
			name: "Alex Rivera",
			handle: "alex",
			email: "alex@peerborrow.local",
			emailVerified: true,
			passwordHash,
		}),
		User.create({
			name: "Maya Lin",
			handle: "maya",
			email: "maya@peerborrow.local",
			emailVerified: true,
			passwordHash,
		}),
		User.create({
			name: "Devon Brooks",
			handle: "devon",
			email: "devon@peerborrow.local",
			emailVerified: true,
			passwordHash,
		}),
		User.create({
			name: "Elena Cruz",
			handle: "elena",
			email: "elena@peerborrow.local",
			emailVerified: true,
			passwordHash,
		}),
		User.create({
			name: "Samir Patel",
			handle: "samir",
			email: "samir@peerborrow.local",
			emailVerified: true,
			passwordHash,
		}),
		User.create({
			name: "Noah Kim",
			handle: "noah",
			email: "noah@peerborrow.local",
			emailVerified: true,
			passwordHash,
		}),
	]);

	// Connect Alex with all seeded friends so demo ledger workflows work out of the box
	await Promise.all(
		[maya, devon, elena, samir, noah].map((friend) => {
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

	const now = Date.now();
	const daysAgo = (days: number, hours = 0) =>
		new Date(now - (days * 24 + hours) * 60 * 60 * 1000);

	// 1. Alex lent Maya $100 for Weekend cabin split, with $25 + $50 already paid back ($25 left)
	const cabinContract = await Contract.create({
		lenderId: alex.id,
		borrowerId: maya.id,
		title: "Weekend cabin split",
		terms: "Pay back whenever convenient",
		principalAmount: 100,
		currency: "USD",
		status: "active",
	});

	await Transaction.create({
		contractId: cabinContract.id,
		fromUserId: alex.id,
		toUserId: maya.id,
		type: "credit",
		amount: 100,
		currency: "USD",
		note: "Weekend cabin split",
		status: "confirmed",
		occurredAt: daysAgo(5, 3),
	});

	await Transaction.create({
		contractId: cabinContract.id,
		fromUserId: maya.id,
		toUserId: alex.id,
		type: "repayment",
		amount: 25,
		currency: "USD",
		note: "Coffee & pastries",
		status: "settled",
		occurredAt: daysAgo(4, 1),
	});

	await Transaction.create({
		contractId: cabinContract.id,
		fromUserId: maya.id,
		toUserId: alex.id,
		type: "repayment",
		amount: 50,
		currency: "USD",
		note: "Sent via transfer",
		status: "settled",
		occurredAt: daysAgo(2, 4),
	});

	// 2. Alex lent Devon $85 for Board game night (open, with a pending $25 repayment below)
	const boardGameContract = await Contract.create({
		lenderId: alex.id,
		borrowerId: devon.id,
		title: "Board game night & snacks",
		principalAmount: 85,
		currency: "USD",
		status: "active",
	});

	await Transaction.create({
		contractId: boardGameContract.id,
		fromUserId: alex.id,
		toUserId: devon.id,
		type: "credit",
		amount: 85,
		currency: "USD",
		note: "Board game night & snacks",
		status: "confirmed",
		occurredAt: daysAgo(6, 2),
	});

	// 3. Settled concert tickets ($60 lent to Devon, fully paid back)
	const concertContract = await Contract.create({
		lenderId: alex.id,
		borrowerId: devon.id,
		title: "Concert tickets",
		principalAmount: 60,
		currency: "USD",
		status: "settled",
	});

	await Transaction.create({
		contractId: concertContract.id,
		fromUserId: alex.id,
		toUserId: devon.id,
		type: "credit",
		amount: 60,
		currency: "USD",
		note: "Concert tickets",
		status: "settled",
		occurredAt: daysAgo(9, 5),
	});

	await Transaction.create({
		contractId: concertContract.id,
		fromUserId: devon.id,
		toUserId: alex.id,
		type: "repayment",
		amount: 60,
		currency: "USD",
		note: "Paid in full",
		status: "settled",
		occurredAt: daysAgo(3, 2),
	});

	// 4. Alex lent Elena $65 for Road trip gas & snacks
	const roadTripContract = await Contract.create({
		lenderId: alex.id,
		borrowerId: elena.id,
		title: "Road trip gas & snacks",
		principalAmount: 65,
		currency: "USD",
		status: "active",
	});

	await Transaction.create({
		contractId: roadTripContract.id,
		fromUserId: alex.id,
		toUserId: elena.id,
		type: "credit",
		amount: 65,
		currency: "USD",
		note: "Road trip gas & snacks",
		status: "confirmed",
		occurredAt: daysAgo(8, 1),
	});

	// 5. Samir covered $38.50 for Alex (Pizza & drinks)
	const pizzaContract = await Contract.create({
		lenderId: samir.id,
		borrowerId: alex.id,
		title: "Pizza & drinks",
		principalAmount: 38.5,
		currency: "USD",
		status: "active",
	});

	await Transaction.create({
		contractId: pizzaContract.id,
		fromUserId: samir.id,
		toUserId: alex.id,
		type: "credit",
		amount: 38.5,
		currency: "USD",
		note: "Pizza & drinks",
		status: "confirmed",
		occurredAt: daysAgo(4, 6),
	});

	// 6. Noah covered $22 for Alex (Matcha & croissants)
	const matchaContract = await Contract.create({
		lenderId: noah.id,
		borrowerId: alex.id,
		title: "Matcha & croissants",
		principalAmount: 22,
		currency: "USD",
		status: "active",
	});

	await Transaction.create({
		contractId: matchaContract.id,
		fromUserId: noah.id,
		toUserId: alex.id,
		type: "credit",
		amount: 22,
		currency: "USD",
		note: "Matcha & croissants",
		status: "confirmed",
		occurredAt: daysAgo(7, 2),
	});

	// 7. Pending incoming request: Maya covered $45 for Alex (Ramen & boba night)
	const ramenContract = await Contract.create({
		lenderId: maya.id,
		borrowerId: alex.id,
		title: "Ramen & boba night",
		principalAmount: 45,
		currency: "USD",
		status: "draft",
	});

	await Transaction.create({
		contractId: ramenContract.id,
		fromUserId: maya.id,
		toUserId: alex.id,
		type: "credit",
		amount: 45,
		currency: "USD",
		note: "Ramen & boba night",
		status: "pending",
		occurredAt: daysAgo(0, 2),
	});

	// 8. Pending incoming repayment: Devon paid Alex back $25 toward Board game night
	await Transaction.create({
		contractId: boardGameContract.id,
		fromUserId: devon.id,
		toUserId: alex.id,
		type: "repayment",
		amount: 25,
		currency: "USD",
		note: "Board game night — first chunk",
		status: "pending",
		occurredAt: daysAgo(0, 4),
	});

	// 9. Pending outgoing request: Alex covered $32.50 for Elena (Parking & tolls)
	const tollsContract = await Contract.create({
		lenderId: alex.id,
		borrowerId: elena.id,
		title: "Parking & tolls split",
		principalAmount: 32.5,
		currency: "USD",
		status: "draft",
	});

	await Transaction.create({
		contractId: tollsContract.id,
		fromUserId: alex.id,
		toUserId: elena.id,
		type: "credit",
		amount: 32.5,
		currency: "USD",
		note: "Parking & tolls split",
		status: "pending",
		occurredAt: daysAgo(0, 7),
	});
}
