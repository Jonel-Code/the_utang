export {
	type EntryPaymentProgress,
	getEntryPaymentProgress,
	getSignedAmountForEntry,
	type LedgerBlockedPeer,
	type LedgerEntryStatus,
	type LedgerEntryType,
	type LedgerGeneratedInvite,
	type LedgerHistoryEntry,
	type LedgerHistoryFilter,
	type LedgerPartialPayment,
	type LedgerPeer,
	type LedgerPeerInvite,
	type LedgerPeerRequest,
	type LedgerPeerSearchRelationship,
	type LedgerPeerSearchResult,
	type LedgerRequestDirection,
	type LedgerRequestStatus,
	type LedgerUpdateRequest,
	type LedgerUpdateRequestAction,
	roundCents,
	type SummaryBucket,
} from "../../domain/ledger.types.ts";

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
