import type {
	ApproveRequestResult,
	CreateEntryInput,
	CreateRequestResult,
	LedgerScreenGateway,
	MutationOverviewResult,
	RecordPaymentInput,
	RecordPaymentResult,
	RequestActionInput,
} from "#/components/app/ledgerScreen.gateway.ts";
import type { PeerManagerGateway } from "#/components/peers/peerManager.gateway.ts";
import type {
	LedgerHistoryEntry,
	LedgerUpdateRequest,
} from "#/domain/ledger.types.ts";
import {
	matchesPaymentSource,
	roundMoney,
	toIso,
	toMoney,
} from "#/domain/money.ts";
import type { PeerConnectionRecord } from "#/orm/schema.ts";
import { ServiceError } from "#/server/errors.ts";
import {
	consolidatePairTransactions,
	viewTypeForUser,
} from "#/server/services/consolidation.ts";
import type {
	LedgerOverviewData,
	OpenLoanItem,
} from "#/server/services/ledger.types.ts";
import {
	assertInviteAcceptable,
	canonicalPair,
	computeEffectiveInviteStatus,
	getPeerNicknameForViewer,
	otherUserIdInPair,
	resolvePeerSearchRelationship,
	resolveSendRequestTransition,
} from "#/server/services/peer.helpers.ts";
import type {
	AcceptedPeerItem,
	AcceptPeerInviteResult,
	BlockedPeerItem,
	BlockPeerResult,
	CreatedPeerInviteResult,
	CreatePeerInviteInput,
	PeerInviteItem,
	PeerInvitePreview,
	PeerOverviewData,
	PeerRequestItem,
	PeerSearchResult,
	SendPeerRequestResult,
	UpdatePeerNicknameResult,
} from "#/server/services/peer.types.ts";
import { createInitialTryModeState } from "./seed.ts";
import type {
	TryConnection,
	TryInvite,
	TryModeState,
	TryTransaction,
	TryUser,
} from "./types.ts";

export const TRY_MODE_STORAGE_KEY = "peer-borrow-try-mode-v1";
const DEFAULT_BROWSER_LATENCY_MS = 90;

export interface TryModeBackendOptions {
	storageKey?: string | null;
	latencyMs?: number;
	initialState?: TryModeState;
}

