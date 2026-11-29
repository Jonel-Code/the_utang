import type {
	LedgerEntryType,
	LedgerHistoryEntry,
	LedgerUpdateRequest,
} from "#/components/shared/ledger.types.ts";
import { Contract, PeerConnection, Transaction, User } from "#/models/index.ts";
import type { TransactionRecord, UserRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import {
	consolidatePairTransactions,
	roundMoney,
	viewTypeForUser,
} from "./consolidation.ts";
import { otherUserIdInPair, peerService } from "./peer.service.ts";

export interface LedgerUserSummary {
	id: string;
	name: string;
	handle: string;
	avatarUrl: string | null;
}

export interface OpenLoanItem {
	transactionId: string;
	contractId: string | null;
	counterpartyId: string;
	counterpartyName: string;
	counterpartyHandle: string;
	/** From the active user's perspective ("credit" = they owe you, "borrow" = you owe them) */
	type: "credit" | "borrow";
	amount: number;
	paidAmount: number;
	pendingAmount: number;
	remainingAmount: number;
	projectedRemainingAmount: number;
	note: string;
	occurredAt: string;
}

export interface LedgerOverviewData {
	activeUser: LedgerUserSummary;
	/** Accepted peers only (never exposes global users or emails). */
	users: LedgerUserSummary[];
	/** Number of incoming pending peer requests awaiting this user's response. */
	pendingPeerRequestCount?: number;
	totalCredits: number;
	totalBorrowed: number;
	netBalance: number;
	pendingRequests: LedgerUpdateRequest[];
	history: LedgerHistoryEntry[];
	openLoans: OpenLoanItem[];
}

export interface CreateLedgerRequestInput {
	fromUserId: string;
	toUserId: string;
	type: LedgerEntryType;
	amount: number;
	note: string;
	contractId?: string | null;
}

export interface RecordPartialPaymentInput {
	transactionId: string;
	actorUserId: string;
	amount: number;
	note?: string;
}

function toIso(date: Date | string): string {
	return date instanceof Date
		? date.toISOString()
		: new Date(date).toISOString();
}

function toUserSummary(user: UserRecord): LedgerUserSummary {
	return {
		id: user.id,
		name: user.name,
		handle: user.handle,
		avatarUrl: user.avatarUrl,
	};
}

function getLenderAndBorrower(
	tx: Pick<TransactionRecord, "fromUserId" | "toUserId" | "type">,
): { lenderId: string; borrowerId: string } {
	if (tx.type === "credit") {
		return { lenderId: tx.fromUserId, borrowerId: tx.toUserId };
	}
	return { lenderId: tx.toUserId, borrowerId: tx.fromUserId };
}

async function syncContractSettlement(contractId: string): Promise<void> {
	const contract = await Contract.find(contractId);
	if (!contract) return;

	const contractTxns = await Transaction.forContract(contractId).get();
	const settledRepayments = contractTxns
		.filter(
			(tx) =>
				tx.type === "repayment" &&
				(tx.status === "settled" || tx.status === "confirmed"),
		)
		.reduce((sum, tx) => sum + Number(tx.amount), 0);

	if (
		roundMoney(settledRepayments) >=
		roundMoney(Number(contract.principalAmount))
	) {
		if (contract.status !== "settled") {
			await contract.update({ status: "settled" });
		}
		const parentLoan = contractTxns.find(
			(tx) =>
				(tx.type === "credit" || tx.type === "borrow") &&
				tx.status === "confirmed",
		);
		if (parentLoan) {
			await parentLoan.update({ status: "settled" });
		}
	}
}

export const ledgerService = {
	async getOverview(activeUserId: string): Promise<LedgerOverviewData> {
		const activeUserModel = await User.find(activeUserId);
		if (!activeUserModel) {
			throw new ServiceError("NOT_FOUND", "Account not found.");
		}
		const activeUserRecord = activeUserModel.toJSON();

		const [connectionModels, txModels] = await Promise.all([
			PeerConnection.forUser(activeUserRecord.id).get(),
			Transaction.forUser(activeUserRecord.id).latest("occurredAt").get(),
		]);

		const acceptedPeerIds = new Set<string>();
		let pendingPeerRequestCount = 0;

		for (const conn of connectionModels) {
			if (conn.status === "accepted") {
				acceptedPeerIds.add(otherUserIdInPair(conn, activeUserRecord.id));
			} else if (
				conn.status === "pending" &&
				conn.requestedById !== activeUserRecord.id
			) {
				pendingPeerRequestCount += 1;
			}
		}

		const txns = txModels.map((tx) => tx.toJSON());

		// Fetch only accepted peers + historical transaction counterparties (never full users table)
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

		const pendingRequests: LedgerUpdateRequest[] = [];
		const pairTxnsByCounterparty = new Map<string, TransactionRecord[]>();

		for (const tx of txns) {
			const isOutgoing = tx.fromUserId === activeUserRecord.id;
			const counterpartyId = isOutgoing ? tx.toUserId : tx.fromUserId;
			const counterparty = usersById.get(counterpartyId);
			const counterpartyName = counterparty?.name ?? "Unknown friend";
			const counterpartyHandle = counterparty?.handle;
			const viewType = viewTypeForUser(tx, activeUserRecord.id);
			const amount = roundMoney(Number(tx.amount));

			if (tx.status === "pending") {
				pendingRequests.push({
					id: tx.id,
					counterpartyName,
					counterpartyHandle,
					direction: isOutgoing ? "outgoing" : "incoming",
					type: viewType,
					amount,
					note: tx.note,
					createdAt: toIso(tx.occurredAt),
					status: "pending",
					contractId: tx.contractId,
				});
				// Also feed pending transactions into pair consolidation so open loans
				// show pending/unverified payments and projected remaining balances
				const pendingList = pairTxnsByCounterparty.get(counterpartyId) ?? [];
				pendingList.push(tx);
				pairTxnsByCounterparty.set(counterpartyId, pendingList);
				continue;
			}

			if (
				tx.status !== "confirmed" &&
				tx.status !== "settled" &&
				tx.status !== "disputed"
			) {
				// Declined / cancelled transactions are hidden from active notebook history
				continue;
			}

			const list = pairTxnsByCounterparty.get(counterpartyId) ?? [];
			list.push(tx);
			pairTxnsByCounterparty.set(counterpartyId, list);
		}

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
		openLoans.sort(
			(a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
		);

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
	},

	async createRequest(
		input: CreateLedgerRequestInput,
	): Promise<{ transaction: TransactionRecord; overview: LedgerOverviewData }> {
		const amount = roundMoney(Number(input.amount));
		const note = input.note.trim();

		if (!input.fromUserId || !input.toUserId) {
			throw new ServiceError("VALIDATION", "Both users are required.");
		}
		if (input.fromUserId === input.toUserId) {
			throw new ServiceError(
				"VALIDATION",
				"You cannot create a ledger entry with yourself.",
			);
		}
		if (!Number.isFinite(amount) || amount <= 0) {
			throw new ServiceError("VALIDATION", "Amount must be greater than zero.");
		}
		if (!note) {
			throw new ServiceError(
				"VALIDATION",
				"Add a short note so you both remember what this was for.",
			);
		}

		const [fromUser, toUser] = await Promise.all([
			User.find(input.fromUserId),
			User.find(input.toUserId),
		]);
		if (!fromUser || !toUser) {
			throw new ServiceError("NOT_FOUND", "Selected friend was not found.");
		}

		// Enforce explicit peer graph: only accepted (non-blocked) peers can create new slips
		await peerService.assertConnected(input.fromUserId, input.toUserId);

		let contractId: string | null = input.contractId ?? null;

		if ((input.type === "credit" || input.type === "borrow") && !contractId) {
			const { lenderId, borrowerId } = getLenderAndBorrower({
				fromUserId: input.fromUserId,
				toUserId: input.toUserId,
				type: input.type,
			});
			const contract = await Contract.create({
				lenderId,
				borrowerId,
				title: note.slice(0, 255),
				principalAmount: amount,
				currency: "USD",
				status: "draft",
			});
			contractId = contract.id;
		}

		const created = await Transaction.create({
			contractId,
			fromUserId: input.fromUserId,
			toUserId: input.toUserId,
			type: input.type,
			amount,
			currency: "USD",
			note,
			status: "pending",
			occurredAt: new Date(),
		});

		const overview = await this.getOverview(input.fromUserId);
		return { transaction: created.toJSON(), overview };
	},

	async approveRequest(
		transactionId: string,
		actorUserId: string,
	): Promise<{
		transaction: TransactionRecord;
		highlightEntryId: string;
		consolidatedAmount: number;
		overview: LedgerOverviewData;
	}> {
		const tx = await Transaction.find(transactionId);
		if (!tx) {
			throw new ServiceError("NOT_FOUND", "Ledger request not found.");
		}
		if (tx.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"This request has already been resolved.",
			);
		}
		if (tx.toUserId !== actorUserId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the recipient of a request can approve it.",
			);
		}

		// Prevent approving new loans across an active block while allowing repayments on existing debt
		if (
			tx.type !== "repayment" &&
			(await peerService.isBlockedBetween(tx.fromUserId, tx.toUserId))
		) {
			throw new ServiceError(
				"FORBIDDEN",
				"Cannot approve a new loan slip while a block is active between peers.",
			);
		}

		const nextStatus = tx.type === "repayment" ? "settled" : "confirmed";
		const updated = await tx.update({ status: nextStatus });

		let highlightEntryId = updated.id;

		if (tx.contractId) {
			if (tx.type === "repayment") {
				await syncContractSettlement(tx.contractId);
				const parentLoan = (
					await Transaction.forContract(tx.contractId).get()
				).find((row) => row.type === "credit" || row.type === "borrow");
				if (parentLoan) {
					highlightEntryId = parentLoan.id;
				}
			} else {
				const contract = await Contract.find(tx.contractId);
				if (contract && contract.status === "draft") {
					await contract.update({ status: "active" });
				}
			}
		}

		const overview = await this.getOverview(actorUserId);

		// If a standalone repayment was consolidated FIFO into an existing open loan,
		// highlight that loan so the user sees the updated row animate in the notebook.
		if (
			tx.type === "repayment" &&
			!overview.history.some((entry) => entry.id === highlightEntryId)
		) {
			const absorbedInto = overview.history.find((entry) =>
				entry.payments?.some(
					(p) => p.id === updated.id || p.id.startsWith(`${updated.id}-fifo-`),
				),
			);
			if (absorbedInto) {
				highlightEntryId = absorbedInto.id;
			}
		}

		const approvedHistoryEntry = overview.history.find(
			(entry) => entry.id === updated.id,
		);
		const consolidatedAmount = roundMoney(
			(approvedHistoryEntry?.payments ?? [])
				.filter((p) => p.kind === "offset" && p.status !== "pending")
				.reduce((sum, p) => sum + p.amount, 0),
		);

		return {
			transaction: updated.toJSON(),
			highlightEntryId,
			consolidatedAmount,
			overview,
		};
	},

	async declineRequest(
		transactionId: string,
		actorUserId: string,
	): Promise<{ transaction: TransactionRecord; overview: LedgerOverviewData }> {
		const tx = await Transaction.find(transactionId);
		if (!tx) {
			throw new ServiceError("NOT_FOUND", "Ledger request not found.");
		}
		if (tx.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"This request has already been resolved.",
			);
		}
		if (tx.toUserId !== actorUserId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the recipient of a request can decline it.",
			);
		}

		const updated = await tx.update({ status: "declined" });
		if (tx.contractId && tx.type !== "repayment") {
			const contract = await Contract.find(tx.contractId);
			if (contract && contract.status === "draft") {
				await contract.update({ status: "cancelled" });
			}
		}

		const overview = await this.getOverview(actorUserId);
		return { transaction: updated.toJSON(), overview };
	},

	async cancelRequest(
		transactionId: string,
		actorUserId: string,
	): Promise<{ transaction: TransactionRecord; overview: LedgerOverviewData }> {
		const tx = await Transaction.find(transactionId);
		if (!tx) {
			throw new ServiceError("NOT_FOUND", "Ledger request not found.");
		}
		if (tx.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"This request has already been resolved.",
			);
		}
		if (tx.fromUserId !== actorUserId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the sender of a request can cancel it.",
			);
		}

		const updated = await tx.update({ status: "cancelled" });
		if (tx.contractId && tx.type !== "repayment") {
			const contract = await Contract.find(tx.contractId);
			if (contract && contract.status === "draft") {
				await contract.update({ status: "cancelled" });
			}
		}

		const overview = await this.getOverview(actorUserId);
		return { transaction: updated.toJSON(), overview };
	},

	async recordPartialPayment(input: RecordPartialPaymentInput): Promise<{
		transaction: TransactionRecord;
		mode: "settled" | "pending_confirmation";
		highlightEntryId: string;
		overview: LedgerOverviewData;
	}> {
		const amount = roundMoney(Number(input.amount));
		if (!Number.isFinite(amount) || amount <= 0) {
			throw new ServiceError(
				"VALIDATION",
				"Payment amount must be greater than zero.",
			);
		}

		const parentTx = await Transaction.find(input.transactionId);
		if (!parentTx) {
			throw new ServiceError("NOT_FOUND", "Original ledger entry not found.");
		}
		if (parentTx.type !== "credit" && parentTx.type !== "borrow") {
			throw new ServiceError(
				"VALIDATION",
				"Payments can only be logged against a loan or borrow entry.",
			);
		}
		if (parentTx.status !== "confirmed") {
			throw new ServiceError(
				"CONFLICT",
				"This entry is already settled or not yet confirmed.",
			);
		}

		const { lenderId, borrowerId } = getLenderAndBorrower(parentTx);
		if (input.actorUserId !== lenderId && input.actorUserId !== borrowerId) {
			throw new ServiceError(
				"FORBIDDEN",
				"You are not a participant in this ledger entry.",
			);
		}

		let contractId = parentTx.contractId;
		if (!contractId) {
			const contract = await Contract.create({
				lenderId,
				borrowerId,
				title: parentTx.note || "Shared expense",
				principalAmount: Number(parentTx.amount),
				currency: parentTx.currency,
				status: "active",
			});
			contractId = contract.id;
			await parentTx.update({ contractId });
		}

		// When the lender records receiving money, settle immediately.
		// When the borrower logs paying back, send a pending receipt for the lender to confirm.
		const actorIsLender = input.actorUserId === lenderId;

		// Existing confirmed loans remain settleable by the lender even if blocked or unfriended,
		// so blocking cannot erase owed balances. However, a blocked borrower cannot send new
		// pending repayment notifications.
		if (
			!actorIsLender &&
			(await peerService.isBlockedBetween(lenderId, borrowerId))
		) {
			throw new ServiceError(
				"FORBIDDEN",
				"Cannot send a pending repayment request while a block is active between peers.",
			);
		}

		const repaymentStatus = actorIsLender ? "settled" : "pending";

		const created = await Transaction.create({
			contractId,
			fromUserId: borrowerId,
			toUserId: lenderId,
			type: "repayment",
			amount,
			currency: parentTx.currency,
			note: input.note?.trim() || "Partial payment",
			status: repaymentStatus,
			occurredAt: new Date(),
		});

		if (actorIsLender) {
			await syncContractSettlement(contractId);
		}

		const overview = await this.getOverview(input.actorUserId);
		return {
			transaction: created.toJSON(),
			mode: actorIsLender ? "settled" : "pending_confirmation",
			highlightEntryId: parentTx.id,
			overview,
		};
	},
};
