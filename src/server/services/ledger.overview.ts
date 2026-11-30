import type {
	LedgerHistoryEntry,
	LedgerUpdateRequest,
} from "#/domain/ledger.types.ts";
import { PeerConnection, Transaction, User } from "#/models/index.ts";
import type { TransactionRecord, UserRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import {
	consolidatePairTransactions,
	roundMoney,
	viewTypeForUser,
} from "./consolidation.ts";
import type { LedgerOverviewData, OpenLoanItem } from "./ledger.types.ts";
import { otherUserIdInPair } from "./peer.helpers.ts";
import { toIso, toMoney, toUserSummary } from "./shared.ts";

function collectPeerState(
	connectionModels: PeerConnection[],
	activeUserId: string,
) {
	const acceptedPeerIds = new Set<string>();
	let pendingPeerRequestCount = 0;

	for (const conn of connectionModels) {
		if (conn.status === "accepted") {
			acceptedPeerIds.add(otherUserIdInPair(conn, activeUserId));
		} else if (
			conn.status === "pending" &&
			conn.requestedById !== activeUserId
		) {
			pendingPeerRequestCount += 1;
		}
	}

	return { acceptedPeerIds, pendingPeerRequestCount };
}

async function loadRelatedUsers(
	activeUserRecord: UserRecord,
	acceptedPeerIds: ReadonlySet<string>,
	txns: readonly TransactionRecord[],
) {
	// Fetch only accepted peers + historical transaction counterparties (never full users table).
	const neededUserIds = new Set<string>(acceptedPeerIds);
	for (const tx of txns) {
		const counterpartyId =
			tx.fromUserId === activeUserRecord.id ? tx.toUserId : tx.fromUserId;
		neededUserIds.add(counterpartyId);
	}

	const relatedUsers =
		neededUserIds.size > 0
			? (
					await User.whereIn("id", Array.from(neededUserIds))
						.orderBy("createdAt", "asc")
						.get()
				).map((u) => u.toJSON())
			: [];

	const usersById = new Map<string, UserRecord>([
		[activeUserRecord.id, activeUserRecord],
		...relatedUsers.map((u): [string, UserRecord] => [u.id, u]),
	]);

	const acceptedPeers = relatedUsers
		.filter((u) => acceptedPeerIds.has(u.id))
		.map(toUserSummary);

	return { usersById, acceptedPeers };
}

function bucketTransactionsByCounterparty(
	activeUserId: string,
	txns: readonly TransactionRecord[],
	usersById: ReadonlyMap<string, UserRecord>,
) {
	const pendingRequests: LedgerUpdateRequest[] = [];
	const pairTxnsByCounterparty = new Map<string, TransactionRecord[]>();

	const appendToPair = (counterpartyId: string, tx: TransactionRecord) => {
		const list = pairTxnsByCounterparty.get(counterpartyId) ?? [];
		list.push(tx);
		pairTxnsByCounterparty.set(counterpartyId, list);
	};

	for (const tx of txns) {
		const isOutgoing = tx.fromUserId === activeUserId;
		const counterpartyId = isOutgoing ? tx.toUserId : tx.fromUserId;

		if (tx.status === "pending") {
			const counterparty = usersById.get(counterpartyId);
			pendingRequests.push({
				id: tx.id,
				counterpartyName: counterparty?.name ?? "Unknown friend",
				counterpartyHandle: counterparty?.handle,
				direction: isOutgoing ? "outgoing" : "incoming",
				type: viewTypeForUser(tx, activeUserId),
				amount: toMoney(tx.amount),
				note: tx.note,
				createdAt: toIso(tx.occurredAt),
				status: "pending",
				contractId: tx.contractId,
			});
			// Also feed pending transactions into pair consolidation so open loans
			// display pending/unverified payments and projected remaining balances.
			appendToPair(counterpartyId, tx);
			continue;
		}

		// Declined / cancelled transactions are excluded from active notebook history.
		if (
			tx.status === "confirmed" ||
			tx.status === "settled" ||
			tx.status === "disputed"
		) {
			appendToPair(counterpartyId, tx);
		}
	}

	return { pendingRequests, pairTxnsByCounterparty };
}

export async function getLedgerOverview(
	activeUserId: string,
): Promise<LedgerOverviewData> {
	const activeUserModel = await User.find(activeUserId);
	if (!activeUserModel) {
		throw new ServiceError("NOT_FOUND", "Account not found.");
	}
	const activeUserRecord = activeUserModel.toJSON();

	const [connectionModels, txModels] = await Promise.all([
		PeerConnection.forUser(activeUserRecord.id).get(),
		Transaction.forUser(activeUserRecord.id).latest("occurredAt").get(),
	]);

	const { acceptedPeerIds, pendingPeerRequestCount } = collectPeerState(
		connectionModels,
		activeUserRecord.id,
	);
	const txns = txModels.map((tx) => tx.toJSON());
	const { usersById, acceptedPeers } = await loadRelatedUsers(
		activeUserRecord,
		acceptedPeerIds,
		txns,
	);
	const { pendingRequests, pairTxnsByCounterparty } =
		bucketTransactionsByCounterparty(activeUserRecord.id, txns, usersById);

	const history: LedgerHistoryEntry[] = [];
	const openLoans: OpenLoanItem[] = [];
	let totalCredits = 0;
	let totalBorrowed = 0;

	for (const [counterpartyId, pairTxns] of pairTxnsByCounterparty) {
		const counterparty = usersById.get(counterpartyId);
		const consolidated = consolidatePairTransactions(
			activeUserRecord.id,
			{
				id: counterpartyId,
				name: counterparty?.name ?? "Unknown friend",
				handle: counterparty?.handle,
			},
			pairTxns,
		);

		totalCredits = roundMoney(totalCredits + consolidated.totalCredits);
		totalBorrowed = roundMoney(totalBorrowed + consolidated.totalBorrowed);
		history.push(...consolidated.history);
		openLoans.push(...consolidated.openLoans);
	}

	history.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
	openLoans.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

	return {
		activeUser: toUserSummary(activeUserRecord),
		users: acceptedPeers,
		pendingPeerRequestCount,
		totalCredits,
		totalBorrowed,
		netBalance: roundMoney(totalCredits - totalBorrowed),
		pendingRequests,
		history,
		openLoans,
	};
}
