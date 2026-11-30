import { uuidSchema } from "../validation/common.schemas.ts";
import {
	createLedgerRequestServiceSchema,
	ledgerActionArgsSchema,
	recordPartialPaymentServiceSchema,
} from "../validation/ledger.schemas.ts";
import { withArgsValidation, withValidation } from "../validation/validator.ts";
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
	getOverview: withValidation(uuidSchema, getLedgerOverview),
	createRequest: withValidation(
		createLedgerRequestServiceSchema,
		createLedgerRequest,
	),
	approveRequest: withArgsValidation(
		ledgerActionArgsSchema,
		approveLedgerRequest,
	),
	declineRequest: withArgsValidation(
		ledgerActionArgsSchema,
		declineLedgerRequest,
	),
	cancelRequest: withArgsValidation(
		ledgerActionArgsSchema,
		cancelLedgerRequest,
	),
	recordPartialPayment: withValidation(
		recordPartialPaymentServiceSchema,
		recordPartialPayment,
	),
};
