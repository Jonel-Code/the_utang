import { createServerFn } from "@tanstack/react-start";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import { ledgerService } from "../services/ledger.service.ts";
import {
	createLedgerRequestPayloadSchema,
	ledgerRequestActionSchema,
	recordPartialPaymentPayloadSchema,
} from "../validation/ledger.schemas.ts";
import { createRequestValidator } from "../validation/validator.ts";
import { withServiceErrorStatus } from "./withServiceErrorStatus.ts";

export const getLedgerOverviewFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.handler(({ context }) =>
		withServiceErrorStatus(() => ledgerService.getOverview(context.user.id)),
	);

export const createLedgerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(createLedgerRequestPayloadSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.createRequest({
				fromUserId: context.user.id,
				toUserId: data.toUserId,
				type: data.type,
				amount: data.amount,
				note: data.note,
				contractId: data.contractId,
			}),
		),
	);

export const approveLedgerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(ledgerRequestActionSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.approveRequest(data.transactionId, context.user.id),
		),
	);

export const declineLedgerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(ledgerRequestActionSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.declineRequest(data.transactionId, context.user.id),
		),
	);

export const cancelLedgerRequestFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(ledgerRequestActionSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.cancelRequest(data.transactionId, context.user.id),
		),
	);

export const recordPartialPaymentFn = createServerFn({ method: "POST" })
	.middleware([requireAuthMiddleware])
	.validator(createRequestValidator(recordPartialPaymentPayloadSchema))
	.handler(({ data, context }) =>
		withServiceErrorStatus(() =>
			ledgerService.recordPartialPayment({
				transactionId: data.transactionId,
				actorUserId: context.user.id,
				amount: data.amount,
				note: data.note,
			}),
		),
	);
