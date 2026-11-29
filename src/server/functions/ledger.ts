import { createServerFn } from "@tanstack/react-start";
import {
	type CreateLedgerRequestInput,
	ledgerService,
	type RecordPartialPaymentInput,
} from "../services/ledger.service.ts";

export const getLedgerOverviewFn = createServerFn({ method: "GET" })
	.validator((data?: { userId?: string }) => data ?? {})
	.handler(({ data }) => ledgerService.getOverview(data.userId));

export const createLedgerRequestFn = createServerFn({ method: "POST" })
	.validator((data: CreateLedgerRequestInput) => data)
	.handler(({ data }) => ledgerService.createRequest(data));

export const approveLedgerRequestFn = createServerFn({ method: "POST" })
	.validator((data: { transactionId: string; actorUserId: string }) => data)
	.handler(({ data }) =>
		ledgerService.approveRequest(data.transactionId, data.actorUserId),
	);

export const declineLedgerRequestFn = createServerFn({ method: "POST" })
	.validator((data: { transactionId: string; actorUserId: string }) => data)
	.handler(({ data }) =>
		ledgerService.declineRequest(data.transactionId, data.actorUserId),
	);

export const cancelLedgerRequestFn = createServerFn({ method: "POST" })
	.validator((data: { transactionId: string; actorUserId: string }) => data)
	.handler(({ data }) =>
		ledgerService.cancelRequest(data.transactionId, data.actorUserId),
	);

export const recordPartialPaymentFn = createServerFn({ method: "POST" })
	.validator((data: RecordPartialPaymentInput) => data)
	.handler(({ data }) => ledgerService.recordPartialPayment(data));
