import { Check, ChevronLeft, ChevronRight, Clock, X } from "lucide-react";
import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "#/lib/utils";
import {
	formatLedgerCurrency,
	getFriendAvatarTone,
	getInitials,
	type LedgerUpdateRequest,
} from "./ledger.types";
import { ReceiptPaper } from "./ReceiptPaper";

export interface LedgerUpdateRequestCardProps {
	/** Single friend request (backwards compatible) */
	request?: LedgerUpdateRequest | null;
	/** Stack of friend requests; takes precedence over single `request` when provided */
	requests?: LedgerUpdateRequest[];
	/** ISO 4217 currency code */
	currency?: string;
	/** BCP 47 locale for currency formatting */
	locale?: string;
	/** Disables buttons while an update is in flight */
	isSubmitting?: boolean;
	/** Called when the user confirms an incoming request (after accept-drop animation) */
	onApprove?: (requestId: string) => void;
	/** Called when the user turns down an incoming request (after tear & crumple animation) */
	onDecline?: (requestId: string) => void;
	/** Called when the user cancels their outgoing request (after tear & crumple animation) */
	onCancel?: (requestId: string) => void;
	className?: string;
}

type ExitAction = "approve" | "decline" | "cancel";

const SWIPE_THRESHOLD_PX = 52;
const ACCEPT_ANIMATION_MS = 660;
const CRUMPLE_ANIMATION_MS = 1650;

function getStoryHeadline(
	request: LedgerUpdateRequest,
	formattedAmount: string,
): string {
	const firstName =
		request.counterpartyName.trim().split(/\s+/)[0] || request.counterpartyName;

	if (request.direction === "outgoing") {
		if (request.type === "repayment") {
			return `Waiting for ${firstName} to confirm you paid ${formattedAmount}`;
		}
		return `Waiting for ${firstName} to okay ${formattedAmount}`;
	}

	if (request.type === "repayment") {
		return `${firstName} paid you back ${formattedAmount}`;
	}
	if (request.type === "borrow") {
		return `${firstName} covered ${formattedAmount} for you`;
	}
	return `${firstName} borrowed ${formattedAmount} from you`;
}

