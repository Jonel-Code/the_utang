export type LedgerEntryType = "credit" | "borrow" | "repayment";

export type LedgerEntryStatus = "confirmed" | "settled" | "disputed";

export type LedgerRequestDirection = "incoming" | "outgoing";

export type LedgerRequestStatus =
	| "pending"
	| "approved"
	| "declined"
	| "cancelled";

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

function roundCents(value: number): number {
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

const AVATAR_PALETTES = [
	"bg-emerald-100 text-emerald-800 dark:bg-emerald-400/22 dark:text-emerald-100",
	"bg-amber-100 text-amber-800 dark:bg-amber-400/22 dark:text-amber-100",
	"bg-sky-100 text-sky-800 dark:bg-sky-400/22 dark:text-sky-100",
	"bg-rose-100 text-rose-800 dark:bg-rose-400/22 dark:text-rose-100",
	"bg-violet-100 text-violet-800 dark:bg-violet-400/22 dark:text-violet-100",
	"bg-teal-100 text-teal-800 dark:bg-teal-400/22 dark:text-teal-100",
] as const;

export function getFriendAvatarTone(name: string): string {
	let hash = 0;
	for (let i = 0; i < name.length; i += 1) {
		hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_PALETTES.length;
	}
	return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

export function formatLedgerCurrency(
	amount: number,
	currency = "USD",
	locale = "en-US",
	options?: { showSign?: boolean; compactDecimals?: boolean },
): string {
	const safeAmount = Number.isFinite(amount) ? amount : 0;
	const isWhole = Math.abs(safeAmount % 1) < 0.005;
	const formatted = new Intl.NumberFormat(locale, {
		style: "currency",
		currency,
		minimumFractionDigits: options?.compactDecimals && isWhole ? 0 : 2,
		maximumFractionDigits: 2,
	}).format(Math.abs(safeAmount));

	if (safeAmount < 0) {
		return `-${formatted}`;
	}
	if (options?.showSign && safeAmount > 0) {
		return `+${formatted}`;
	}
	return formatted;
}

export function getInitials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return "?";
	if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
	return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getSignedAmountForEntry(
	type: LedgerEntryType,
	amount: number,
): number {
	const absAmount = Math.abs(Number.isFinite(amount) ? amount : 0);
	if (type === "borrow") return -absAmount;
	return absAmount;
}

export function formatEntryDate(isoOrLabel: string, locale = "en-US"): string {
	const parsed = Date.parse(isoOrLabel);
	if (Number.isNaN(parsed)) {
		return isoOrLabel;
	}
	return new Intl.DateTimeFormat(locale, {
		month: "short",
		day: "numeric",
	}).format(new Date(parsed));
}
