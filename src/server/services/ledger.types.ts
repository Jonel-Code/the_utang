import type {
	LedgerEntryType,
	LedgerHistoryEntry,
	LedgerUpdateRequest,
} from "#/domain/ledger.types.ts";
import type { ConsolidatedLoanSummary } from "./consolidation.ts";
import type { UserSummary } from "./shared.ts";

export type LedgerUserSummary = UserSummary;

export type OpenLoanItem = ConsolidatedLoanSummary;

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
