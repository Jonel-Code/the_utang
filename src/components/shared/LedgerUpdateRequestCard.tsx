import {
	Check,
	ChevronLeft,
	ChevronRight,
	Clock,
	Loader2,
	X,
} from "lucide-react";
import {
	type PointerEvent,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { cn } from "#/lib/utils";
import {
	type LedgerUpdateRequestController,
	useOptionalLedgerDeskController,
	useOptionalStoreSnapshot,
} from "./controllers";
import {
	formatLedgerCurrency,
	getFriendAvatarTone,
	getInitials,
	type LedgerUpdateRequest,
} from "./ledger.types";
import { ReceiptPaper } from "./ReceiptPaper";

const useIsomorphicLayoutEffect =
	typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type LedgerUpdateRequestAction = "approve" | "decline" | "cancel";

export interface LedgerUpdateRequestCardProps {
	/** Optional external controller for scripting, scrolling & configuring hooks outside JSX */
	controller?: LedgerUpdateRequestController;
	/** Single friend request (backwards compatible) */
	request?: LedgerUpdateRequest | null;
	/** Stack of friend requests; takes precedence over single `request` when provided */
	requests?: LedgerUpdateRequest[];
	/** ISO 4217 currency code */
	currency?: string;
	/** BCP 47 locale for currency formatting */
	locale?: string;
	/** Disables buttons while an external update is in flight */
	isSubmitting?: boolean;
	/** Request id just created — focuses it at the top of the stack with a drop-in animation */
	newlyAddedRequestId?: string | null;
	/** Monotonic counter so creating/focusing requests replays the drop-in reliably */
	newlyAddedRequestNonce?: number;
	/**
	 * Optional async submit handler run BEFORE the exit animation plays.
	 * Shows a tactile loader on the receipt while saving, then plays the exit
	 * animation only if it resolves `true` (avoiding false animations on error).
	 */
	onActionSubmit?: (
		action: LedgerUpdateRequestAction,
		requestId: string,
	) => Promise<boolean>;
	/** Called when the user confirms an incoming request (synced to end of accept-drop animation) */
	onApprove?: (requestId: string) => void;
	/** Called when the user turns down an incoming request (synced to end of crumple animation) */
	onDecline?: (requestId: string) => void;
	/** Called when the user cancels their outgoing request (synced to end of crumple animation) */
	onCancel?: (requestId: string) => void;
	className?: string;
}

type ExitAction = LedgerUpdateRequestAction;
type EntryMotion = "next" | "prev" | "drop" | "promote" | null;

const SWIPE_THRESHOLD_PX = 52;
const ACCEPT_ANIMATION_MS = 680;
const CRUMPLE_ANIMATION_MS = 1650;

const ENTRY_MOTION_CONFIG: Record<
	Exclude<EntryMotion, null>,
	{ keyframes: Keyframe[]; duration: number; easing: string }
> = {
	next: {
		keyframes: [
			{
				opacity: 0.55,
				transform: "translate3d(28px, 6px, 0) rotate(1.4deg) scale(0.97)",
			},
			{
				opacity: 1,
				transform: "translate3d(0, 0, 0) rotate(0deg) scale(1)",
			},
		],
		duration: 240,
		easing: "cubic-bezier(0.22, 1, 0.36, 1)",
	},
	prev: {
		keyframes: [
			{
				opacity: 0.55,
				transform: "translate3d(-28px, 6px, 0) rotate(-1.4deg) scale(0.97)",
			},
			{
				opacity: 1,
				transform: "translate3d(0, 0, 0) rotate(0deg) scale(1)",
			},
		],
		duration: 240,
		easing: "cubic-bezier(0.22, 1, 0.36, 1)",
	},
	drop: {
		keyframes: [
			{
				opacity: 0,
				transform: "translate3d(0, -18px, 0) rotate(-1.4deg) scale(0.97)",
			},
			{
				opacity: 1,
				transform: "translate3d(0, 0, 0) rotate(0deg) scale(1)",
			},
		],
		duration: 320,
		easing: "cubic-bezier(0.16, 1, 0.3, 1)",
	},
	promote: {
		keyframes: [
			{
				opacity: 0.82,
				transform: "translate3d(0, 5px, 0) rotate(-0.55deg) scale(0.985)",
			},
			{
				opacity: 1,
				transform: "translate3d(0, 0, 0) rotate(0deg) scale(1)",
			},
		],
		duration: 260,
		easing: "cubic-bezier(0.22, 1, 0.36, 1)",
	},
};

function hashRequestIdToSeed(id: string): number {
	let hash = 0;
	for (let i = 0; i < id.length; i += 1) {
		hash = (hash * 31 + id.charCodeAt(i)) % 1000;
	}
	return (Math.abs(hash) + 1) * 0.37;
}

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
	submittingAction: ExitAction | null;
	exitingAction: ExitAction | null;
	onTriggerAction?: (action: ExitAction) => void;
	hasCancelHandler: boolean;
	inert?: boolean;
}

