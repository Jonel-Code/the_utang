import type { LedgerEntryType } from "#/components/shared";
import {
	approveLedgerRequestFn,
	cancelLedgerRequestFn,
	createLedgerRequestFn,
	declineLedgerRequestFn,
	getLedgerOverviewFn,
	logoutFn,
	recordPartialPaymentFn,
} from "#/server/index.ts";
import type { LedgerOverviewData } from "#/server/services/ledger.service";

export interface CreateEntryInput {
	toUserId: string;
	type: LedgerEntryType;
	amount: number;
	note: string;
	contractId?: string | null;
}

export interface RecordPaymentInput {
	transactionId: string;
	amount: number;
	note: string;
}

export interface RequestActionInput {
	transactionId: string;
}

export interface ApproveRequestResult {
	overview: LedgerOverviewData;
	highlightEntryId?: string;
	consolidatedAmount?: number;
}

export interface MutationOverviewResult {
	overview: LedgerOverviewData;
}

export interface CreateRequestResult {
	overview: LedgerOverviewData;
	transaction: { id: string };
}

export interface RecordPaymentResult {
	overview: LedgerOverviewData;
	mode: "settled" | "pending_request";
	highlightEntryId?: string;
	transaction?: { id: string };
}

/**
 * Dependency-inverted persistence boundary for `LedgerScreenStore`.
 * Keeps the screen store pure and testable without coupling it to server-fn transport.
 */
export interface LedgerScreenGateway {
	getOverview: () => Promise<LedgerOverviewData>;
	approveRequest: (input: RequestActionInput) => Promise<ApproveRequestResult>;
	declineRequest: (
		input: RequestActionInput,
	) => Promise<MutationOverviewResult>;
	cancelRequest: (input: RequestActionInput) => Promise<MutationOverviewResult>;
	createRequest: (input: CreateEntryInput) => Promise<CreateRequestResult>;
	recordPartialPayment: (
		input: RecordPaymentInput,
	) => Promise<RecordPaymentResult>;
	logout: () => Promise<{ ok: true }>;
}

export const defaultLedgerScreenGateway: LedgerScreenGateway = {
	getOverview: () => getLedgerOverviewFn(),
	approveRequest: (data) => approveLedgerRequestFn({ data }),
	declineRequest: (data) => declineLedgerRequestFn({ data }),
	cancelRequest: (data) => cancelLedgerRequestFn({ data }),
	createRequest: (data) => createLedgerRequestFn({ data }),
	recordPartialPayment: async (data) => {
		const res = await recordPartialPaymentFn({ data });
		if (res.mode === "settled") {
			return {
				overview: res.overview,
				mode: "settled",
				highlightEntryId: res.highlightEntryId,
			};
		}
		return {
			overview: res.overview,
			mode: "pending_request",
			transaction: res.transaction,
		};
	},
	logout: () => logoutFn(),
};
