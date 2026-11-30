import {
	approveLedgerRequest,
	cancelLedgerRequest,
	createLedgerRequest,
	declineLedgerRequest,
	recordPartialPayment,
} from "./ledger.mutations.ts";
import { getLedgerOverview } from "./ledger.overview.ts";

export type {
	CreateLedgerRequestInput,
	LedgerOverviewData,
	LedgerUserSummary,
	OpenLoanItem,
	RecordPartialPaymentInput,
} from "./ledger.types.ts";

export const ledgerService = {
	getOverview: getLedgerOverview,
	createRequest: createLedgerRequest,
	approveRequest: approveLedgerRequest,
	declineRequest: declineLedgerRequest,
	cancelRequest: cancelLedgerRequest,
	recordPartialPayment,
};