function prefersReducedMotion(): boolean {
	if (typeof window === "undefined") return false;
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface ReceiptContentProps {
	request: LedgerUpdateRequest;
	currency: string;
	locale: string;
	isSubmitting: boolean;
	isAnimatingOut: boolean;
	onTriggerAction?: (action: ExitAction) => void;
	hasCancelHandler: boolean;
}

function ReceiptContent({
	request,
	currency,
	locale,
	isSubmitting,
	isAnimatingOut,
	onTriggerAction,
	hasCancelHandler,
}: ReceiptContentProps) {
	const isIncoming = request.direction === "incoming";
	const isPending = request.status === "pending";
	const formattedAmount = formatLedgerCurrency(
		request.amount,
		currency,
		locale,
		{ compactDecimals: true },
	);
	const avatarTone = getFriendAvatarTone(request.counterpartyName);

	const resolvedLabel =
		request.status === "approved"
			? "All set"
			: request.status === "declined"
				? "Turned down"
				: "Cancelled";

	const disabled = isSubmitting || isAnimatingOut;

	return (
		<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
			<div className="flex min-w-0 items-center gap-3.5">
				<div
					className={cn(
						"flex h-10 w-10 shrink-0 items-center justify-center border border-[var(--paper-border-strong)] text-xs font-bold",
						avatarTone,
					)}
				>
					{getInitials(request.counterpartyName)}
				</div>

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
					<>
						<button
							type="button"
							disabled={disabled}
							onClick={() => onTriggerAction?.("decline")}
							className="receipt-btn inline-flex cursor-pointer items-center gap-1.5 bg-[var(--paper-alt)] px-3.5 py-2 text-xs font-bold text-[var(--paper-ink)] disabled:cursor-not-allowed disabled:opacity-50"
						>
							<X className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
							Not right
						</button>
						<button
							type="button"
							disabled={disabled}
							onClick={() => onTriggerAction?.("approve")}
							className="receipt-btn inline-flex cursor-pointer items-center gap-1.5 bg-[var(--stamp-green)] px-3.5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#0f1a14]"
						>
							<Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
							{isSubmitting ? "Got it…" : "Sounds right"}
						</button>
					</>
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
								disabled={disabled}
								onClick={() => onTriggerAction?.("cancel")}
								className="receipt-btn cursor-pointer bg-[var(--paper)] px-3 py-1.5 text-xs font-bold text-[var(--paper-ink)] disabled:opacity-50"
							>
								Never mind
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

export function LedgerUpdateRequestCard({
	request,
	requests,
	currency = "USD",
	locale = "en-US",
	isSubmitting = false,
	onApprove,
	onDecline,
	onCancel,
	className,
}: LedgerUpdateRequestCardProps) {
	const stack = useMemo(() => {
		if (requests !== undefined) return requests;
		return request ? [request] : [];
	}, [requests, request]);

	const [activeIndex, setActiveIndex] = useState(0);
	const [swipeDir, setSwipeDir] = useState<"next" | "prev" | null>(null);
	const [swipeTick, setSwipeTick] = useState(0);
	const [dragX, setDragX] = useState(0);
	const [isDragging, setIsDragging] = useState(false);
	const [exitingState, setExitingState] = useState<{
		action: ExitAction;
		request: LedgerUpdateRequest;
	} | null>(null);

	const dragStartXRef = useRef<number | null>(null);
	const actionTimerRef = useRef<number | null>(null);
	const exitCompletedRef = useRef(false);

	const total = stack.length;
	const safeIndex = total > 0 ? activeIndex % total : 0;
	const activeRequest =
		exitingState?.request ?? (total > 0 ? stack[safeIndex] : null);
	const exitingAction = exitingState?.action ?? null;

	useEffect(() => {
		return () => {
			if (actionTimerRef.current !== null) {
				window.clearTimeout(actionTimerRef.current);
			}
		};
	}, []);

	if (!activeRequest) {
		return null;
	}

	const cycleStack = (direction: "next" | "prev") => {
		if (total <= 1 || exitingAction !== null) return;
		setSwipeDir(direction);
		setSwipeTick((prev) => prev + 1);
		setActiveIndex((prev) => {
			const current = prev % total;
			return direction === "next"
				? (current + 1) % total
				: (current - 1 + total) % total;
		});
	};

	const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
		if (total <= 1 || exitingAction !== null) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest("button, a, input")) return;

		dragStartXRef.current = event.clientX;
		setIsDragging(true);
		setDragX(0);
		event.currentTarget.setPointerCapture(event.pointerId);
	};

	const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
		if (dragStartXRef.current === null) return;
		const delta = event.clientX - dragStartXRef.current;
		setDragX(Math.max(-140, Math.min(140, delta)));
	};

	const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
		if (dragStartXRef.current === null) return;
		const delta = event.clientX - dragStartXRef.current;
		dragStartXRef.current = null;
		setIsDragging(false);
		setDragX(0);
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}

		if (delta <= -SWIPE_THRESHOLD_PX) {
			cycleStack("next");
		} else if (delta >= SWIPE_THRESHOLD_PX) {
			cycleStack("prev");
		}
	};

	const completeExit = (action: ExitAction, targetId: string) => {
		if (exitCompletedRef.current) return;
		exitCompletedRef.current = true;
		if (actionTimerRef.current !== null) {
			window.clearTimeout(actionTimerRef.current);
			actionTimerRef.current = null;
		}
		setExitingState(null);
		if (action === "approve") {
			onApprove?.(targetId);
		} else if (action === "decline") {
			onDecline?.(targetId);
		} else {
			onCancel?.(targetId);
		}
	};

	const handleTriggerAction = (action: ExitAction) => {
		if (exitingState !== null || isSubmitting) return;
		const targetRequest = activeRequest;
		exitCompletedRef.current = false;

		if (prefersReducedMotion()) {
			completeExit(action, targetRequest.id);
			return;
		}

		setExitingState({ action, request: targetRequest });
		const fallbackDelay =
			(action === "approve" ? ACCEPT_ANIMATION_MS : CRUMPLE_ANIMATION_MS) + 250;
		if (actionTimerRef.current !== null) {
			window.clearTimeout(actionTimerRef.current);
		}
		actionTimerRef.current = window.setTimeout(
			() => completeExit(action, targetRequest.id),
			fallbackDelay,
		);
	};

	const isTearingOut =
		exitingAction === "decline" || exitingAction === "cancel";
	const isAcceptingOut = exitingAction === "approve";
	const stackDepth = total >= 3 ? 2 : total === 2 ? 1 : 0;

	return (
		<div className={cn("relative w-full", stackDepth > 0 && "pb-3", className)}>
			{/* Stack header when multiple torn receipts are piled up */}
			{total > 1 ? (
				<div className="mb-1.5 flex items-center justify-between px-1 text-xs text-[var(--paper-muted)]">
					<span className="hand-note text-sm">
						{safeIndex + 1} of {total} notes · swipe left or right
					</span>
					<div className="flex items-center gap-1">
						<button
							type="button"
							aria-label="Previous note"
							disabled={exitingAction !== null}
							onClick={() => cycleStack("prev")}
							className="inline-flex h-6 w-6 cursor-pointer items-center justify-center border border-[var(--paper-border-strong)] bg-[var(--paper)] text-[var(--paper-ink)] hover:bg-[var(--paper-alt)] disabled:opacity-40"
						>
							<ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
						</button>
						<button
							type="button"
							aria-label="Next note"
							disabled={exitingAction !== null}
							onClick={() => cycleStack("next")}
							className="inline-flex h-6 w-6 cursor-pointer items-center justify-center border border-[var(--paper-border-strong)] bg-[var(--paper)] text-[var(--paper-ink)] hover:bg-[var(--paper-alt)] disabled:opacity-40"
						>
							<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
						</button>
					</div>
				</div>
			) : null}

			<div className="relative w-full">
				{/* Peeking torn receipts underneath in the stack (hidden during exit animation) */}
				{exitingAction === null && stackDepth >= 2 ? (
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-x-3 top-2 bottom-0 translate-y-[7px] rotate-[1.1deg] border border-[var(--paper-border)] bg-[var(--paper-alt)] opacity-85 shadow-sm"
					/>
				) : null}
				{exitingAction === null && stackDepth >= 1 ? (
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-x-1.5 top-1 bottom-0 translate-y-[3.5px] -rotate-[0.65deg] border border-[var(--paper-border)] bg-[var(--paper)] opacity-95 shadow-sm"
					/>
				) : null}

				{/* Dramatic crumple-to-paper-ball & toss-to-garbage animation */}
				{isTearingOut ? (
					<div
						className="relative z-20 w-full overflow-visible"
						aria-live="polite"
					>
						{/* Stage 1: Receipt crushes inward with fold creases */}
						<div className="receipt-crush-in pointer-events-none relative w-full">
							<ReceiptPaper
								tornTop
								tornBottom
								enableShader={false}
								bodyClassName="px-6 py-5"
							>
								<ReceiptContent
									request={activeRequest}
									currency={currency}
									locale={locale}
									isSubmitting={false}
									isAnimatingOut
									hasCancelHandler={Boolean(onCancel)}
								/>
							</ReceiptPaper>
							<svg
								aria-hidden="true"
								viewBox="0 0 400 100"
								preserveAspectRatio="none"
								className="pointer-events-none absolute inset-0 h-full w-full text-[var(--paper-ink)]/30"
							>
								<path
									d="M 18 6 L 165 54 L 382 12 M 8 92 L 210 42 L 388 86 M 135 4 L 222 96 M 275 8 L 195 94"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.4"
									strokeLinecap="round"
								/>
							</svg>
						</div>

						{/* Stage 2: Faceted crumpled paper ball pops out and arcs into the bin */}
						<div
							aria-hidden="true"
							className="paper-ball-crumple-toss pointer-events-none absolute top-1/2 left-1/2 z-30 -mt-7 -ml-7 h-14 w-14"
						>
							<svg
								aria-hidden="true"
								viewBox="0 0 64 64"
								className="h-full w-full drop-shadow-md"
							>
								<polygon
									points="30,4 48,10 59,24 55,44 41,58 21,57 8,45 5,25 16,10"
									fill="var(--paper)"
									stroke="var(--paper-ink)"
									strokeWidth="2"
									strokeLinejoin="round"
								/>
								<polygon
									points="30,4 48,10 38,26 19,22"
									fill="var(--paper-alt)"
									opacity="0.85"
								/>
								<polygon
									points="59,24 55,44 37,40 38,26"
									fill="var(--paper-alt)"
									opacity="0.7"
								/>
								<polygon
									points="8,45 21,57 34,42 19,36"
									fill="var(--paper-alt)"
									opacity="0.8"
								/>
								<path
									d="M 16 10 L 29 25 L 48 10 M 29 25 L 37 40 L 55 44 M 5 25 L 19 36 L 37 40 L 21 57 M 19 36 L 29 25 M 38 26 L 59 24"
									fill="none"
									stroke="var(--paper-ink)"
									strokeOpacity="0.58"
									strokeWidth="1.5"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
							</svg>
						</div>

						{/* Stage 3: Hand-drawn garbage bin catches the ball with a bounce */}
						<div
							aria-hidden="true"
							onAnimationEnd={(event) => {
								if (
									event.target === event.currentTarget &&
									exitingState !== null
								) {
									completeExit(exitingState.action, exitingState.request.id);
								}
							}}
							className="trash-bin-catch pointer-events-none absolute right-2 -bottom-2 z-20 h-16 w-14"
						>
							{/* Cartoon impact lines on dunk */}
							<svg
								aria-hidden="true"
								viewBox="0 0 64 24"
								className="trash-impact-puff absolute -top-4 left-0 h-6 w-14 text-[var(--stamp-warm)]"
							>
								<path
									d="M 14 20 L 8 8 M 32 16 L 32 4 M 50 20 L 56 8"
									fill="none"
									stroke="currentColor"
									strokeWidth="2.2"
									strokeLinecap="round"
								/>
							</svg>
							<svg
								aria-hidden="true"
								viewBox="0 0 60 68"
								className="h-full w-full drop-shadow-sm"
							>
								{/* Bin rim */}
								<ellipse
									cx="30"
									cy="14"
									rx="22"
									ry="5.5"
									fill="var(--paper-alt)"
									stroke="var(--paper-ink)"
									strokeWidth="2"
								/>
								{/* Bin body */}
								<path
									d="M 10 15 L 15 58 Q 30 63 45 58 L 50 15"
									fill="var(--paper)"
									stroke="var(--paper-ink)"
									strokeWidth="2"
									strokeLinejoin="round"
								/>
								{/* Wire/slat ribs */}
								<path
									d="M 21 20 L 23 56 M 30 20 L 30 58 M 39 20 L 37 56 M 13 33 Q 30 37 47 33 M 14.5 46 Q 30 50 45.5 46"
									fill="none"
									stroke="var(--paper-ink)"
									strokeOpacity="0.45"
									strokeWidth="1.4"
									strokeLinecap="round"
								/>
							</svg>
						</div>
					</div>
				) : (
					/* Active topmost torn receipt (swipeable when multiple) */
					<div
						key={`${activeRequest.id}-${swipeTick}`}
						onPointerDown={handlePointerDown}
						onPointerMove={handlePointerMove}
						onPointerUp={finishDrag}
						onPointerCancel={finishDrag}
						onAnimationEnd={(event) => {
							if (
								isAcceptingOut &&
								event.target === event.currentTarget &&
								exitingState !== null
							) {
								completeExit(exitingState.action, exitingState.request.id);
							}
						}}
						style={
							isDragging || dragX !== 0
								? {
										transform: `translate3d(${dragX}px, 0, 0) rotate(${dragX * 0.035}deg)`,
										transition: isDragging
											? "none"
											: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
									}
								: undefined
						}
						className={cn(
							"relative z-20 w-full select-none",
							total > 1 && "cursor-grab touch-pan-y active:cursor-grabbing",
							!isDragging &&
								swipeDir === "next" &&
								!isAcceptingOut &&
								"receipt-swipe-next-in",
							!isDragging &&
								swipeDir === "prev" &&
								!isAcceptingOut &&
								"receipt-swipe-prev-in",
							isAcceptingOut &&
								"receipt-accept-to-notebook pointer-events-none",
						)}
					>
						<ReceiptPaper
							ariaLabel="Note from a friend"
							tornTop
							tornBottom
							bodyClassName="px-6 py-5"
						>
							<ReceiptContent
								request={activeRequest}
								currency={currency}
								locale={locale}
								isSubmitting={isSubmitting}
								isAnimatingOut={exitingAction !== null}
								onTriggerAction={handleTriggerAction}
								hasCancelHandler={Boolean(onCancel)}
							/>
						</ReceiptPaper>
					</div>
				)}
			</div>
		</div>
	);
}
