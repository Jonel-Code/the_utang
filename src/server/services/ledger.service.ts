import type {
	LedgerEntryStatus,
	LedgerEntryType,
	LedgerHistoryEntry,
	LedgerPartialPayment,
	LedgerUpdateRequest,
} from "#/components/shared/ledger.types.ts";
import { Contract, Transaction, User } from "#/models/index.ts";
import type { TransactionRecord, UserRecord } from "#/orm/index.ts";
import { ServiceError } from "../errors.ts";
import { ensureSeeded } from "../seed.ts";

export interface LedgerUserSummary {
	id: string;
	name: string;
	handle: string;
	email: string;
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
	remainingAmount: number;
	note: string;
	occurredAt: string;
}

export interface LedgerOverviewData {
	activeUser: LedgerUserSummary;
	users: LedgerUserSummary[];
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

function roundMoney(value: number): number {
	return Math.round(value * 100) / 100;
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
		email: user.email,
		avatarUrl: user.avatarUrl,
	};
}

function viewTypeForUser(
	tx: Pick<TransactionRecord, "fromUserId" | "toUserId" | "type">,
	viewerId: string,
): LedgerEntryType {
	if (tx.fromUserId === viewerId) {
		return tx.type;
	}
	if (tx.type === "credit") return "borrow";
	if (tx.type === "borrow") return "credit";
	return "repayment";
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
	async getOverview(requestedUserId?: string): Promise<LedgerOverviewData> {
		await ensureSeeded();

		const allUsers = (await User.query().orderBy("createdAt", "asc").get()).map(
			(u) => u.toJSON(),
		);
		if (allUsers.length === 0) {
			throw new ServiceError("NOT_FOUND", "No users exist in the database.");
		}

		const activeUserRecord =
			(requestedUserId
				? allUsers.find((u) => u.id === requestedUserId)
				: undefined) ??
			allUsers.find((u) => u.handle === "alex") ??
			allUsers[0];

		const usersById = new Map(allUsers.map((u) => [u.id, u]));
		const txModels = await Transaction.forUser(activeUserRecord.id)
			.latest("occurredAt")
			.get();
		const txns = txModels.map((tx) => tx.toJSON());

		// Group confirmed/settled repayments by contractId so loans display payment progress
		const repaymentsByContract = new Map<string, TransactionRecord[]>();
		for (const tx of txns) {
			if (
				tx.type === "repayment" &&
				tx.contractId &&
				(tx.status === "settled" || tx.status === "confirmed")
			) {
				const list = repaymentsByContract.get(tx.contractId) ?? [];
				list.push(tx);
				repaymentsByContract.set(tx.contractId, list);
			}
		}

		// Track which contracts have a visible parent loan entry
		const contractHasLoanEntry = new Set<string>();
		for (const tx of txns) {
			if (
				tx.contractId &&
				(tx.type === "credit" || tx.type === "borrow") &&
				(tx.status === "confirmed" ||
					tx.status === "settled" ||
					tx.status === "disputed")
			) {
				contractHasLoanEntry.add(tx.contractId);
			}
		}

		const pendingRequests: LedgerUpdateRequest[] = [];
		const history: LedgerHistoryEntry[] = [];
		const openLoans: OpenLoanItem[] = [];

		let totalCredits = 0;
		let totalBorrowed = 0;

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
				});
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

			// Repayments linked to a visible parent loan live inside that loan's `payments[]`
			if (
				tx.type === "repayment" &&
				tx.contractId &&
				contractHasLoanEntry.has(tx.contractId)
			) {
				continue;
			}

			if (viewType === "credit" || viewType === "borrow") {
				const linkedRepayments = tx.contractId
					? (repaymentsByContract.get(tx.contractId) ?? [])
					: [];

				const payments: LedgerPartialPayment[] = [...linkedRepayments]
					.sort(
						(a, b) =>
							new Date(a.occurredAt).getTime() -
							new Date(b.occurredAt).getTime(),
					)
					.map((rep) => ({
						id: rep.id,
						amount: roundMoney(Number(rep.amount)),
						paidAt: toIso(rep.occurredAt),
						note: rep.note || undefined,
					}));

				const paidAmount = roundMoney(
					payments.reduce((sum, p) => sum + p.amount, 0),
				);
				const remainingAmount =
					tx.status === "settled"
						? 0
						: roundMoney(Math.max(0, amount - paidAmount));

				const effectiveStatus: LedgerEntryStatus =
					tx.status === "disputed"
						? "disputed"
						: remainingAmount === 0
							? "settled"
							: "confirmed";

				if (effectiveStatus !== "settled") {
					if (viewType === "credit") {
						totalCredits = roundMoney(totalCredits + remainingAmount);
					} else {
						totalBorrowed = roundMoney(totalBorrowed + remainingAmount);
					}

					openLoans.push({
						transactionId: tx.id,
						contractId: tx.contractId,
						counterpartyId,
						counterpartyName,
						counterpartyHandle: counterpartyHandle ?? "",
						type: viewType,
						amount,
						paidAmount,
						remainingAmount,
						note: tx.note,
						occurredAt: toIso(tx.occurredAt),
					});
				}

				history.push({
					id: tx.id,
					counterpartyName,
					counterpartyHandle,
					type: viewType,
					amount,
					note: tx.note,
					occurredAt: toIso(tx.occurredAt),
					status: effectiveStatus,
					...(payments.length > 0 ? { payments } : {}),
				});
				continue;
			}

			// Standalone repayment (not linked to a contract)
			if (isOutgoing) {
				totalBorrowed = roundMoney(Math.max(0, totalBorrowed - amount));
			} else {
				totalCredits = roundMoney(Math.max(0, totalCredits - amount));
			}

			history.push({
				id: tx.id,
				counterpartyName,
				counterpartyHandle,
				type: "repayment",
				amount,
				note: tx.note,
				occurredAt: toIso(tx.occurredAt),
				status: tx.status === "disputed" ? "disputed" : "settled",
			});
		}

		return {
			activeUser: toUserSummary(activeUserRecord),
			users: allUsers.map(toUserSummary),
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
	): Promise<{ transaction: TransactionRecord }> {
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

		return { transaction: created.toJSON() };
	},

	async approveRequest(
		transactionId: string,
		actorUserId: string,
	): Promise<{ transaction: TransactionRecord; highlightEntryId: string }> {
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

		return {
			transaction: updated.toJSON(),
			highlightEntryId,
		};
	},

	async declineRequest(
		transactionId: string,
		actorUserId: string,
	): Promise<{ transaction: TransactionRecord }> {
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

		return { transaction: updated.toJSON() };
	},

	async cancelRequest(
		transactionId: string,
		actorUserId: string,
	): Promise<{ transaction: TransactionRecord }> {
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

		return { transaction: updated.toJSON() };
	},

	async recordPartialPayment(input: RecordPartialPaymentInput): Promise<{
		transaction: TransactionRecord;
		mode: "settled" | "pending_confirmation";
		highlightEntryId: string;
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

		return {
			transaction: created.toJSON(),
			mode: actorIsLender ? "settled" : "pending_confirmation",
			highlightEntryId: parentTx.id,
		};
	},
};
