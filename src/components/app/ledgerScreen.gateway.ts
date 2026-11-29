import type { LedgerEntryType } from "#/components/shared";
import {
	approveLedgerRequestFn,
	cancelLedgerRequestFn,
	createLedgerRequestFn,
	createUserFn,
	declineLedgerRequestFn,
	getLedgerOverviewFn,
	recordPartialPaymentFn,
} from "#/server/index.ts";
import type { LedgerOverviewData } from "#/server/services/ledger.service";

export interface CreateEntryInput {
	fromUserId: string;
	toUserId: string;
	type: LedgerEntryType;
	amount: number;
	note: string;
	contractId?: string | null;
}

export interface AddFriendInput {
	name: string;
	handle: string;
	email: string;
}

export interface RecordPaymentInput {
	transactionId: string;
	actorUserId: string;
	amount: number;
	note: string;
}

export interface RequestActionInput {
	transactionId: string;
	actorUserId: string;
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
	getOverview: (userId: string) => Promise<LedgerOverviewData>;
	approveRequest: (input: RequestActionInput) => Promise<ApproveRequestResult>;
	declineRequest: (
		input: RequestActionInput,
	) => Promise<MutationOverviewResult>;
	cancelRequest: (input: RequestActionInput) => Promise<MutationOverviewResult>;
	createRequest: (input: CreateEntryInput) => Promise<CreateRequestResult>;
	createUser: (
		input: AddFriendInput,
	) => Promise<{ name: string; handle: string }>;
	recordPartialPayment: (
		input: RecordPaymentInput,
	) => Promise<RecordPaymentResult>;
}

export const defaultLedgerScreenGateway: LedgerScreenGateway = {
	getOverview: (userId) => getLedgerOverviewFn({ data: { userId } }),
	approveRequest: (data) => approveLedgerRequestFn({ data }),
	declineRequest: (data) => declineLedgerRequestFn({ data }),
	cancelRequest: (data) => cancelLedgerRequestFn({ data }),
	createRequest: (data) => createLedgerRequestFn({ data }),
	createUser: (data) => createUserFn({ data }),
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
};
