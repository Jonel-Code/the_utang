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

export interface EntryPaymentProgress {
	totalAmount: number;
	paidAmount: number;
	remainingAmount: number;
	progressPercent: number;
	hasPayments: boolean;
	isFullyPaid: boolean;
}

export function getEntryPaymentProgress(
	entry: LedgerHistoryEntry,
): EntryPaymentProgress {
	const totalAmount = Math.max(
		0,
		Number.isFinite(entry.amount) ? entry.amount : 0,
	);
	const payments = entry.payments ?? [];
	const paidAmount = payments.reduce(
		(sum, payment) =>
			sum + Math.max(0, Number.isFinite(payment.amount) ? payment.amount : 0),
		0,
	);
	const remainingAmount = Math.max(0, totalAmount - paidAmount);
	const progressPercent =
		totalAmount > 0 ? Math.min(100, (paidAmount / totalAmount) * 100) : 0;

	return {
		totalAmount,
		paidAmount,
		remainingAmount,
		progressPercent,
		hasPayments: payments.length > 0,
		isFullyPaid:
			(payments.length > 0 && remainingAmount === 0) ||
			entry.status === "settled",
	};
}

const AVATAR_PALETTES = [
	"bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
	"bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
	"bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200",
	"bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200",
	"bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200",
	"bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200",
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