function ReceiptContent({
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

	const disabled = inert || isBusy || isAnimatingOut;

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

export function LedgerUpdateRequestCard({
	controller: propController,
	request,
	requests: propRequests,
	currency: propCurrency,
	locale: propLocale,
	isSubmitting: propIsSubmitting,
	newlyAddedRequestId: propNewlyAddedRequestId,
	newlyAddedRequestNonce: propNewlyAddedRequestNonce,
	onActionSubmit: propOnActionSubmit,
	onApprove: propOnApprove,
	onDecline: propOnDecline,
	onCancel: propOnCancel,
	className,
}: LedgerUpdateRequestCardProps) {
	const deskController = useOptionalLedgerDeskController();
	const controller = propController ?? deskController?.requests;
	const controllerState = useOptionalStoreSnapshot(controller?.store);
	const controllerHooks = controller?.getHooks();

	const currency = propCurrency ?? controllerState?.currency ?? "USD";
	const locale = propLocale ?? controllerState?.locale ?? "en-US";
	const isSubmitting =
		propIsSubmitting ?? controllerState?.isSubmitting ?? false;
	const newlyAddedRequestId =
		propNewlyAddedRequestId !== undefined
			? propNewlyAddedRequestId
			: (controllerState?.highlightedRequest?.id ?? null);
	const newlyAddedRequestNonce =
		propNewlyAddedRequestNonce !== undefined
			? propNewlyAddedRequestNonce
			: (controllerState?.highlightedRequest?.nonce ?? 0);

	const onActionSubmit = propOnActionSubmit ?? controllerHooks?.onActionSubmit;
	const onApprove = propOnApprove ?? controllerHooks?.onApprove;
	const onDecline = propOnDecline ?? controllerHooks?.onDecline;
	const onCancel = propOnCancel ?? controllerHooks?.onCancel;

	const stack = useMemo(() => {
		if (propRequests !== undefined) return propRequests;
		if (request !== undefined) return request ? [request] : [];
		return controllerState?.requests ?? [];
	}, [propRequests, request, controllerState?.requests]);

	const [activeIndex, setActiveIndex] = useState(0);
	const [entryMotion, setEntryMotion] = useState<EntryMotion>(null);
	const [motionTick, setMotionTick] = useState(0);
	const [submittingAction, setSubmittingAction] = useState<ExitAction | null>(
		null,
	);
	const [exitingState, setExitingState] = useState<{
		action: ExitAction;
		request: LedgerUpdateRequest;
		underneathRequest: LedgerUpdateRequest | null;
	} | null>(null);

	const mountedRef = useRef(true);
	const cardRef = useRef<HTMLDivElement | null>(null);
	const activeAnimRef = useRef<Animation | null>(null);
	const dragStartXRef = useRef<number | null>(null);
	const dragXRef = useRef(0);
	const dragRafRef = useRef<number | null>(null);
	const actionTimerRef = useRef<number | null>(null);
	const exitCompletedRef = useRef(false);
	const lastDropKeyRef = useRef<string | null>(null);
	const lastPlayedMotionTickRef = useRef(0);
	const lastCommandNonceRef = useRef<number>(
		controllerState?.command?.nonce ?? 0,
	);
	const commandHandlersRef = useRef<{
		cycleStack: (dir: "next" | "prev") => void;
		goToIndex: (index: number) => void;
		triggerAction: (action: ExitAction) => void;
	} | null>(null);

	const total = stack.length;
	const safeIndex = total > 0 ? Math.min(activeIndex, total - 1) : 0;
	const activeRequest =
		exitingState?.request ?? (total > 0 ? stack[safeIndex] : null);
	const exitingAction = exitingState?.action ?? null;
	const isLocked =
		isSubmitting || submittingAction !== null || exitingAction !== null;

	// Clamp activeIndex cleanly whenever the stack shrinks
	useEffect(() => {
		if (total === 0) {
			setActiveIndex(0);
		} else if (activeIndex >= total) {
			setActiveIndex(total - 1);
		}
	}, [total, activeIndex]);

	// Jump to and drop-in any newly created slip so the user sees it immediately
	useIsomorphicLayoutEffect(() => {
		if (!newlyAddedRequestId) {
			lastDropKeyRef.current = null;
			return;
		}
		const idx = stack.findIndex((item) => item.id === newlyAddedRequestId);
		if (idx < 0) return;
		const dropKey = `${newlyAddedRequestId}:${newlyAddedRequestNonce}`;
		if (lastDropKeyRef.current === dropKey) return;
		lastDropKeyRef.current = dropKey;
		setActiveIndex(idx);
		setEntryMotion("drop");
		setMotionTick((prev) => prev + 1);
	}, [newlyAddedRequestId, newlyAddedRequestNonce, stack]);

	// Replay swipe/drop/promote animations via Web Animations API without unmounting the WebGL paper canvas
	useIsomorphicLayoutEffect(() => {
		const el = cardRef.current;
		if (!el) return;

		if (exitingAction === "approve") {
			activeAnimRef.current?.cancel();
			activeAnimRef.current = null;
			el.style.transform = "";
			return;
		}

		if (
			!entryMotion ||
			motionTick <= lastPlayedMotionTickRef.current ||
			prefersReducedMotion() ||
			typeof el.animate !== "function"
		) {
			return;
		}

		lastPlayedMotionTickRef.current = motionTick;
		activeAnimRef.current?.cancel();
		el.style.transform = "";

		const cfg = ENTRY_MOTION_CONFIG[entryMotion];
		const anim = el.animate(cfg.keyframes, {
			duration: cfg.duration,
			easing: cfg.easing,
		});
		activeAnimRef.current = anim;
		anim.onfinish = () => {
			if (activeAnimRef.current === anim) {
				activeAnimRef.current = null;
			}
		};
	}, [entryMotion, motionTick, exitingAction]);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			activeAnimRef.current?.cancel();
			activeAnimRef.current = null;
			if (dragRafRef.current !== null) {
				window.cancelAnimationFrame(dragRafRef.current);
				dragRafRef.current = null;
			}
			if (actionTimerRef.current !== null) {
				window.clearTimeout(actionTimerRef.current);
			}
		};
	}, []);

	// Execute imperative commands issued on the external controller (next/prev/goTo/triggerAction)
	useEffect(() => {
		const cmd = controllerState?.command;
		if (!cmd || cmd.nonce <= lastCommandNonceRef.current) return;
		lastCommandNonceRef.current = cmd.nonce;

		const handlers = commandHandlersRef.current;
		if (!handlers) return;
		if (cmd.type === "next" || cmd.type === "prev") {
			handlers.cycleStack(cmd.type);
		} else if (cmd.type === "goTo") {
			handlers.goToIndex(cmd.index);
		} else if (cmd.type === "action") {
			handlers.triggerAction(cmd.action);
		}
	}, [controllerState?.command]);

	if (!activeRequest) {
		return null;
	}

	const cycleStack = (direction: "next" | "prev") => {
		if (total <= 1 || isLocked) return;
		setEntryMotion(direction);
		setMotionTick((prev) => prev + 1);
		setActiveIndex((prev) => {
			const current = Math.min(prev, total - 1);
			return direction === "next"
				? (current + 1) % total
				: (current - 1 + total) % total;
		});
	};

	const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
		if (total <= 1 || isLocked) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest("button, a, input")) return;

		activeAnimRef.current?.cancel();
		activeAnimRef.current = null;
		dragStartXRef.current = event.clientX;
		dragXRef.current = 0;
		const el = cardRef.current;
		if (el) {
			el.dataset.dragging = "true";
		}
		event.currentTarget.setPointerCapture(event.pointerId);
	};

	const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
		if (dragStartXRef.current === null) return;
		const delta = event.clientX - dragStartXRef.current;
		dragXRef.current = Math.max(-140, Math.min(140, delta));

		if (dragRafRef.current === null) {
			dragRafRef.current = window.requestAnimationFrame(() => {
				dragRafRef.current = null;
				const el = cardRef.current;
				if (!el || dragStartXRef.current === null) return;
				const x = dragXRef.current;
				el.style.transform = `translate3d(${x}px, 0, 0) rotate(${x * 0.035}deg)`;
			});
		}
	};

	const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
		if (dragStartXRef.current === null) return;
		const delta = event.clientX - dragStartXRef.current;
		const lastDragX = dragXRef.current;
		dragStartXRef.current = null;
		dragXRef.current = 0;

		if (dragRafRef.current !== null) {
			window.cancelAnimationFrame(dragRafRef.current);
			dragRafRef.current = null;
		}
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}

		const el = cardRef.current;
		if (el) {
			delete el.dataset.dragging;
		}

		if (delta <= -SWIPE_THRESHOLD_PX) {
			if (el) el.style.transform = "";
			cycleStack("next");
			return;
		}
		if (delta >= SWIPE_THRESHOLD_PX) {
			if (el) el.style.transform = "";
			cycleStack("prev");
			return;
		}

		// Sub-threshold drag: spring smoothly back to rest on the GPU compositor
		if (el) {
			el.style.transform = "";
			if (
				Math.abs(lastDragX) > 0.5 &&
				!prefersReducedMotion() &&
				typeof el.animate === "function"
			) {
				activeAnimRef.current?.cancel();
				const anim = el.animate(
					[
						{
							transform: `translate3d(${lastDragX}px, 0, 0) rotate(${lastDragX * 0.035}deg)`,
						},
						{ transform: "translate3d(0, 0, 0) rotate(0deg)" },
					],
					{
						duration: 220,
						easing: "cubic-bezier(0.22, 1, 0.36, 1)",
					},
				);
				activeAnimRef.current = anim;
				anim.onfinish = () => {
					if (activeAnimRef.current === anim) {
						activeAnimRef.current = null;
					}
				};
			}
		}
	};

	const completeExit = (
		action: ExitAction,
		targetId: string,
		hadUnderneath: boolean,
	) => {
		if (exitCompletedRef.current) return;
		exitCompletedRef.current = true;
		if (actionTimerRef.current !== null) {
			window.clearTimeout(actionTimerRef.current);
			actionTimerRef.current = null;
		}
		setExitingState(null);
		// If the underneath card already promoted into place during accept, keep it steady with zero jump
		if (action === "approve" && hadUnderneath) {
			setEntryMotion(null);
		} else {
			setEntryMotion("promote");
			setMotionTick((prev) => prev + 1);
		}
		if (action === "approve") {
			onApprove?.(targetId);
		} else if (action === "decline") {
			onDecline?.(targetId);
		} else {
			onCancel?.(targetId);
		}
	};

	const handleTriggerAction = async (action: ExitAction) => {
		if (isLocked) return;
		const targetRequest = activeRequest;
		const remaining = stack.filter((item) => item.id !== targetRequest.id);
		const nextUnderneath =
			remaining.length > 0
				? remaining[Math.min(safeIndex, remaining.length - 1)]
				: null;

		exitCompletedRef.current = false;

		// Phase 1: If parent supplies an async submit handler, show a crisp loader while saving to Postgres
		if (onActionSubmit) {
			setSubmittingAction(action);
			let ok = false;
			try {
				ok = await onActionSubmit(action, targetRequest.id);
			} catch {
				ok = false;
			}
			if (!mountedRef.current) return;
			setSubmittingAction(null);
			if (!ok) {
				return;
			}
		}

		// Phase 2: Play the confirmed exit animation, synced to the exact completion frame
		if (prefersReducedMotion()) {
			completeExit(action, targetRequest.id, Boolean(nextUnderneath));
			return;
		}

		setEntryMotion(null);
		setExitingState({
			action,
			request: targetRequest,
			underneathRequest: nextUnderneath,
		});
		const fallbackDelay =
			(action === "approve" ? ACCEPT_ANIMATION_MS : CRUMPLE_ANIMATION_MS) + 250;
		if (actionTimerRef.current !== null) {
			window.clearTimeout(actionTimerRef.current);
		}
		actionTimerRef.current = window.setTimeout(
			() => completeExit(action, targetRequest.id, Boolean(nextUnderneath)),
			fallbackDelay,
		);
	};

	const isTearingOut =
		exitingAction === "decline" || exitingAction === "cancel";
	const isAcceptingOut = exitingAction === "approve";
	const underneathRequest = exitingState?.underneathRequest ?? null;
	const isCollapsingLastAccept = isAcceptingOut && underneathRequest === null;
	const remainingCount = Math.max(0, total - 1);
	const idlePeekingDepth =
		exitingAction !== null ? 0 : total >= 3 ? 2 : total === 2 ? 1 : 0;
	const acceptPeekingDepth = isAcceptingOut && remainingCount >= 2 ? 1 : 0;

	commandHandlersRef.current = {
		cycleStack,
		goToIndex: (index: number) => {
			if (total <= 0 || isLocked) return;
			const clamped = Math.max(0, Math.min(index, total - 1));
			setEntryMotion(clamped >= safeIndex ? "next" : "prev");
			setMotionTick((prev) => prev + 1);
			setActiveIndex(clamped);
		},
		triggerAction: (action: ExitAction) => {
			void handleTriggerAction(action);
		},
	};

	return (
		<div
			ref={controller?.attachContainer}
			className={cn(
				"rise-in relative w-full scroll-mt-8",
				(idlePeekingDepth > 0 || acceptPeekingDepth > 0) && "pb-3",
				isCollapsingLastAccept && "receipt-slot-collapse",
				className,
			)}
		>
			{/* Stack header when multiple torn receipts are piled up */}
			{total > 1 ? (
				<div className="mb-1.5 flex items-center justify-between px-1 text-xs text-[var(--paper-muted)]">
					<span className="hand-note text-sm">
						{submittingAction
							? "Saving your update…"
							: `${safeIndex + 1} of ${total} notes · swipe left or right`}
					</span>
					<div className="flex items-center gap-1">
						<button
							type="button"
							aria-label="Previous note"
							disabled={isLocked}
							onClick={() => cycleStack("prev")}
							className="inline-flex h-6 w-6 cursor-pointer items-center justify-center border border-[var(--paper-border-strong)] bg-[var(--paper)] text-[var(--paper-ink)] hover:bg-[var(--paper-alt)] disabled:opacity-40"
						>
							<ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
						</button>
						<button
							type="button"
							aria-label="Next note"
							disabled={isLocked}
							onClick={() => cycleStack("next")}
							className="inline-flex h-6 w-6 cursor-pointer items-center justify-center border border-[var(--paper-border-strong)] bg-[var(--paper)] text-[var(--paper-ink)] hover:bg-[var(--paper-alt)] disabled:opacity-40"
						>
							<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
						</button>
					</div>
				</div>
			) : null}

			<div className="relative w-full">
				{/* Peeking torn receipts underneath in the stack (idle state) */}
				{idlePeekingDepth >= 2 ? (
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-x-3 top-2 bottom-0 translate-y-[7px] rotate-[1.1deg] border border-[var(--paper-border)] bg-[var(--paper-alt)] opacity-85 shadow-sm"
					/>
				) : null}
				{idlePeekingDepth >= 1 ? (
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-x-1.5 top-1 bottom-0 translate-y-[3.5px] -rotate-[0.65deg] border border-[var(--paper-border)] bg-[var(--paper)] opacity-95 shadow-sm"
					/>
				) : null}

				{/* Real next receipt revealed right underneath while the accepted card glides down */}
				{isAcceptingOut && underneathRequest ? (
					<>
						{acceptPeekingDepth >= 1 ? (
							<div
								aria-hidden="true"
								className="pointer-events-none absolute inset-x-1.5 top-1 bottom-0 translate-y-[3.5px] -rotate-[0.65deg] border border-[var(--paper-border)] bg-[var(--paper-alt)] opacity-85 shadow-sm"
							/>
						) : null}
						<div
							aria-hidden="true"
							className="receipt-underneath-promote pointer-events-none relative z-10 w-full select-none"
						>
							<ReceiptPaper
								tornTop
								tornBottom
								enableShader={false}
								animateEntry={false}
								bodyClassName="px-6 py-5"
							>
								<ReceiptContent
									request={underneathRequest}
									currency={currency}
									locale={locale}
									isSubmitting={false}
									submittingAction={null}
									exitingAction={null}
									hasCancelHandler={Boolean(onCancel)}
									inert
								/>
							</ReceiptPaper>
						</div>
					</>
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
								animateEntry={false}
								bodyClassName="px-6 py-5"
							>
								<ReceiptContent
									request={activeRequest}
									currency={currency}
									locale={locale}
									isSubmitting={false}
									submittingAction={null}
									exitingAction={exitingAction}
									hasCancelHandler={Boolean(onCancel)}
									inert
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
									completeExit(
										exitingState.action,
										exitingState.request.id,
										Boolean(exitingState.underneathRequest),
									);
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
					/* Persistent topmost torn receipt — never unmounted on swipe so WebGL paper stays warm */
					<div
						ref={cardRef}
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
								completeExit(
									exitingState.action,
									exitingState.request.id,
									Boolean(exitingState.underneathRequest),
								);
							}
						}}
						className={cn(
							"z-20 w-full select-none will-change-transform",
							isAcceptingOut && underneathRequest
								? "absolute inset-x-0 top-0"
								: "relative",
							total > 1 &&
								!isLocked &&
								"cursor-grab touch-pan-y active:cursor-grabbing data-[dragging=true]:cursor-grabbing",
							isAcceptingOut &&
								"receipt-accept-to-notebook pointer-events-none",
						)}
					>
						<ReceiptPaper
							ariaLabel="Note from a friend"
							ariaBusy={submittingAction !== null}
							tornTop
							tornBottom
							tearSeed={hashRequestIdToSeed(activeRequest.id)}
							animateEntry={false}
							bodyClassName="relative overflow-hidden px-6 py-5"
						>
							{submittingAction !== null ? (
								<div
									aria-hidden="true"
									className="ink-loader-bar absolute inset-x-0 top-0 h-1"
								/>
							) : null}
							<ReceiptContent
								request={activeRequest}
								currency={currency}
								locale={locale}
								isSubmitting={isSubmitting}
								submittingAction={submittingAction}
								exitingAction={exitingAction}
								onTriggerAction={(action) => void handleTriggerAction(action)}
								hasCancelHandler={Boolean(onCancel)}
							/>
						</ReceiptPaper>
					</div>
				)}
			</div>
		</div>
	);
}
