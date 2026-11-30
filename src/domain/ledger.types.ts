export type LedgerEntryType = "credit" | "borrow" | "repayment";

export type LedgerEntryStatus = "confirmed" | "settled" | "disputed";

export type LedgerRequestDirection = "incoming" | "outgoing";

export type LedgerRequestStatus =
	| "pending"
	| "approved"
	| "declined"
	| "cancelled";

export type SummaryBucket = "all" | "credit" | "borrow";

export type LedgerHistoryFilter = "all" | "credit" | "borrow" | "repayment";

export type LedgerUpdateRequestAction = "approve" | "decline" | "cancel";

export interface LedgerPartialPayment {
	id: string;
	amount: number;
	paidAt: string;
	note?: string;
	/** "payment" for direct repayments, "offset" for cross-transaction consolidation */
	kind?: "payment" | "offset";
	/** "confirmed" (default) for accepted payments, "pending" for unverified slips awaiting approval */
	status?: "confirmed" | "pending";
	/** Originating pending ledger update request id (when status === "pending") */
	sourceRequestId?: string;
}

export interface LedgerUpdateRequest {
	id: string;
	counterpartyName: string;
	counterpartyHandle?: string;
	direction: LedgerRequestDirection;
	type: LedgerEntryType;
	/** Positive numeric amount for the requested change */
	amount: number;
	note: string;
	createdAt: string;
	status: LedgerRequestStatus;
	/** Optional linked contract id (e.g. partial repayment toward an open loan) */
	contractId?: string | null;
	/** Optional net balance before this request */
	currentNetBalance?: number;
}

export interface LedgerHistoryEntry {
	id: string;
	counterpartyName: string;
	counterpartyHandle?: string;
	type: LedgerEntryType;
	/** Positive original amount; sign is derived from `type` */
	amount: number;
	note: string;
	occurredAt: string;
	status: LedgerEntryStatus;
	/** Optional partial payments made toward this entry */
	payments?: LedgerPartialPayment[];
	/** Optional running net balance after this entry */
	runningBalance?: number;
}

export interface LedgerPeer {
	id: string;
	connectionId: string;
	name: string;
	handle: string;
	displayName: string;
	nickname?: string | null;
	avatarUrl?: string | null;
	/** Positive = they owe you, negative = you owe them, 0 = all even */
	netBalance: number;
	totalCredits?: number;
	totalBorrowed?: number;
	openTabCount?: number;
	connectedAt?: string;
}

export interface LedgerPeerRequest {
	connectionId: string;
	peerId: string;
	name: string;
	handle: string;
	direction: LedgerRequestDirection;
	createdAt: string;
}

export interface LedgerPeerInvite {
	id: string;
	inviteeLabel?: string | null;
	expiresAt: string;
	status: "pending" | "accepted" | "revoked" | "expired";
	expired?: boolean;
}

export interface LedgerBlockedPeer {
	connectionId: string;
	peerId: string;
	name: string;
	handle: string;
	blockedAt?: string;
}

export type LedgerPeerSearchRelationship =
	| "none"
	| "accepted"
	| "pending_in"
	| "pending_out";

export interface LedgerPeerSearchResult {
	id: string;
	name: string;
	handle: string;
	relationship: LedgerPeerSearchRelationship;
	connectionId?: string | null;
}

export interface LedgerGeneratedInvite {
	id: string;
	url: string;
	inviteeLabel?: string | null;
	expiresAt?: string;
}

export interface EntryPaymentProgress {
	totalAmount: number;
	/** Confirmed/verified payments and offsets only */
	paidAmount: number;
	/** Unverified/pending payments and offsets awaiting acceptance */
	pendingAmount: number;
	/** Confirmed remaining balance (excludes pending) */
	remainingAmount: number;
	/** Projected remaining balance once all pending payments/offsets are accepted */
	projectedRemainingAmount: number;
	/** Confirmed progress percentage (0..100) */
	progressPercent: number;
	/** Pending progress percentage layered after confirmed (0..100, total capped at 100) */
	pendingProgressPercent: number;
	/** True when there is at least one confirmed payment/offset */
	hasPayments: boolean;
	/** True when there is at least one pending/unverified payment/offset */
	hasPendingPayments: boolean;
	/** True when confirmed payments fully settle the entry */
	isFullyPaid: boolean;
}

export function roundCents(value: number): number {
	return Math.round(value * 100) / 100;
}

export function getEntryPaymentProgress(
	entry: LedgerHistoryEntry,
): EntryPaymentProgress {
	const totalAmount = roundCents(
		Math.max(0, Number.isFinite(entry.amount) ? entry.amount : 0),
	);
	const payments = entry.payments ?? [];
	const confirmedPayments = payments.filter((p) => p.status !== "pending");
	const pendingPayments = payments.filter((p) => p.status === "pending");

	const paidAmount = roundCents(
		confirmedPayments.reduce(
			(sum, payment) =>
				sum + Math.max(0, Number.isFinite(payment.amount) ? payment.amount : 0),
			0,
		),
	);
	const pendingAmount = roundCents(
		pendingPayments.reduce(
			(sum, payment) =>
				sum + Math.max(0, Number.isFinite(payment.amount) ? payment.amount : 0),
			0,
		),
	);

	const remainingAmount =
		entry.status === "settled"
			? 0
			: roundCents(Math.max(0, totalAmount - paidAmount));
	const projectedRemainingAmount =
		entry.status === "settled"
			? 0
			: roundCents(Math.max(0, remainingAmount - pendingAmount));

	const progressPercent =
		totalAmount > 0 ? Math.min(100, (paidAmount / totalAmount) * 100) : 0;
	const pendingProgressPercent =
		totalAmount > 0
			? Math.min(
					Math.max(0, 100 - progressPercent),
					(pendingAmount / totalAmount) * 100,
				)
			: 0;

	return {
		totalAmount,
		paidAmount,
		pendingAmount,
		remainingAmount,
		projectedRemainingAmount,
		progressPercent,
		pendingProgressPercent,
		hasPayments: confirmedPayments.length > 0,
		hasPendingPayments: pendingPayments.length > 0,
		isFullyPaid:
			(confirmedPayments.length > 0 && remainingAmount === 0) ||
			entry.status === "settled",
	};
}

export function getSignedAmountForEntry(
	type: LedgerEntryType,
	amount: number,
): number {
	const absAmount = Math.abs(Number.isFinite(amount) ? amount : 0);
	if (type === "borrow") return -absAmount;
	return absAmount;
}
