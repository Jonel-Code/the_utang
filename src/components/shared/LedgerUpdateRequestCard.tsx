import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "#/lib/utils";
import {
	type LedgerUpdateRequestController,
	useOptionalLedgerDeskController,
	useOptionalStoreSnapshot,
} from "./controllers";
import type {
	LedgerUpdateRequest,
	LedgerUpdateRequestAction,
} from "./ledger.types";
import { ReceiptPaper } from "./ReceiptPaper";
import { CrumpleTrashAnimation } from "./requests/CrumpleTrashAnimation";
import { ReceiptContent } from "./requests/ReceiptContent";
import {
	ACCEPT_ANIMATION_MS,
	CRUMPLE_ANIMATION_MS,
	ENTRY_MOTION_CONFIG,
	type EntryMotion,
} from "./requests/requestMotion";
import { useReceiptSwipe } from "./requests/useReceiptSwipe";
import {
	hashStringToSeed,
	prefersReducedMotion,
	useIsomorphicLayoutEffect,
} from "./utils/dom";

export type { LedgerUpdateRequestAction };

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
	const [submittingAction, setSubmittingAction] =
		useState<LedgerUpdateRequestAction | null>(null);
	const [exitingState, setExitingState] = useState<{
		action: LedgerUpdateRequestAction;
		request: LedgerUpdateRequest;
		underneathRequest: LedgerUpdateRequest | null;
	} | null>(null);

	const mountedRef = useRef(true);
	const cardRef = useRef<HTMLDivElement | null>(null);
	const activeAnimRef = useRef<Animation | null>(null);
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
		triggerAction: (action: LedgerUpdateRequestAction) => void;
	} | null>(null);

	const total = stack.length;
	const safeIndex = total > 0 ? Math.min(activeIndex, total - 1) : 0;
	const activeRequest =
		exitingState?.request ?? (total > 0 ? stack[safeIndex] : null);
	const exitingAction = exitingState?.action ?? null;
	const isLocked =
		isSubmitting || submittingAction !== null || exitingAction !== null;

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

	const swipeHandlers = useReceiptSwipe({
		cardRef,
		activeAnimRef,
		canSwipe: total > 1 && !isLocked,
		onSwipe: cycleStack,
	});

	// Clamp activeIndex cleanly whenever the stack shrinks.
	useEffect(() => {
		if (total === 0) {
			setActiveIndex(0);
		} else if (activeIndex >= total) {
			setActiveIndex(total - 1);
		}
	}, [total, activeIndex]);

	// Jump to and drop-in any newly created slip so the user sees it immediately.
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

	// Replay swipe/drop/promote animations via Web Animations API without unmounting the WebGL paper canvas.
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
			if (actionTimerRef.current !== null) {
				window.clearTimeout(actionTimerRef.current);
			}
		};
	}, []);

	// Execute imperative commands issued on the external controller.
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

	const completeExit = (
		action: LedgerUpdateRequestAction,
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

	const handleTriggerAction = async (action: LedgerUpdateRequestAction) => {
		if (isLocked) return;
		const targetRequest = activeRequest;
		const remaining = stack.filter((item) => item.id !== targetRequest.id);
		const nextUnderneath =
			remaining.length > 0
				? remaining[Math.min(safeIndex, remaining.length - 1)]
				: null;

		exitCompletedRef.current = false;

		// Phase 1: Run async persistence gate before starting exit animation.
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
			if (!ok) return;
		}

		// Phase 2: Play the confirmed exit animation, synced to the exact completion frame.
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
		triggerAction: (action: LedgerUpdateRequestAction) => {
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

				{isTearingOut && exitingState ? (
					<CrumpleTrashAnimation
						request={activeRequest}
						currency={currency}
						locale={locale}
						exitingAction={exitingState.action}
						hasCancelHandler={Boolean(onCancel)}
						onAnimationComplete={() =>
							completeExit(
								exitingState.action,
								exitingState.request.id,
								Boolean(exitingState.underneathRequest),
							)
						}
					/>
				) : (
					<div
						ref={cardRef}
						{...swipeHandlers}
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
							tearSeed={hashStringToSeed(activeRequest.id)}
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
