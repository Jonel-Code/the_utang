import { formatLedgerCurrency } from "../ledger.types";

export function getFirstName(name: string): string {
	return name.trim().split(/\s+/)[0] || name;
}

export function normalizeHandleInput(raw: string): string {
	return raw.trim().replace(/^@+/, "");
}

export function getErrorMessage(err: unknown, fallback: string): string {
	if (err instanceof Error && err.message.trim().length > 0) {
		return err.message;
	}
	return fallback;
}

export function formatCompactCurrency(
	amount: number,
	currency = "USD",
	locale = "en-US",
	options?: { showSign?: boolean },
): string {
	return formatLedgerCurrency(amount, currency, locale, {
		compactDecimals: true,
		showSign: options?.showSign,
	});
}

export function formatShortDate(iso: string, locale = "en-US"): string {
	const parsed = Date.parse(iso);
	if (Number.isNaN(parsed)) return "";
	return new Intl.DateTimeFormat(locale, {
		month: "short",
		day: "numeric",
	}).format(new Date(parsed));
}
