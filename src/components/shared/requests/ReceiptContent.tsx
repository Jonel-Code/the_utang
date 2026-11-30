import { Check, Clock, Loader2, X } from "lucide-react";
import { cn } from "#/lib/utils";
import type {
	LedgerUpdateRequest,
	LedgerUpdateRequestAction,
} from "../ledger.types";
import { formatCompactCurrency } from "../utils/formatters";
import { PeerAvatar } from "../utils/PeerAvatar";
import { getStoryHeadline } from "./requestMotion";

export interface ReceiptContentProps {
	request: LedgerUpdateRequest;
	currency: string;
	locale: string;
	isSubmitting: boolean;
	submittingAction: LedgerUpdateRequestAction | null;
	exitingAction: LedgerUpdateRequestAction | null;
	onTriggerAction?: (action: LedgerUpdateRequestAction) => void;
	hasCancelHandler: boolean;
	inert?: boolean;
}

export function ReceiptContent({
	request,
	currency,
	locale,
	isSubmitting,
	submittingAction,
	exitingAction,
	onTriggerAction,
	hasCancelHandler,
	inert = false,
}: ReceiptContentProps) {
	const isIncoming = request.direction === "incoming";
	const isPending = request.status === "pending";
	const isAnimatingOut = exitingAction !== null;
	const isBusy = isSubmitting || submittingAction !== null;
	const formattedAmount = formatCompactCurrency(
		request.amount,
		currency,
		locale,
	);

	const resolvedLabel =
		request.status === "approved"
			? "All set"
			: request.status === "declined"
				? "Turned down"
				: "Cancelled";

	const disabled = inert || isBusy || isAnimatingOut;

	return (
		<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
			<div className="flex min-w-0 items-center gap-3.5">
				<PeerAvatar
					name={request.counterpartyName}
					className="h-10 w-10 rounded-none border border-[var(--paper-border-strong)] text-xs font-bold"
				/>

				<div className="min-w-0">
					<p className="hand-display text-2xl leading-tight font-bold text-[var(--paper-ink)]">
						{getStoryHeadline(request, formattedAmount)}
					</p>
					{request.note ? (
						<p className="hand-note mt-0.5 truncate text-[0.95rem] text-[var(--paper-muted)]">
							{request.note}
						</p>
					) : null}
				</div>
			</div>

			<div className="flex shrink-0 items-center gap-2.5 sm:pl-2">
				{isPending && isIncoming ? (
					exitingAction === "approve" ? (
						<span className="receipt-stamp inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[var(--stamp-green)]">
							<Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
							Stamped
						</span>
					) : (
						<>
							<button
								type="button"
								tabIndex={inert ? -1 : undefined}
								disabled={disabled}
								onClick={() => onTriggerAction?.("decline")}
								className="receipt-btn inline-flex cursor-pointer items-center gap-1.5 bg-[var(--paper-alt)] px-3.5 py-2 text-xs font-bold text-[var(--paper-ink)] disabled:cursor-not-allowed disabled:opacity-55"
							>
								{submittingAction === "decline" ? (
									<Loader2
										className="h-3.5 w-3.5 animate-spin"
										aria-hidden="true"
									/>
								) : (
									<X className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
								)}
								{submittingAction === "decline" ? "Tearing up…" : "Not right"}
							</button>
							<button
								type="button"
								tabIndex={inert ? -1 : undefined}
								disabled={disabled}
								onClick={() => onTriggerAction?.("approve")}
								className="receipt-btn inline-flex cursor-pointer items-center gap-1.5 bg-[var(--stamp-green)] px-3.5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-65 dark:text-[#0f1a14]"
							>
								{submittingAction === "approve" ? (
									<Loader2
										className="h-3.5 w-3.5 animate-spin"
										aria-hidden="true"
									/>
								) : (
									<Check
										className="h-3.5 w-3.5 stroke-[2.5]"
										aria-hidden="true"
									/>
								)}
								{submittingAction === "approve"
									? "Stamping…"
									: isSubmitting
										? "Syncing…"
										: "Sounds right"}
							</button>
						</>
					)
				) : null}

				{isPending && !isIncoming ? (
					<>
						<span className="inline-flex items-center gap-1.5 border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-muted)]">
							<Clock className="h-3.5 w-3.5" aria-hidden="true" />
							Waiting
						</span>
						{hasCancelHandler ? (
							<button
								type="button"
								tabIndex={inert ? -1 : undefined}
								disabled={disabled}
								onClick={() => onTriggerAction?.("cancel")}
								className="receipt-btn inline-flex cursor-pointer items-center gap-1.5 bg-[var(--paper)] px-3 py-1.5 text-xs font-bold text-[var(--paper-ink)] disabled:cursor-not-allowed disabled:opacity-55"
							>
								{submittingAction === "cancel" ? (
									<Loader2
										className="h-3 w-3 animate-spin"
										aria-hidden="true"
									/>
								) : null}
								{submittingAction === "cancel" ? "Cancelling…" : "Never mind"}
							</button>
						) : null}
					</>
				) : null}

				{!isPending ? (
					<span
						className={cn(
							"receipt-stamp inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px]",
							request.status === "approved" && "text-[var(--stamp-green)]",
							request.status === "declined" && "text-[var(--stamp-warm)]",
							request.status === "cancelled" && "text-[var(--paper-muted)]",
						)}
					>
						{resolvedLabel}
					</span>
				) : null}
			</div>
		</div>
	);
}