function makeId(prefix: string): string {
	if (
		typeof crypto !== "undefined" &&
		typeof crypto.randomUUID === "function"
	) {
		return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
	}
	return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function makeToken(): string {
	if (
		typeof crypto !== "undefined" &&
		typeof crypto.getRandomValues === "function"
	) {
		const bytes = new Uint8Array(12);
		crypto.getRandomValues(bytes);
		return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
	}
	return `try-${Math.random().toString(36).slice(2, 14)}`;
}

function normalizeHandle(raw: string): string {
	return raw.trim().replace(/^@+/, "").toLowerCase();
}

function toUserSummary(user: TryUser) {
	return {
		id: user.id,
		name: user.name,
		handle: user.handle,
		avatarUrl: user.avatarUrl,
	};
}

function toConnectionRecord(conn: TryConnection): PeerConnectionRecord {
	return {
		id: conn.id,
		userLowId: conn.userLowId,
		userHighId: conn.userHighId,
		requestedById: conn.requestedById,
		status: conn.status,
		blockedById: conn.blockedById,
		nicknameByLow: conn.nicknameByLow,
		nicknameByHigh: conn.nicknameByHigh,
		createdAt: new Date(conn.createdAt),
		updatedAt: new Date(conn.updatedAt),
	};
}

function toInviteItem(invite: TryInvite, nowMs = Date.now()): PeerInviteItem {
	const { status, expired } = computeEffectiveInviteStatus(
		invite.status,
		invite.expiresAt,
		nowMs,
	);
	return {
		id: invite.id,
		inviteeEmail: invite.inviteeEmail,
		inviteeLabel: invite.inviteeLabel,
		status,
		expired,
		acceptedByUserId: invite.acceptedByUserId,
		expiresAt: toIso(invite.expiresAt),
		createdAt: toIso(invite.createdAt),
	};
}

function getLenderAndBorrower(
	tx: Pick<TryTransaction, "fromUserId" | "toUserId" | "type">,
): { lenderId: string; borrowerId: string } {
	if (tx.type === "credit") {
		return { lenderId: tx.fromUserId, borrowerId: tx.toUserId };
	}
	return { lenderId: tx.toUserId, borrowerId: tx.fromUserId };
}

function isValidPersistedState(value: unknown): value is TryModeState {
	if (!value || typeof value !== "object") return false;
	const candidate = value as Partial<TryModeState>;
	return (
		candidate.version === 1 &&
		typeof candidate.activeUserId === "string" &&
		Array.isArray(candidate.users) &&
		Array.isArray(candidate.connections) &&
		Array.isArray(candidate.contracts) &&
		Array.isArray(candidate.transactions) &&
		Array.isArray(candidate.invites)
	);
}

/**
 * Fully browser-local mock backend powering "Try it out" mode.
 * Zero network requests: all state lives in memory + `localStorage` and reuses
 * the real consolidation and peer transition engines for 100% behavioral parity.
 */
export class TryModeBackend {
	private state: TryModeState;
	private readonly storageKey: string | null;
	private latencyMs: number;
	private readonly listeners = new Set<() => void>();
	private snapshotVersion = 0;

	readonly ledgerGateway: LedgerScreenGateway;
	readonly peerGateway: PeerManagerGateway;

	constructor(options: TryModeBackendOptions = {}) {
		this.storageKey =
			options.storageKey === undefined
				? TRY_MODE_STORAGE_KEY
				: options.storageKey;
		this.latencyMs =
			options.latencyMs ??
			(typeof window !== "undefined" ? DEFAULT_BROWSER_LATENCY_MS : 0);
		this.state = options.initialState
			? structuredClone(options.initialState)
			: this.loadInitialState();

		this.ledgerGateway = {
			getOverview: () => this.withLatency(() => this.computeLedgerOverview()),
			approveRequest: (input: RequestActionInput) =>
				this.withLatency(() => this.approveLedgerRequest(input.transactionId)),
			declineRequest: (input: RequestActionInput) =>
				this.withLatency(() => this.declineLedgerRequest(input.transactionId)),
			cancelRequest: (input: RequestActionInput) =>
				this.withLatency(() => this.cancelLedgerRequest(input.transactionId)),
			createRequest: (input: CreateEntryInput) =>
				this.withLatency(() => this.createLedgerRequest(input)),
			recordPartialPayment: (input: RecordPaymentInput) =>
				this.withLatency(() => this.recordPartialPayment(input)),
			logout: () => this.withLatency(() => ({ ok: true as const })),
		};

		this.peerGateway = {
			listPeers: () => this.withLatency(() => this.computePeerOverview()),
			searchPeers: (query: string) =>
				this.withLatency(() => this.searchUsers(query)),
			sendRequest: (target: string) =>
				this.withLatency(() => this.sendPeerRequest(target)),
			acceptRequest: (connectionId: string) =>
				this.withLatency(() => this.acceptPeerRequest(connectionId)),
			declineRequest: (connectionId: string) =>
				this.withLatency(() => this.declinePeerRequest(connectionId)),
			cancelRequest: (connectionId: string) =>
				this.withLatency(() => this.cancelPeerRequest(connectionId)),
			removePeer: (peerUserId: string) =>
				this.withLatency(() => this.removePeer(peerUserId)),
			blockPeer: (peerUserId: string) =>
				this.withLatency(() => this.blockPeer(peerUserId)),
			unblockPeer: (peerUserId: string) =>
				this.withLatency(() => this.unblockPeer(peerUserId)),
			updateNickname: (peerUserId: string, nickname: string | null) =>
				this.withLatency(() => this.updatePeerNickname(peerUserId, nickname)),
			createInvite: (input?: CreatePeerInviteInput) =>
				this.withLatency(() => this.createPeerInvite(input)),
			revokeInvite: (inviteId: string) =>
				this.withLatency(() => this.revokePeerInvite(inviteId)),
		};
	}

	subscribe = (listener: () => void): (() => void) => {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	};

	getVersion = (): number => this.snapshotVersion;

	setLatencyMs(ms: number): void {
		this.latencyMs = Math.max(0, ms);
	}

	getActiveUser(): TryUser {
		const found = this.state.users.find(
			(u) => u.id === this.state.activeUserId,
		);
		if (found) return found;
		return this.state.users[0];
	}

	getPersonas(): TryUser[] {
		return [...this.state.users];
	}

	switchPersona(userId: string): TryUser {
		const target = this.state.users.find((u) => u.id === userId);
		if (!target) {
			throw new ServiceError("NOT_FOUND", "Demo persona not found.");
		}
		this.state.activeUserId = target.id;
		this.persistAndNotify();
		return target;
	}

	reset(): void {
		this.state = createInitialTryModeState();
		this.persistAndNotify();
	}

	getLedgerOverviewSync(): LedgerOverviewData {
		return this.computeLedgerOverview();
	}

	getPeerOverviewSync(): PeerOverviewData {
		return this.computePeerOverview();
	}

	previewInvite(token: string): Promise<PeerInvitePreview> {
		return this.withLatency(() => this.computeInvitePreview(token));
	}

	acceptInvite(token: string): Promise<AcceptPeerInviteResult> {
		return this.withLatency(() => this.acceptPeerInvite(token));
	}

	private loadInitialState(): TryModeState {
		if (this.storageKey && typeof window !== "undefined") {
			try {
				const raw = window.localStorage.getItem(this.storageKey);
				if (raw) {
					const parsed: unknown = JSON.parse(raw);
					if (isValidPersistedState(parsed)) {
						return parsed;
					}
				}
			} catch {
				// Ignore storage access or parse failures and fall back to fresh seed.
			}
		}
		const fresh = createInitialTryModeState();
		this.persist(fresh);
		return fresh;
	}

	private persist(state: TryModeState = this.state): void {
		if (!this.storageKey || typeof window === "undefined") return;
		try {
			window.localStorage.setItem(this.storageKey, JSON.stringify(state));
		} catch {
			// Ignore quota / private browsing storage failures.
		}
	}

	private persistAndNotify(): void {
		this.snapshotVersion += 1;
		this.persist();
		for (const listener of this.listeners) {
			listener();
		}
	}

	private async withLatency<T>(fn: () => T): Promise<T> {
		if (this.latencyMs > 0) {
			await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
		}
		return fn();
	}

	private findConnectionForPair(
		userA: string,
		userB: string,
	): TryConnection | undefined {
		const { userLowId, userHighId } = canonicalPair(userA, userB);
		return this.state.connections.find(
			(c) => c.userLowId === userLowId && c.userHighId === userHighId,
		);
	}

	private isBlockedBetween(userA: string, userB: string): boolean {
		if (!userA || !userB || userA === userB) return false;
		const conn = this.findConnectionForPair(userA, userB);
		return conn?.status === "blocked";
	}

	private assertConnected(userA: string, userB: string): TryConnection {
		const conn = this.findConnectionForPair(userA, userB);
		if (!conn) {
			throw new ServiceError(
				"FORBIDDEN",
				"You must be connected peers before creating a ledger slip.",
			);
		}
		if (conn.status === "blocked") {
			throw new ServiceError(
				"FORBIDDEN",
				"Cannot create a ledger slip with a blocked user.",
			);
		}
		if (conn.status !== "accepted") {
			throw new ServiceError(
				"FORBIDDEN",
				"Your peer connection must be accepted before creating a ledger slip.",
			);
		}
		return conn;
	}

	private cancelDraftContractIfNeeded(
		contractId: string | null,
		txType: TryTransaction["type"],
	): void {
		if (!contractId || txType === "repayment") return;
		const contract = this.state.contracts.find((c) => c.id === contractId);
		if (contract && contract.status === "draft") {
			contract.status = "cancelled";
			contract.updatedAt = new Date().toISOString();
		}
	}

	private syncContractSettlement(contractId: string): {
		parentLoanId: string | null;
	} {
		const contract = this.state.contracts.find((c) => c.id === contractId);
		if (!contract) return { parentLoanId: null };

		const contractTxns = this.state.transactions.filter(
			(tx) => tx.contractId === contractId,
		);
		const parentLoan = contractTxns.find(
			(row) => row.type === "credit" || row.type === "borrow",
		);
		const settledRepayments = contractTxns
			.filter(
				(tx) =>
					tx.type === "repayment" &&
					(tx.status === "settled" || tx.status === "confirmed"),
			)
			.reduce((sum, tx) => sum + tx.amount, 0);

		const nowIso = new Date().toISOString();
		if (roundMoney(settledRepayments) >= toMoney(contract.principalAmount)) {
			if (contract.status !== "settled") {
				contract.status = "settled";
				contract.updatedAt = nowIso;
			}
			if (parentLoan && parentLoan.status === "confirmed") {
				parentLoan.status = "settled";
				parentLoan.updatedAt = nowIso;
			}
		}

		return { parentLoanId: parentLoan?.id ?? null };
	}

	private computeLedgerOverview(
		activeUserId = this.state.activeUserId,
	): LedgerOverviewData {
		const activeUser =
			this.state.users.find((u) => u.id === activeUserId) ??
			this.state.users[0];
		const usersById = new Map(this.state.users.map((u) => [u.id, u]));

		const acceptedPeerIds = new Set<string>();
		let pendingPeerRequestCount = 0;

		for (const conn of this.state.connections) {
			if (conn.userLowId !== activeUser.id && conn.userHighId !== activeUser.id)
				continue;
			if (conn.status === "accepted") {
				acceptedPeerIds.add(otherUserIdInPair(conn, activeUser.id));
			} else if (
				conn.status === "pending" &&
				conn.requestedById !== activeUser.id
			) {
				pendingPeerRequestCount += 1;
			}
		}

		const userTxns = this.state.transactions
			.filter(
				(tx) =>
					tx.fromUserId === activeUser.id || tx.toUserId === activeUser.id,
			)
			.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

		const pendingRequests: LedgerUpdateRequest[] = [];
		const pairTxnsByCounterparty = new Map<string, TryTransaction[]>();

		const appendToPair = (counterpartyId: string, tx: TryTransaction) => {
			const list = pairTxnsByCounterparty.get(counterpartyId) ?? [];
			list.push(tx);
			pairTxnsByCounterparty.set(counterpartyId, list);
		};

		for (const tx of userTxns) {
			const isOutgoing = tx.fromUserId === activeUser.id;
			const counterpartyId = isOutgoing ? tx.toUserId : tx.fromUserId;

			if (tx.status === "pending") {
				const counterparty = usersById.get(counterpartyId);
				pendingRequests.push({
					id: tx.id,
					counterpartyName: counterparty?.name ?? "Unknown friend",
					counterpartyHandle: counterparty?.handle,
					direction: isOutgoing ? "outgoing" : "incoming",
					type: viewTypeForUser(tx, activeUser.id),
					amount: toMoney(tx.amount),
					note: tx.note,
					createdAt: toIso(tx.occurredAt),
					status: "pending",
					contractId: tx.contractId,
				});
				appendToPair(counterpartyId, tx);
				continue;
			}

			if (
				tx.status === "confirmed" ||
				tx.status === "settled" ||
				tx.status === "disputed"
			) {
				appendToPair(counterpartyId, tx);
			}
		}

		const history: LedgerHistoryEntry[] = [];
		const openLoans: OpenLoanItem[] = [];
		let totalCredits = 0;
		let totalBorrowed = 0;

		for (const [counterpartyId, pairTxns] of pairTxnsByCounterparty) {
			const counterparty = usersById.get(counterpartyId);
			const consolidated = consolidatePairTransactions(
				activeUser.id,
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

		const acceptedPeers = this.state.users
			.filter((u) => acceptedPeerIds.has(u.id))
			.map(toUserSummary);

		return {
			activeUser: toUserSummary(activeUser),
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

	private createLedgerRequest(input: CreateEntryInput): CreateRequestResult {
		const actorId = this.getActiveUser().id;
		const toUser = this.state.users.find((u) => u.id === input.toUserId);
		if (!toUser) {
			throw new ServiceError("NOT_FOUND", "Selected friend was not found.");
		}
		const amount = roundMoney(Number(input.amount));
		if (!Number.isFinite(amount) || amount <= 0) {
			throw new ServiceError("VALIDATION", "Enter a valid positive amount.");
		}

		this.assertConnected(actorId, toUser.id);

		const nowIso = new Date().toISOString();
		let contractId: string | null = input.contractId ?? null;

		if ((input.type === "credit" || input.type === "borrow") && !contractId) {
			const { lenderId, borrowerId } = getLenderAndBorrower({
				fromUserId: actorId,
				toUserId: toUser.id,
				type: input.type,
			});
			const contract = {
				id: makeId("try-contract"),
				lenderId,
				borrowerId,
				title: input.note.trim() || "Shared expense",
				terms: null,
				principalAmount: amount,
				currency: "USD",
				status: "draft" as const,
				createdAt: nowIso,
				updatedAt: nowIso,
			};
			this.state.contracts.push(contract);
			contractId = contract.id;
		}

		const created: TryTransaction = {
			id: makeId("try-tx"),
			contractId,
			fromUserId: actorId,
			toUserId: toUser.id,
			type: input.type,
			amount,
			currency: "USD",
			note: input.note.trim(),
			status: "pending",
			occurredAt: nowIso,
			createdAt: nowIso,
			updatedAt: nowIso,
		};
		this.state.transactions.push(created);
		this.persist();

		return {
			transaction: { id: created.id },
			overview: this.computeLedgerOverview(actorId),
		};
	}

	private approveLedgerRequest(transactionId: string): ApproveRequestResult {
		const actorId = this.getActiveUser().id;
		const tx = this.state.transactions.find((t) => t.id === transactionId);
		if (!tx) {
			throw new ServiceError("NOT_FOUND", "Ledger request not found.");
		}
		if (tx.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"This request has already been resolved.",
			);
		}
		if (tx.toUserId !== actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the recipient of a request can approve it.",
			);
		}
		if (
			tx.type !== "repayment" &&
			this.isBlockedBetween(tx.fromUserId, tx.toUserId)
		) {
			throw new ServiceError(
				"FORBIDDEN",
				"Cannot approve a new loan slip while a block is active between peers.",
			);
		}

		const nowIso = new Date().toISOString();
		tx.status = tx.type === "repayment" ? "settled" : "confirmed";
		tx.updatedAt = nowIso;

		let initialHighlightId = tx.id;
		if (tx.contractId) {
			if (tx.type === "repayment") {
				const { parentLoanId } = this.syncContractSettlement(tx.contractId);
				if (parentLoanId) initialHighlightId = parentLoanId;
			} else {
				const contract = this.state.contracts.find(
					(c) => c.id === tx.contractId,
				);
				if (contract && contract.status === "draft") {
					contract.status = "active";
					contract.updatedAt = nowIso;
				}
			}
		}

		this.persist();
		const overview = this.computeLedgerOverview(actorId);

		let highlightEntryId = initialHighlightId;
		if (
			tx.type === "repayment" &&
			!overview.history.some((entry) => entry.id === highlightEntryId)
		) {
			const absorbedInto = overview.history.find((entry) =>
				entry.payments?.some((p) => matchesPaymentSource(p.id, tx.id)),
			);
			if (absorbedInto) highlightEntryId = absorbedInto.id;
		}

		const approvedHistoryEntry = overview.history.find(
			(entry) => entry.id === tx.id,
		);
		const consolidatedAmount = roundMoney(
			(approvedHistoryEntry?.payments ?? [])
				.filter((p) => p.kind === "offset" && p.status !== "pending")
				.reduce((sum, p) => sum + p.amount, 0),
		);

		return { overview, highlightEntryId, consolidatedAmount };
	}

	private declineLedgerRequest(transactionId: string): MutationOverviewResult {
		const actorId = this.getActiveUser().id;
		const tx = this.state.transactions.find((t) => t.id === transactionId);
		if (!tx) {
			throw new ServiceError("NOT_FOUND", "Ledger request not found.");
		}
		if (tx.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"This request has already been resolved.",
			);
		}
		if (tx.toUserId !== actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the recipient of a request can decline it.",
			);
		}

		tx.status = "declined";
		tx.updatedAt = new Date().toISOString();
		this.cancelDraftContractIfNeeded(tx.contractId, tx.type);
		this.persist();

		return { overview: this.computeLedgerOverview(actorId) };
	}

	private cancelLedgerRequest(transactionId: string): MutationOverviewResult {
		const actorId = this.getActiveUser().id;
		const tx = this.state.transactions.find((t) => t.id === transactionId);
		if (!tx) {
			throw new ServiceError("NOT_FOUND", "Ledger request not found.");
		}
		if (tx.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"This request has already been resolved.",
			);
		}
		if (tx.fromUserId !== actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the sender of a request can cancel it.",
			);
		}

		tx.status = "cancelled";
		tx.updatedAt = new Date().toISOString();
		this.cancelDraftContractIfNeeded(tx.contractId, tx.type);
		this.persist();

		return { overview: this.computeLedgerOverview(actorId) };
	}

	private recordPartialPayment(input: RecordPaymentInput): RecordPaymentResult {
		const actorId = this.getActiveUser().id;
		const parentTx = this.state.transactions.find(
			(t) => t.id === input.transactionId,
		);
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
		if (actorId !== lenderId && actorId !== borrowerId) {
			throw new ServiceError(
				"FORBIDDEN",
				"You are not a participant in this ledger entry.",
			);
		}

		const amount = roundMoney(Number(input.amount));
		if (!Number.isFinite(amount) || amount <= 0) {
			throw new ServiceError("VALIDATION", "Enter a valid positive amount.");
		}

		const actorIsLender = actorId === lenderId;
		if (!actorIsLender && this.isBlockedBetween(lenderId, borrowerId)) {
			throw new ServiceError(
				"FORBIDDEN",
				"Cannot send a pending repayment request while a block is active between peers.",
			);
		}

		const nowIso = new Date().toISOString();
		let contractId = parentTx.contractId;
		if (!contractId) {
			const contract = {
				id: makeId("try-contract"),
				lenderId,
				borrowerId,
				title: parentTx.note || "Shared expense",
				terms: null,
				principalAmount: parentTx.amount,
				currency: parentTx.currency,
				status: "active" as const,
				createdAt: nowIso,
				updatedAt: nowIso,
			};
			this.state.contracts.push(contract);
			contractId = contract.id;
			parentTx.contractId = contractId;
		}

		const created: TryTransaction = {
			id: makeId("try-tx"),
			contractId,
			fromUserId: borrowerId,
			toUserId: lenderId,
			type: "repayment",
			amount,
			currency: parentTx.currency,
			note: input.note.trim(),
			status: actorIsLender ? "settled" : "pending",
			occurredAt: nowIso,
			createdAt: nowIso,
			updatedAt: nowIso,
		};
		this.state.transactions.push(created);

		if (actorIsLender) {
			this.syncContractSettlement(contractId);
		}

		this.persist();
		const overview = this.computeLedgerOverview(actorId);

		if (actorIsLender) {
			return {
				overview,
				mode: "settled",
				highlightEntryId: parentTx.id,
			};
		}

		return {
			overview,
			mode: "pending_request",
			transaction: { id: created.id },
		};
	}

	private computePeerOverview(
		userId = this.state.activeUserId,
	): PeerOverviewData {
		const usersById = new Map(this.state.users.map((u) => [u.id, u]));
		const myConnections = this.state.connections
			.filter((c) => c.userLowId === userId || c.userHighId === userId)
			.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

		const acceptedPeerIds = new Set(
			myConnections
				.filter((c) => c.status === "accepted")
				.map((c) => otherUserIdInPair(c, userId)),
		);

		const txnsByPeerId = new Map<string, TryTransaction[]>();
		for (const tx of this.state.transactions) {
			if (tx.fromUserId !== userId && tx.toUserId !== userId) continue;
			const counterpartyId =
				tx.fromUserId === userId ? tx.toUserId : tx.fromUserId;
			if (!acceptedPeerIds.has(counterpartyId)) continue;
			const list = txnsByPeerId.get(counterpartyId) ?? [];
			list.push(tx);
			txnsByPeerId.set(counterpartyId, list);
		}

		const accepted: AcceptedPeerItem[] = [];
		const incomingRequests: PeerRequestItem[] = [];
		const outgoingRequests: PeerRequestItem[] = [];
		const blocked: BlockedPeerItem[] = [];

		for (const conn of myConnections) {
			const peerId = otherUserIdInPair(conn, userId);
			const peerRecord = usersById.get(peerId);
			if (!peerRecord) continue;
			const peer = toUserSummary(peerRecord);

			if (conn.status === "accepted") {
				const nickname = getPeerNicknameForViewer(conn, userId);
				const pairTxns = txnsByPeerId.get(peerId) ?? [];
				const consolidated = consolidatePairTransactions(
					userId,
					{ id: peer.id, name: peer.name, handle: peer.handle },
					pairTxns,
				);
				accepted.push({
					connectionId: conn.id,
					peer,
					nickname,
					displayName: nickname?.trim() || peer.name,
					netBalance: roundMoney(
						consolidated.totalCredits - consolidated.totalBorrowed,
					),
					totalCredits: consolidated.totalCredits,
					totalBorrowed: consolidated.totalBorrowed,
					openTabCount: consolidated.openLoans.length,
					connectedAt: toIso(conn.updatedAt),
				});
				continue;
			}

			if (conn.status === "pending") {
				const isOutgoing = conn.requestedById === userId;
				const item: PeerRequestItem = {
					connectionId: conn.id,
					peer,
					direction: isOutgoing ? "outgoing" : "incoming",
					requestedById: conn.requestedById,
					createdAt: toIso(conn.createdAt),
					updatedAt: toIso(conn.updatedAt),
				};
				if (isOutgoing) {
					outgoingRequests.push(item);
				} else {
					incomingRequests.push(item);
				}
				continue;
			}

			if (conn.status === "blocked" && conn.blockedById === userId) {
				blocked.push({
					connectionId: conn.id,
					peer,
					blockedAt: toIso(conn.updatedAt),
				});
			}
		}

		accepted.sort((a, b) => a.displayName.localeCompare(b.displayName));

		const nowMs = Date.now();
		const invites = this.state.invites
			.filter((inv) => inv.inviterId === userId)
			.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
			.map((inv) => toInviteItem(inv, nowMs));

		return {
			accepted,
			incomingRequests,
			outgoingRequests,
			blocked,
			invites,
		};
	}

	private searchUsers(rawQuery: string): PeerSearchResult[] {
		const actorId = this.getActiveUser().id;
		const cleaned = normalizeHandle(rawQuery);
		if (cleaned.length < 2) return [];

		const connByPeerId = new Map<string, TryConnection>();
		for (const conn of this.state.connections) {
			if (conn.userLowId !== actorId && conn.userHighId !== actorId) continue;
			connByPeerId.set(otherUserIdInPair(conn, actorId), conn);
		}

		const results: PeerSearchResult[] = [];
		for (const user of this.state.users) {
			if (user.id === actorId) continue;
			const handleLower = user.handle.toLowerCase();
			const nameLower = user.name.toLowerCase();
			if (!handleLower.startsWith(cleaned) && !nameLower.includes(cleaned)) {
				continue;
			}
			const existing = connByPeerId.get(user.id) ?? null;
			const relationship = resolvePeerSearchRelationship(existing, actorId);
			if (relationship === null) continue;
			results.push({
				id: user.id,
				name: user.name,
				handle: user.handle,
				avatarUrl: user.avatarUrl,
				relationship,
				connectionId: existing && relationship !== "none" ? existing.id : null,
			});
		}

		results.sort((a, b) => {
			const aExact = a.handle.toLowerCase() === cleaned ? 0 : 1;
			const bExact = b.handle.toLowerCase() === cleaned ? 0 : 1;
			if (aExact !== bExact) return aExact - bExact;
			return a.handle.localeCompare(b.handle);
		});

		return results.slice(0, 10);
	}

	private sendPeerRequest(targetHandleOrId: string): SendPeerRequestResult {
		const actorId = this.getActiveUser().id;
		const normalized = normalizeHandle(targetHandleOrId);
		const target = this.state.users.find(
			(u) => u.id === targetHandleOrId || u.handle.toLowerCase() === normalized,
		);
		if (!target) {
			throw new ServiceError("NOT_FOUND", "User not found.");
		}

		const { userLowId, userHighId } = canonicalPair(actorId, target.id);
		const existing = this.findConnectionForPair(actorId, target.id) ?? null;
		const transition = resolveSendRequestTransition(existing, actorId);

		const nowIso = new Date().toISOString();
		let saved: TryConnection;
		let autoAccepted = false;

		switch (transition) {
			case "create_pending":
				saved = {
					id: makeId("try-conn"),
					userLowId,
					userHighId,
					requestedById: actorId,
					status: "pending",
					blockedById: null,
					nicknameByLow: null,
					nicknameByHigh: null,
					createdAt: nowIso,
					updatedAt: nowIso,
				};
				this.state.connections.push(saved);
				break;
			case "auto_accept":
				if (!existing) {
					throw new ServiceError("CONFLICT", "Unable to send peer request.");
				}
				existing.status = "accepted";
				existing.blockedById = null;
				existing.updatedAt = nowIso;
				saved = existing;
				autoAccepted = true;
				break;
			case "reopen_pending":
				if (!existing) {
					throw new ServiceError("CONFLICT", "Unable to send peer request.");
				}
				existing.requestedById = actorId;
				existing.status = "pending";
				existing.blockedById = null;
				existing.updatedAt = nowIso;
				saved = existing;
				break;
		}

		this.persist();
		return {
			connection: toConnectionRecord(saved),
			autoAccepted,
			peer: toUserSummary(target),
		};
	}

	private loadPendingConnectionForRecipient(
		connectionId: string,
		verb: "accept" | "decline",
	): TryConnection {
		const actorId = this.getActiveUser().id;
		const conn = this.state.connections.find((c) => c.id === connectionId);
		if (!conn) {
			throw new ServiceError("NOT_FOUND", "Peer request not found.");
		}
		if (conn.userLowId !== actorId && conn.userHighId !== actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				"You are not part of this peer request.",
			);
		}
		if (conn.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"This peer request is no longer pending.",
			);
		}
		if (conn.requestedById === actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				`Only the recipient can ${verb} a peer request.`,
			);
		}
		return conn;
	}

	private acceptPeerRequest(connectionId: string): PeerConnectionRecord {
		const conn = this.loadPendingConnectionForRecipient(connectionId, "accept");
		conn.status = "accepted";
		conn.blockedById = null;
		conn.updatedAt = new Date().toISOString();
		this.persist();
		return toConnectionRecord(conn);
	}

	private declinePeerRequest(connectionId: string): PeerConnectionRecord {
		const conn = this.loadPendingConnectionForRecipient(
			connectionId,
			"decline",
		);
		conn.status = "declined";
		conn.updatedAt = new Date().toISOString();
		this.persist();
		return toConnectionRecord(conn);
	}

	private cancelPeerRequest(connectionId: string): {
		ok: true;
		connectionId: string;
	} {
		const actorId = this.getActiveUser().id;
		const idx = this.state.connections.findIndex((c) => c.id === connectionId);
		if (idx === -1) {
			throw new ServiceError("NOT_FOUND", "Peer request not found.");
		}
		const conn = this.state.connections[idx];
		if (conn.requestedById !== actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the sender can cancel a peer request.",
			);
		}
		if (conn.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"Only pending peer requests can be cancelled.",
			);
		}
		this.state.connections.splice(idx, 1);
		this.persist();
		return { ok: true, connectionId };
	}

	private removePeer(peerUserId: string): { ok: true; peerUserId: string } {
		const actorId = this.getActiveUser().id;
		const { userLowId, userHighId } = canonicalPair(actorId, peerUserId);
		const idx = this.state.connections.findIndex(
			(c) => c.userLowId === userLowId && c.userHighId === userHighId,
		);
		if (idx === -1) {
			throw new ServiceError("NOT_FOUND", "Peer connection not found.");
		}
		if (this.state.connections[idx].status !== "accepted") {
			throw new ServiceError("CONFLICT", "This user is not an accepted peer.");
		}
		this.state.connections.splice(idx, 1);
		this.persist();
		return { ok: true, peerUserId };
	}

	private blockPeer(peerUserId: string): BlockPeerResult {
		const actorId = this.getActiveUser().id;
		const { userLowId, userHighId } = canonicalPair(actorId, peerUserId);
		const target = this.state.users.find((u) => u.id === peerUserId);
		if (!target) {
			throw new ServiceError("NOT_FOUND", "User not found.");
		}

		const nowIso = new Date().toISOString();
		let conn = this.findConnectionForPair(actorId, peerUserId);
		if (conn) {
			if (conn.status === "blocked" && conn.blockedById !== actorId) {
				throw new ServiceError(
					"FORBIDDEN",
					"Unable to modify an existing block set by the other user.",
				);
			}
			conn.status = "blocked";
			conn.blockedById = actorId;
			conn.updatedAt = nowIso;
		} else {
			conn = {
				id: makeId("try-conn"),
				userLowId,
				userHighId,
				requestedById: actorId,
				status: "blocked",
				blockedById: actorId,
				nicknameByLow: null,
				nicknameByHigh: null,
				createdAt: nowIso,
				updatedAt: nowIso,
			};
			this.state.connections.push(conn);
		}

		let cancelledTransactionCount = 0;
		for (const tx of this.state.transactions) {
			const isBetween =
				(tx.fromUserId === actorId && tx.toUserId === peerUserId) ||
				(tx.fromUserId === peerUserId && tx.toUserId === actorId);
			if (isBetween && tx.status === "pending") {
				tx.status = "cancelled";
				tx.updatedAt = nowIso;
				this.cancelDraftContractIfNeeded(tx.contractId, tx.type);
				cancelledTransactionCount += 1;
			}
		}

		this.persist();
		return {
			connection: toConnectionRecord(conn),
			cancelledTransactionCount,
		};
	}

	private unblockPeer(peerUserId: string): { ok: true; peerUserId: string } {
		const actorId = this.getActiveUser().id;
		const { userLowId, userHighId } = canonicalPair(actorId, peerUserId);
		const idx = this.state.connections.findIndex(
			(c) => c.userLowId === userLowId && c.userHighId === userHighId,
		);
		if (idx === -1 || this.state.connections[idx].status !== "blocked") {
			throw new ServiceError("NOT_FOUND", "Blocked peer record not found.");
		}
		if (this.state.connections[idx].blockedById !== actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the user who blocked this peer can unblock them.",
			);
		}
		this.state.connections.splice(idx, 1);
		this.persist();
		return { ok: true, peerUserId };
	}

	private updatePeerNickname(
		peerUserId: string,
		nickname: string | null,
	): UpdatePeerNicknameResult {
		const actorId = this.getActiveUser().id;
		const conn = this.findConnectionForPair(actorId, peerUserId);
		if (!conn) {
			throw new ServiceError("NOT_FOUND", "Peer connection not found.");
		}
		if (conn.status !== "accepted") {
			throw new ServiceError(
				"FORBIDDEN",
				"You can only set a nickname for accepted peers.",
			);
		}

		const cleaned = nickname?.trim() || null;
		if (conn.userLowId === actorId) {
			conn.nicknameByLow = cleaned;
		} else {
			conn.nicknameByHigh = cleaned;
		}
		conn.updatedAt = new Date().toISOString();
		this.persist();

		return {
			connectionId: conn.id,
			peerUserId,
			nickname: cleaned,
		};
	}

	private createPeerInvite(
		input?: CreatePeerInviteInput,
	): CreatedPeerInviteResult {
		const actorId = this.getActiveUser().id;
		const token = makeToken();
		const now = Date.now();
		const expiresInDays = input?.expiresInDays ?? 7;
		const nowIso = new Date(now).toISOString();
		const expiresAt = new Date(
			now + expiresInDays * 24 * 60 * 60 * 1000,
		).toISOString();

		const created: TryInvite = {
			id: makeId("try-invite"),
			inviterId: actorId,
			token,
			inviteeEmail: input?.inviteeEmail ?? null,
			inviteeLabel: input?.inviteeLabel ?? null,
			status: "pending",
			acceptedByUserId: null,
			expiresAt,
			createdAt: nowIso,
			updatedAt: nowIso,
		};
		this.state.invites.push(created);
		this.persist();

		return {
			invite: toInviteItem(created, now),
			token,
		};
	}

	private revokePeerInvite(inviteId: string): PeerInviteItem {
		const actorId = this.getActiveUser().id;
		const invite = this.state.invites.find((inv) => inv.id === inviteId);
		if (!invite) {
			throw new ServiceError("NOT_FOUND", "Invite link not found.");
		}
		if (invite.inviterId !== actorId) {
			throw new ServiceError(
				"FORBIDDEN",
				"Only the invite creator can revoke this link.",
			);
		}
		if (invite.status !== "pending") {
			throw new ServiceError(
				"CONFLICT",
				"Only pending invites can be revoked.",
			);
		}
		invite.status = "revoked";
		invite.updatedAt = new Date().toISOString();
		this.persist();
		return toInviteItem(invite);
	}

	private computeInvitePreview(token: string): PeerInvitePreview {
		const invite = this.state.invites.find((inv) => inv.token === token);
		if (!invite) {
			throw new ServiceError("NOT_FOUND", "Invite link not found.");
		}
		const inviter = this.state.users.find((u) => u.id === invite.inviterId);
		if (!inviter) {
			throw new ServiceError("NOT_FOUND", "Invite is no longer valid.");
		}
		const { status, expired, canAccept } = computeEffectiveInviteStatus(
			invite.status,
			invite.expiresAt,
		);
		return {
			id: invite.id,
			inviterName: inviter.name,
			inviterHandle: inviter.handle,
			inviteeLabel: invite.inviteeLabel,
			status,
			expired,
			expiresAt: toIso(invite.expiresAt),
			canAccept,
		};
	}

	private acceptPeerInvite(token: string): AcceptPeerInviteResult {
		const actorId = this.getActiveUser().id;
		const invite = this.state.invites.find((inv) => inv.token === token);
		if (!invite) {
			throw new ServiceError("NOT_FOUND", "Invite link not found.");
		}

		const nowMs = Date.now();
		if (invite.status === "pending" && Date.parse(invite.expiresAt) <= nowMs) {
			invite.status = "expired";
		}
		assertInviteAcceptable(invite, actorId, nowMs);

		const inviter = this.state.users.find((u) => u.id === invite.inviterId);
		if (!inviter) {
			throw new ServiceError("NOT_FOUND", "Inviter account no longer exists.");
		}

		const { userLowId, userHighId } = canonicalPair(actorId, invite.inviterId);
		const existing = this.findConnectionForPair(actorId, invite.inviterId);
		if (existing?.status === "blocked") {
			throw new ServiceError("FORBIDDEN", "Unable to connect with this user.");
		}

		const nowIso = new Date(nowMs).toISOString();
		invite.status = "accepted";
		invite.acceptedByUserId = actorId;
		invite.updatedAt = nowIso;

		let connection: TryConnection;
		if (existing) {
			existing.status = "accepted";
			existing.blockedById = null;
			existing.updatedAt = nowIso;
			connection = existing;
		} else {
			connection = {
				id: makeId("try-conn"),
				userLowId,
				userHighId,
				requestedById: invite.inviterId,
				status: "accepted",
				blockedById: null,
				nicknameByLow: null,
				nicknameByHigh: null,
				createdAt: nowIso,
				updatedAt: nowIso,
			};
			this.state.connections.push(connection);
		}

		this.persistAndNotify();
		return {
			connection: toConnectionRecord(connection),
			inviter: toUserSummary(inviter),
		};
	}
}

export function createTryModeBackend(
	options?: TryModeBackendOptions,
): TryModeBackend {
	return new TryModeBackend(options);
}

let browserSingleton: TryModeBackend | null = null;

export function getTryModeBackend(): TryModeBackend {
	if (!browserSingleton) {
		browserSingleton = new TryModeBackend();
	}
	return browserSingleton;
}
