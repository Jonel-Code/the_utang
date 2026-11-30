import type { LedgerPeer } from "../ledger.types";
import { formatCompactCurrency } from "../utils/formatters";

export interface BalanceSummary {
	amountText: string;
	label: string;
	tone: "credit" | "borrow" | "even";
}

export function formatPeerBalanceShort(
	netBalance: number,
	currency: string,
	locale: string,
): BalanceSummary {
	if (netBalance > 0.005) {
		return {
			amountText: `+${formatCompactCurrency(netBalance, currency, locale)}`,
			label: "owes you",
			tone: "credit",
		};
	}
	if (netBalance < -0.005) {
		return {
			amountText: `-${formatCompactCurrency(Math.abs(netBalance), currency, locale)}`,
			label: "you owe",
			tone: "borrow",
		};
	}
	return {
		amountText: "Even",
		label: "all even",
		tone: "even",
	};
}

export function getPeerBreakdownNote(
	peer: LedgerPeer,
	currency: string,
	locale: string,
): string {
	const parts: string[] = [];
	const lent = peer.totalCredits ?? (peer.netBalance > 0 ? peer.netBalance : 0);
	const borrowed =
		peer.totalBorrowed ?? (peer.netBalance < 0 ? Math.abs(peer.netBalance) : 0);

	if (lent > 0.005) {
		parts.push(`Lent ${formatCompactCurrency(lent, currency, locale)}`);
	}
	if (borrowed > 0.005) {
		parts.push(`Borrowed ${formatCompactCurrency(borrowed, currency, locale)}`);
	}
	if (peer.openTabCount && peer.openTabCount > 0) {
		parts.push(
			`${peer.openTabCount} open tab${peer.openTabCount === 1 ? "" : "s"}`,
		);
	}

	if (parts.length === 0) {
		return "All even — no open tabs right now.";
	}
	return parts.join(" · ");
}
