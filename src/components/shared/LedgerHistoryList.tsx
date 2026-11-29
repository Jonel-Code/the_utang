import {
	ArrowLeftRight,
	ArrowUpRight,
	Check,
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	Circle,
	Clock,
	PenTool,
	Sparkles,
} from "lucide-react";
import {
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { cn } from "#/lib/utils";
import {
	type LedgerHistoryController,
	useOptionalLedgerDeskController,
	useOptionalStoreSnapshot,
} from "./controllers";
import {
	formatEntryDate,
	formatLedgerCurrency,
	getEntryPaymentProgress,
	getFriendAvatarTone,
	getInitials,
	getSignedAmountForEntry,
	type LedgerEntryType,
	type LedgerHistoryEntry,
} from "./ledger.types";
import { ReceiptPaper } from "./ReceiptPaper";

const useIsomorphicLayoutEffect =
	typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type LedgerHistoryFilter = "all" | LedgerEntryType;

export interface LedgerHistoryListProps {
	/** Optional external controller for scripting & configuring hooks outside JSX */
	controller?: LedgerHistoryController;
	/** Activity rows ordered newest-first (falls back to controller state when omitted) */
	entries?: LedgerHistoryEntry[];
	/** ISO 4217 currency code */
	currency?: string;
	/** BCP 47 locale for currency and dates */
	locale?: string;
	/** Section title */
	title?: string;
	/** Controlled active filter (optional) */
	activeFilter?: LedgerHistoryFilter;
	/** Default filter when uncontrolled */
	defaultFilter?: LedgerHistoryFilter;
	/** Entry id expanded by default (useful for highlighting multi-part payments) */
	defaultExpandedId?: string | null;
	/** Entry id that was just accepted from a receipt — plays an ink-writing animation */
	newlyAddedEntryId?: string | null;
	/** Monotonic counter so updating the same entry twice replays the ink-writing animation */
	newlyAddedEntryNonce?: number;
	/** Callback when filter tab changes */
	onFilterChange?: (filter: LedgerHistoryFilter) => void;
	/** Show filter tabs */
	showFilterTabs?: boolean;
	/** Entries per notebook page before paginating (defaults to 4) */
	pageSize?: number;
	/** Legacy alias for pageSize */
	maxItems?: number;
	/** Loading skeleton state */
	isLoading?: boolean;
	/** Empty state message */
	emptyTitle?: string;
	/** Triggered when a user taps a row */
	onSelectEntry?: (entry: LedgerHistoryEntry) => void;
	/** Optional callback to log a partial or full payment on an open entry */
	onRecordPayment?: (entry: LedgerHistoryEntry) => void;
	/** Optional callback to jump directly to a pending ledger update request slip */
	onSelectPendingRequest?: (requestId: string) => void;
	/** Triggered when a user clicks "Show all" (only if pagination is disabled) */
	onViewAll?: () => void;
	className?: string;
}

const FILTER_OPTIONS: { value: LedgerHistoryFilter; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "credit", label: "Lent" },
	{ value: "borrow", label: "Borrowed" },
	{ value: "repayment", label: "Paid back" },
];

function buildPencilStrokePaths(seedKey: string): {
	primary: string;
	secondary: string;
} {
	let seed = 0;
	for (let i = 0; i < seedKey.length; i += 1) {
		seed = (seed * 31 + seedKey.charCodeAt(i)) % 10000;
	}
	const rand = (n: number) => {
		const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
		return x - Math.floor(x);
	};

	const clampX = (x: number) => Math.max(2, Math.min(398, x));
	const clampY = (y: number) => Math.max(3, Math.min(41, y));

	// Primary pass: continuous hand-drawn scribble in the backslash (\) direction
	// Each downstroke slashes top-left -> bottom-right (\), then flicks steeply back up
	// to start the next backslash stroke across the row.
	const primaryPts: string[] = [];
	const secondaryPts: string[] = [];

	let cursorX = 4 + rand(1) * 6;
	let topY = clampY(7 + rand(2) * 5);
	primaryPts.push(`M ${cursorX.toFixed(1)} ${topY.toFixed(1)}`);

	let idx = 0;
	while (cursorX < 378 && idx < 28) {
		idx += 1;
		// Backslash downstroke (\): top-left to bottom-right
		const slashDx = 17 + rand(idx * 11 + 3) * 9; // 17–26px right
		const botX = clampX(cursorX + slashDx);
		const botY = clampY(31 + rand(idx * 13 + 7) * 7.5); // 31–38.5

		const downCtrlX = (cursorX + botX) * 0.5 + (rand(idx * 17 + 5) - 0.5) * 4;
		const downCtrlY = (topY + botY) * 0.5 + (rand(idx * 19 + 9) - 0.5) * 3.5;
		primaryPts.push(
			`Q ${downCtrlX.toFixed(1)} ${downCtrlY.toFixed(1)}, ${botX.toFixed(1)} ${botY.toFixed(1)}`,
		);

		// Advance to next top peak (usually slightly left of botX so strokes overlap like a fast scribble)
		const step = 13 + rand(idx * 23 + 11) * 7.5; // 13–20.5
		const nextX = cursorX + step;
		if (nextX >= 384) {
			break;
		}
		const nextTopY = clampY(6.5 + rand(idx * 29 + 13) * 6.5);

		// Quick upward return flick to the next top-left start point
		const upCp1x = clampX(botX + 1.5 + rand(idx * 31 + 17) * 3.5);
		const upCp1y = clampY(botY - 6 - rand(idx * 37 + 19) * 5);
		const upCp2x = clampX(nextX - 2 - rand(idx * 41 + 23) * 3.5);
		const upCp2y = clampY(nextTopY + 5 + rand(idx * 43 + 29) * 5);
		primaryPts.push(
			`C ${upCp1x.toFixed(1)} ${upCp1y.toFixed(1)}, ${upCp2x.toFixed(1)} ${upCp2y.toFixed(1)}, ${nextX.toFixed(1)} ${nextTopY.toFixed(1)}`,
		);

		// Secondary pass: lighter, slightly wider backslash (\) accents on alternating strokes
		if (idx % 2 === 1 && rand(idx * 47 + 31) > 0.22) {
			const sStartX = clampX(cursorX - 2 + rand(idx * 53 + 3) * 5);
			const sStartY = clampY(topY - 1.5 + rand(idx * 59 + 5) * 4);
			const sEndX = clampX(sStartX + slashDx + 2 + rand(idx * 61 + 7) * 5);
			const sEndY = clampY(botY + (rand(idx * 67 + 11) - 0.5) * 4);
			const sMidX = (sStartX + sEndX) * 0.5 + (rand(idx * 71 + 13) - 0.5) * 3;
			const sMidY = (sStartY + sEndY) * 0.5 + (rand(idx * 73 + 17) - 0.5) * 3;
			secondaryPts.push(
				`M ${sStartX.toFixed(1)} ${sStartY.toFixed(1)} Q ${sMidX.toFixed(1)} ${sMidY.toFixed(1)}, ${sEndX.toFixed(1)} ${sEndY.toFixed(1)}`,
			);
		}

		cursorX = nextX;
		topY = nextTopY;
	}

	return {
		primary: primaryPts.join(" "),
		secondary: secondaryPts.join(" "),
	};
}

function getEntryStorySummary(
	entry: LedgerHistoryEntry,
	currency: string,
	locale: string,
): string {
	const firstName =
		entry.counterpartyName.trim().split(/\s+/)[0] || entry.counterpartyName;
	const progress = getEntryPaymentProgress(entry);

	const pendingSuffix = progress.hasPendingPayments
		? (() => {
				const pendingText = formatLedgerCurrency(
					progress.pendingAmount,
					currency,
					locale,
					{ compactDecimals: true },
				);
				const projectedText =
					progress.projectedRemainingAmount === 0
						? "all even once accepted"
						: `${formatLedgerCurrency(
								progress.projectedRemainingAmount,
								currency,
								locale,
								{ compactDecimals: true },
							)} left once accepted`;
				return ` · ${pendingText} pending (${projectedText})`;
			})()
		: "";

	if (progress.hasPayments) {
		const paidText = formatLedgerCurrency(
			progress.paidAmount,
			currency,
			locale,
			{ compactDecimals: true },
		);
		const totalText = formatLedgerCurrency(
			progress.totalAmount,
			currency,
			locale,
			{ compactDecimals: true },
		);
		const leftText = formatLedgerCurrency(
			progress.remainingAmount,
			currency,
			locale,
			{ compactDecimals: true },
		);
		const confirmedPayments = (entry.payments ?? []).filter(
			(p) => p.status !== "pending",
		);
		const hasOffsets = confirmedPayments.some((p) => p.kind === "offset");
		const hasDirectPayments = confirmedPayments.some(
			(p) => p.kind !== "offset",
		);
		const payer =
			entry.type === "borrow" ? "You paid back" : `${firstName} paid back`;

		if (hasOffsets && !hasDirectPayments) {
			if (progress.remainingAmount === 0) {
				return `Consolidated ${totalText} across tabs · all even`;
			}
			return `Offset ${paidText} of ${totalText} across tabs · ${leftText} left${pendingSuffix}`;
		}

		if (hasOffsets && hasDirectPayments) {
			if (progress.remainingAmount === 0) {
				return `Paid & offset all ${totalText} · all even`;
			}
			return `Paid & offset ${paidText} of ${totalText} · ${leftText} left${pendingSuffix}`;
		}

		if (progress.remainingAmount === 0) {
			return `${payer} all ${totalText} · all even`;
		}
		return `${payer} ${paidText} of ${totalText} · ${leftText} left${pendingSuffix}`;
	}

	const action =
		entry.type === "credit"
			? `You covered ${firstName}`
			: entry.type === "borrow"
				? `${firstName} covered you`
				: `${firstName} paid you back`;

	if (entry.status === "disputed") {
		return `${action} · needs a quick double-check`;
	}
	if (entry.status === "settled" || entry.type === "repayment") {
		return `${action} · all even`;
	}
	if (progress.hasPendingPayments) {
		return `${action}${pendingSuffix}`;
	}
	return `${action} · still open`;
}

export function LedgerHistoryList({
	controller: propController,
	entries: propEntries,
	currency: propCurrency,
	locale: propLocale,
	title = "Recent",
	activeFilter: controlledFilter,
	defaultFilter = "all",
	defaultExpandedId = null,
	newlyAddedEntryId: propNewlyAddedEntryId,
	newlyAddedEntryNonce: propNewlyAddedEntryNonce,
	onFilterChange: propOnFilterChange,
	showFilterTabs = true,
	pageSize,
	maxItems,
	isLoading: propIsLoading,
	emptyTitle = "Nothing written down yet — split dinner or coffee to start.",
	onSelectEntry: propOnSelectEntry,
	onRecordPayment: propOnRecordPayment,
	onSelectPendingRequest: propOnSelectPendingRequest,
	className,
}: LedgerHistoryListProps) {
	const deskController = useOptionalLedgerDeskController();
	const controller = propController ?? deskController?.history;
	const controllerState = useOptionalStoreSnapshot(controller?.store);
	const controllerHooks = controller?.getHooks();

	const entries = propEntries ?? controllerState?.entries ?? [];
	const currency = propCurrency ?? controllerState?.currency ?? "USD";
	const locale = propLocale ?? controllerState?.locale ?? "en-US";
	const isLoading = propIsLoading ?? controllerState?.isLoading ?? false;
	const newlyAddedEntryId =
		propNewlyAddedEntryId !== undefined
			? propNewlyAddedEntryId
			: (controllerState?.highlightedEntry?.id ?? null);
	const newlyAddedEntryNonce =
		propNewlyAddedEntryNonce !== undefined
			? propNewlyAddedEntryNonce
			: (controllerState?.highlightedEntry?.nonce ?? 0);

	const onSelectEntry = propOnSelectEntry ?? controllerHooks?.onSelectEntry;
	const onRecordPayment =
		propOnRecordPayment ?? controllerHooks?.onRecordPayment;
	const onSelectPendingRequest =
		propOnSelectPendingRequest ?? controllerHooks?.onSelectPendingRequest;

	const [internalFilter, setInternalFilter] =
		useState<LedgerHistoryFilter>(defaultFilter);
	const [internalExpandedId, setInternalExpandedId] = useState<string | null>(
		defaultExpandedId,
	);
	const [currentPage, setCurrentPage] = useState(1);
	const [animatingHighlight, setAnimatingHighlight] = useState<{
		id: string;
		nonce: number;
	} | null>(
		newlyAddedEntryId
			? { id: newlyAddedEntryId, nonce: newlyAddedEntryNonce }
			: null,
	);
	const [flipState, setFlipState] = useState<{
		direction: "next" | "prev";
		fromPage: number;
		toPage: number;
		id: number;
	} | null>(null);
	const flipCounterRef = useRef(0);
	const flipTimerRef = useRef<number | null>(null);
	const newEntryTimerRef = useRef<number | null>(null);
	const lastPlayedHighlightKeyRef = useRef<string | null>(null);
	const lastPageCommandNonceRef = useRef<number>(
		controllerState?.pageCommand?.nonce ?? 0,
	);
	const pageTurnHandlerRef = useRef<((page: number) => void) | null>(null);
	const pencilFilterId = `pencil-grain-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

	const activeFilter =
		controlledFilter ?? controllerState?.activeFilter ?? internalFilter;
	const prevFilterRef = useRef<LedgerHistoryFilter>(activeFilter);
	const expandedId = controllerState
		? controllerState.expandedId
		: internalExpandedId;
	const setExpandedId = (next: string | null) => {
		if (controller) {
			controller.expand(next);
		} else {
			setInternalExpandedId(next);
		}
	};
	const resolvedPageSize = Math.max(1, pageSize ?? maxItems ?? 4);

	const filteredEntries = useMemo(() => {
		if (activeFilter === "all") return entries;
		return entries.filter((entry) => entry.type === activeFilter);
	}, [entries, activeFilter]);

	const totalPages = Math.max(
		1,
		Math.ceil(filteredEntries.length / resolvedPageSize),
	);
	const safePage = Math.min(currentPage, totalPages);

	const getEntriesForPage = (pageNum: number) => {
		const start = (pageNum - 1) * resolvedPageSize;
		return filteredEntries.slice(start, start + resolvedPageSize);
	};

	const clearFlipTimer = () => {
		if (flipTimerRef.current !== null) {
			window.clearTimeout(flipTimerRef.current);
			flipTimerRef.current = null;
		}
	};

	const finishFlip = (flipId: number) => {
		clearFlipTimer();
		setFlipState((prev) => (prev?.id === flipId ? null : prev));
	};

	const clearNewEntryAnimation = () => {
		if (newEntryTimerRef.current !== null) {
			window.clearTimeout(newEntryTimerRef.current);
			newEntryTimerRef.current = null;
		}
		setAnimatingHighlight(null);
	};

	useIsomorphicLayoutEffect(() => {
		if (prevFilterRef.current === activeFilter) return;
		prevFilterRef.current = activeFilter;
		setCurrentPage(1);
		setFlipState(null);
		if (flipTimerRef.current !== null) {
			window.clearTimeout(flipTimerRef.current);
			flipTimerRef.current = null;
		}
	}, [activeFilter]);

	useIsomorphicLayoutEffect(() => {
		if (!newlyAddedEntryId) {
			lastPlayedHighlightKeyRef.current = null;
			setAnimatingHighlight(null);
			return;
		}

		// Wait until the highlighted entry actually exists in the current filtered list
		const entryIndex = filteredEntries.findIndex(
			(entry) => entry.id === newlyAddedEntryId,
		);
		if (entryIndex < 0) {
			return;
		}

		const highlightKey = `${newlyAddedEntryId}:${newlyAddedEntryNonce}`;
		if (lastPlayedHighlightKeyRef.current === highlightKey) {
			return;
		}
		lastPlayedHighlightKeyRef.current = highlightKey;

		const targetPage = Math.floor(entryIndex / resolvedPageSize) + 1;
		setCurrentPage(targetPage);
		setFlipState(null);
		if (flipTimerRef.current !== null) {
			window.clearTimeout(flipTimerRef.current);
			flipTimerRef.current = null;
		}

		if (newEntryTimerRef.current !== null) {
			window.clearTimeout(newEntryTimerRef.current);
		}
		setAnimatingHighlight({
			id: newlyAddedEntryId,
			nonce: newlyAddedEntryNonce,
		});

		const timer = window.setTimeout(() => {
			setAnimatingHighlight(null);
			if (newEntryTimerRef.current === timer) {
				newEntryTimerRef.current = null;
			}
		}, 1500);
		newEntryTimerRef.current = timer;
	}, [
		newlyAddedEntryId,
		newlyAddedEntryNonce,
		filteredEntries,
		resolvedPageSize,
	]);

	useEffect(() => {
		return () => {
			if (flipTimerRef.current !== null) {
				window.clearTimeout(flipTimerRef.current);
				flipTimerRef.current = null;
			}
			if (newEntryTimerRef.current !== null) {
				window.clearTimeout(newEntryTimerRef.current);
				newEntryTimerRef.current = null;
			}
		};
	}, []);

	useEffect(() => {
		const cmd = controllerState?.pageCommand;
		if (!cmd || cmd.nonce <= lastPageCommandNonceRef.current) return;
		lastPageCommandNonceRef.current = cmd.nonce;
		pageTurnHandlerRef.current?.(cmd.page);
	}, [controllerState?.pageCommand]);

	const handleFilterSelect = (filter: LedgerHistoryFilter) => {
		setInternalFilter(filter);
		setCurrentPage(1);
		setFlipState(null);
		clearFlipTimer();
		clearNewEntryAnimation();
		if (controller) {
			controller.setFilter(filter);
		}
		propOnFilterChange?.(filter);
	};

	const handlePageTurn = (targetPage: number) => {
		const clamped = Math.min(Math.max(targetPage, 1), totalPages);
		if (clamped === safePage) return;

		const direction: "next" | "prev" = clamped > safePage ? "next" : "prev";
		const prefersReducedMotion =
			typeof window !== "undefined" &&
			window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

		setCurrentPage(clamped);
		setExpandedId(null);
		clearFlipTimer();
		clearNewEntryAnimation();

		if (prefersReducedMotion) {
			setFlipState(null);
			return;
		}

		flipCounterRef.current += 1;
		const nextFlipId = flipCounterRef.current;
		setFlipState({
			direction,
			fromPage: safePage,
			toPage: clamped,
			id: nextFlipId,
		});

		// Safety fallback in case tab is backgrounded and animationend does not fire
		flipTimerRef.current = window.setTimeout(() => {
			finishFlip(nextFlipId);
		}, 850);
	};

	pageTurnHandlerRef.current = handlePageTurn;

	const stackLayers = totalPages >= 3 ? 2 : totalPages === 2 ? 1 : 0;

	const basePage =
		flipState?.direction === "prev"
			? Math.min(flipState.fromPage, totalPages)
			: safePage;
	const leafPage = flipState
		? Math.min(
				flipState.direction === "next" ? flipState.fromPage : flipState.toPage,
				totalPages,
			)
		: null;

	const baseEntries = getEntriesForPage(basePage);
	const leafEntries = leafPage !== null ? getEntriesForPage(leafPage) : null;

	const renderNotebookPageContent = (
		pageNumber: number,
		pageEntries: LedgerHistoryEntry[],
		interactive: boolean,
	) => (
		<>
			{/* Notebook header */}
			<div className="flex flex-wrap items-baseline justify-between gap-3 pl-12 pr-6 pt-5 pb-3.5">
				<div className="flex items-baseline gap-2.5">
					<h2 className="hand-display text-3xl leading-none font-bold tracking-tight text-[var(--notebook-ink)]">
						{title}
					</h2>
					{totalPages > 1 ? (
						<span className="hand-note text-sm text-[var(--notebook-muted)]">
							p. {pageNumber}/{totalPages}
						</span>
					) : null}
				</div>

				{showFilterTabs ? (
					<div
						role="tablist"
						aria-label="Filter recent history"
						className="flex flex-wrap items-center gap-3"
					>
						{FILTER_OPTIONS.map((option) => {
							const isActive = activeFilter === option.value;
							return (
								<button
									key={option.value}
									type="button"
									tabIndex={interactive ? undefined : -1}
									role="tab"
									aria-selected={isActive}
									onClick={
										interactive
											? () => handleFilterSelect(option.value)
											: undefined
									}
									className={cn(
										"cursor-pointer border-b-2 pb-0.5 text-xs font-bold transition-colors",
										isActive
											? "border-[var(--notebook-ink)] text-[var(--notebook-ink)]"
											: "border-transparent text-[var(--notebook-muted)] hover:border-[var(--paper-border-strong)] hover:text-[var(--notebook-ink)]",
									)}
								>
									{option.label}
								</button>
							);
						})}
					</div>
				) : null}
			</div>

			<div
				className="ml-12 mr-6 border-t border-[var(--paper-border-strong)]"
				aria-hidden="true"
			/>

			<div className="grid">
				{/* Invisible sizer maintaining exact height of `resolvedPageSize` rows across all pages */}
				<ul
					aria-hidden="true"
					className="pointer-events-none invisible col-start-1 row-start-1 min-w-0 select-none divide-y divide-transparent pl-11 pr-4 py-1"
				>
					{Array.from(
						{ length: resolvedPageSize },
						(_, index) => `sizer-row-${index + 1}`,
					).map((slotKey) => (
						<li key={slotKey} className="py-1">
							<div className="px-2 py-2.5">
								<div className="flex items-center justify-between gap-3">
									<div className="flex min-w-0 items-center gap-3">
										<span className="h-8 w-8 shrink-0 border border-transparent" />
										<div className="min-w-0">
											<p className="text-sm font-bold">&nbsp;</p>
											<p className="hand-note text-[0.95rem]">&nbsp;</p>
										</div>
									</div>
									<div className="shrink-0 text-right">
										<p className="hand-display text-2xl leading-none font-bold">
											&nbsp;
										</p>
										<p className="mt-0.5 text-xs">&nbsp;</p>
									</div>
								</div>
							</div>
						</li>
					))}
				</ul>

				<div className="col-start-1 row-start-1 flex min-w-0 flex-col">
					{isLoading ? (
						<output
							aria-busy={interactive ? "true" : undefined}
							aria-label={interactive ? "Loading recent history" : undefined}
							className="block space-y-3 pl-12 pr-6 py-4"
						>
							{[0, 1, 2].map((skeleton) => (
								<div
									key={skeleton}
									className="flex animate-pulse items-center justify-between gap-4 py-2"
								>
									<div className="flex items-center gap-3">
										<div className="h-8 w-8 bg-black/10 dark:bg-white/10" />
										<div className="space-y-2">
											<div className="h-3.5 w-28 bg-black/10 dark:bg-white/10" />
											<div className="h-3 w-40 bg-black/5 dark:bg-white/5" />
										</div>
									</div>
									<div className="h-4 w-16 bg-black/10 dark:bg-white/10" />
								</div>
							))}
						</output>
					) : pageEntries.length === 0 ? (
						<div className="flex flex-1 flex-col items-center justify-center pl-12 pr-6 py-10 text-center">
							<Sparkles
								className="h-5 w-5 text-[var(--notebook-muted)]"
								aria-hidden="true"
							/>
							<p className="hand-note mt-2.5 max-w-xs text-base text-[var(--notebook-muted)]">
								{activeFilter === "all" ? emptyTitle : "Nothing on this page."}
							</p>
						</div>
					) : (
						<ul className="divide-y divide-dashed divide-[var(--paper-border)] pl-11 pr-4 py-1">
							{pageEntries.map((entry) => {
								const progress = getEntryPaymentProgress(entry);
								const effectiveAmount = progress.hasPayments
									? progress.remainingAmount
									: entry.amount;
								const signedAmount = getSignedAmountForEntry(
									entry.type,
									effectiveAmount,
								);
								const isExpanded = interactive && expandedId === entry.id;
								const isCleared =
									entry.status === "settled" ||
									(progress.hasPayments && progress.remainingAmount === 0);
								const isNewlyWritten =
									interactive &&
									animatingHighlight !== null &&
									entry.id === animatingHighlight.id;
								const highlightNonce = isNewlyWritten
									? animatingHighlight.nonce
									: 0;
								const avatarTone = getFriendAvatarTone(entry.counterpartyName);

								return (
									<li
										key={
											isNewlyWritten
												? `${entry.id}-write-${highlightNonce}`
												: entry.id
										}
										onAnimationEnd={
											isNewlyWritten
												? (event) => {
														if (event.target === event.currentTarget) {
															clearNewEntryAnimation();
														}
													}
												: undefined
										}
										className={cn(
											"relative py-1",
											isNewlyWritten && "notebook-fresh-ink-glow",
										)}
									>
										{isNewlyWritten ? (
											<span
												aria-hidden="true"
												className="notebook-pen-glide pointer-events-none absolute top-1/2 z-20 -mt-2 text-[var(--paper-ink)]"
											>
												<PenTool className="h-4 w-4" />
											</span>
										) : null}
										<button
											type="button"
											tabIndex={interactive ? undefined : -1}
											aria-expanded={interactive ? isExpanded : undefined}
											onClick={
												interactive
													? () => {
															setExpandedId(isExpanded ? null : entry.id);
															onSelectEntry?.(entry);
														}
													: undefined
											}
											className={cn(
												"block w-full cursor-pointer px-2 py-2.5 text-left transition-colors hover:bg-[var(--notebook-paper-alt)]/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--paper-ink)]",
												isNewlyWritten && "notebook-ink-write",
											)}
										>
											<div
												className={cn(
													"relative flex items-center justify-between gap-3",
													isCleared && "opacity-85",
												)}
											>
												{/* Hand-drawn wavy graphite pencil scribble cross-out for cleared items */}
												{isCleared
													? (() => {
															const strokes = buildPencilStrokePaths(entry.id);
															return (
																<svg
																	aria-hidden="true"
																	viewBox="0 0 400 44"
																	preserveAspectRatio="none"
																	className={cn(
																		"pointer-events-none absolute right-6 left-0 top-1/2 z-10 h-10 w-[calc(100%-1.5rem)] -translate-y-1/2 text-[var(--notebook-ink)]",
																		isNewlyWritten && "pencil-cross-draw",
																	)}
																>
																	<g filter={`url(#${pencilFilterId})`}>
																		<path
																			d={strokes.primary}
																			fill="none"
																			stroke="currentColor"
																			strokeOpacity="0.52"
																			strokeWidth="1.75"
																			strokeLinecap="round"
																			strokeLinejoin="round"
																		/>
																		<path
																			d={strokes.secondary}
																			fill="none"
																			stroke="currentColor"
																			strokeOpacity="0.3"
																			strokeWidth="1.2"
																			strokeLinecap="round"
																			strokeLinejoin="round"
																		/>
																	</g>
																</svg>
															);
														})()
													: null}

												<div className="flex min-w-0 items-center gap-3">
													<span
														className={cn(
															"flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--paper-border-strong)] text-[11px] font-bold",
															avatarTone,
														)}
													>
														{getInitials(entry.counterpartyName)}
													</span>
													<div className="min-w-0">
														<p className="truncate text-sm font-bold text-[var(--notebook-ink)]">
															{entry.counterpartyName}
														</p>
														<p className="hand-note truncate text-[0.95rem] text-[var(--notebook-muted)]">
															{entry.note}
														</p>
													</div>
												</div>

												{/* Dotted notebook leader line */}
												<span
													aria-hidden="true"
													className={cn(
														"hidden h-px flex-1 border-b border-dotted border-[var(--paper-border-strong)] sm:block",
														isCleared && "opacity-25",
													)}
												/>

												<div className="flex shrink-0 items-center gap-2 text-right">
													<div>
														{progress.hasPayments ? (
															<>
																<p
																	className={cn(
																		"hand-display text-2xl leading-none font-bold tabular-nums",
																		progress.remainingAmount === 0
																			? "text-[var(--notebook-muted)]"
																			: signedAmount >= 0
																				? "notebook-amount-credit text-[var(--notebook-credit)]"
																				: "notebook-amount-borrow text-[var(--notebook-borrow)]",
																	)}
																>
																	{progress.remainingAmount === 0
																		? formatLedgerCurrency(
																				progress.totalAmount,
																				currency,
																				locale,
																				{ compactDecimals: true },
																			)
																		: `${formatLedgerCurrency(
																				progress.remainingAmount,
																				currency,
																				locale,
																				{ compactDecimals: true },
																			)} left`}
																</p>
																<p className="mt-1 text-xs font-medium text-[var(--notebook-muted)] tabular-nums">
																	{progress.remainingAmount === 0
																		? "All paid"
																		: progress.hasPendingPayments
																			? progress.projectedRemainingAmount === 0
																				? `${formatLedgerCurrency(
																						progress.pendingAmount,
																						currency,
																						locale,
																						{ compactDecimals: true },
																					)} pending · all even if okayed`
																				: `${formatLedgerCurrency(
																						progress.pendingAmount,
																						currency,
																						locale,
																						{ compactDecimals: true },
																					)} pending · ${formatLedgerCurrency(
																						progress.projectedRemainingAmount,
																						currency,
																						locale,
																						{ compactDecimals: true },
																					)} left`
																			: `of ${formatLedgerCurrency(
																					progress.totalAmount,
																					currency,
																					locale,
																					{ compactDecimals: true },
																				)}`}
																</p>
															</>
														) : (
															<>
																<p
																	className={cn(
																		"hand-display text-2xl leading-none font-bold tabular-nums",
																		isCleared
																			? "text-[var(--notebook-muted)]"
																			: signedAmount >= 0
																				? "notebook-amount-credit text-[var(--notebook-credit)]"
																				: "notebook-amount-borrow text-[var(--notebook-borrow)]",
																	)}
																>
																	{formatLedgerCurrency(
																		signedAmount,
																		currency,
																		locale,
																		{ showSign: true, compactDecimals: true },
																	)}
																</p>
																{progress.hasPendingPayments && !isCleared ? (
																	<p className="mt-1 inline-flex items-center justify-end gap-1 text-[11px] font-semibold text-[var(--notebook-borrow)] tabular-nums">
																		<Clock
																			className="h-3 w-3 shrink-0"
																			aria-hidden="true"
																		/>
																		<span>
																			{progress.projectedRemainingAmount === 0
																				? `${formatLedgerCurrency(
																						progress.pendingAmount,
																						currency,
																						locale,
																						{ compactDecimals: true },
																					)} pending → all even`
																				: `${formatLedgerCurrency(
																						progress.pendingAmount,
																						currency,
																						locale,
																						{ compactDecimals: true },
																					)} pending → ${formatLedgerCurrency(
																						progress.projectedRemainingAmount,
																						currency,
																						locale,
																						{ compactDecimals: true },
																					)} left`}
																		</span>
																	</p>
																) : (
																	<p className="mt-1 text-xs font-medium text-[var(--notebook-muted)]">
																		{formatEntryDate(entry.occurredAt, locale)}
																	</p>
																)}
															</>
														)}
													</div>
													<ChevronDown
														className={cn(
															"h-4 w-4 text-[var(--notebook-muted)] transition-transform duration-200",
															isExpanded && "rotate-180",
														)}
														aria-hidden="true"
													/>
												</div>
											</div>
										</button>

										{isExpanded ? (
											<div className="mx-2 mt-1 mb-2 space-y-2.5 border-l-2 border-dashed border-[var(--paper-border-strong)] bg-[var(--notebook-paper-alt)]/75 px-3.5 py-2.5 text-xs text-[var(--notebook-muted)] sm:ml-11">
												<p className="hand-note text-sm font-medium text-[var(--notebook-ink)]">
													{getEntryStorySummary(entry, currency, locale)}
												</p>

												{progress.hasPayments || progress.hasPendingPayments ? (
													<>
														<div
															role="img"
															aria-label={
																progress.hasPendingPayments
																	? `${Math.round(progress.progressPercent)}% confirmed, ${Math.round(progress.pendingProgressPercent)}% pending`
																	: `${Math.round(progress.progressPercent)}% paid back`
															}
															className="flex h-2 w-full overflow-hidden border border-[var(--paper-border-strong)] bg-[var(--notebook-paper)]"
														>
															{progress.progressPercent > 0 ? (
																<div
																	className="h-full bg-[var(--notebook-credit)] transition-[width] duration-300"
																	style={{
																		width: `${progress.progressPercent}%`,
																	}}
																/>
															) : null}
															{progress.pendingProgressPercent > 0 ? (
																<div
																	className="h-full transition-[width] duration-300"
																	style={{
																		width: `${progress.pendingProgressPercent}%`,
																		backgroundImage:
																			"repeating-linear-gradient(135deg, color-mix(in oklab, var(--notebook-borrow) 68%, transparent) 0 4px, color-mix(in oklab, var(--notebook-borrow) 26%, transparent) 4px 8px)",
																	}}
																/>
															) : null}
														</div>

														<ul className="space-y-1.5 pt-0.5">
															{entry.payments?.map((payment) => {
																const isOffset = payment.kind === "offset";
																const isPendingPayment =
																	payment.status === "pending";
																const pendingRequestId =
																	isPendingPayment && payment.sourceRequestId
																		? payment.sourceRequestId
																		: null;
																const canNavigateToRequest = Boolean(
																	interactive &&
																		pendingRequestId &&
																		onSelectPendingRequest,
																);

																const rowInner = (
																	<>
																		<span className="flex min-w-0 items-center gap-2">
																			<span
																				className={cn(
																					"flex h-4 w-4 shrink-0 items-center justify-center border",
																					isPendingPayment
																						? "border-dashed border-[var(--notebook-borrow)]/70 bg-[var(--notebook-borrow)]/15 text-[var(--notebook-borrow)]"
																						: isOffset
																							? "border-[var(--notebook-borrow)]/55 bg-[var(--notebook-borrow)]/15 text-[var(--notebook-borrow)]"
																							: "border-[var(--notebook-credit)]/50 bg-[var(--notebook-credit)]/15 text-[var(--notebook-credit)]",
																				)}
																			>
																				{isPendingPayment ? (
																					<Clock
																						className="h-2.5 w-2.5 stroke-[2.5]"
																						aria-hidden="true"
																					/>
																				) : isOffset ? (
																					<ArrowLeftRight
																						className="h-2.5 w-2.5 stroke-[2.5]"
																						aria-hidden="true"
																					/>
																				) : (
																					<Check
																						className="h-2.5 w-2.5 stroke-[2.5]"
																						aria-hidden="true"
																					/>
																				)}
																			</span>
																			<span className="truncate text-[var(--notebook-ink)]">
																				{isPendingPayment
																					? isOffset
																						? "Pending offset "
																						: "Pending "
																					: isOffset
																						? "Offset "
																						: "Paid "}
																				<span
																					className={cn(
																						"font-extrabold tabular-nums",
																						canNavigateToRequest &&
																							"text-[var(--notebook-borrow)] underline decoration-dashed underline-offset-2",
																					)}
																				>
																					{formatLedgerCurrency(
																						payment.amount,
																						currency,
																						locale,
																						{ compactDecimals: true },
																					)}
																				</span>
																				{payment.note
																					? ` · ${payment.note}`
																					: ""}
																			</span>
																		</span>
																		<span className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-[var(--notebook-muted)]">
																			{isPendingPayment ? (
																				<span className="inline-flex items-center gap-0.5 border border-dashed border-[var(--notebook-borrow)]/65 bg-[var(--notebook-borrow)]/15 px-1.5 py-0.5 text-[10px] font-bold text-[var(--notebook-borrow)] uppercase transition-colors group-hover/pending:bg-[var(--notebook-borrow)]/25">
																					{canNavigateToRequest
																						? "Review"
																						: "Pending"}
																					{canNavigateToRequest ? (
																						<ArrowUpRight
																							className="h-2.5 w-2.5 stroke-[2.5]"
																							aria-hidden="true"
																						/>
																					) : null}
																				</span>
																			) : null}
																			<span>
																				{formatEntryDate(
																					payment.paidAt,
																					locale,
																				)}
																			</span>
																		</span>
																	</>
																);

																return (
																	<li key={payment.id}>
																		{canNavigateToRequest &&
																		pendingRequestId ? (
																			<button
																				type="button"
																				onClick={() =>
																					onSelectPendingRequest?.(
																						pendingRequestId,
																					)
																				}
																				title="Jump to pending update request"
																				className="group/pending -mx-1.5 flex w-[calc(100%+0.75rem)] cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-[var(--notebook-borrow)]/12 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--notebook-borrow)]"
																			>
																				{rowInner}
																			</button>
																		) : (
																			<div
																				className={cn(
																					"flex items-center justify-between gap-2 py-0.5",
																					isPendingPayment && "opacity-90",
																				)}
																			>
																				{rowInner}
																			</div>
																		)}
																	</li>
																);
															})}

															{progress.remainingAmount > 0 ? (
																<li className="flex items-center justify-between gap-2 pt-0.5 font-medium text-[var(--notebook-ink)]/90">
																	<span className="flex flex-wrap items-center gap-2">
																		<Circle
																			className="h-3.5 w-3.5 shrink-0 text-[var(--notebook-muted)]"
																			aria-hidden="true"
																		/>
																		<span>
																			<span className="font-extrabold text-[var(--notebook-ink)] tabular-nums">
																				{formatLedgerCurrency(
																					progress.remainingAmount,
																					currency,
																					locale,
																					{ compactDecimals: true },
																				)}
																			</span>{" "}
																			still left
																			{progress.hasPendingPayments ? (
																				<span className="font-semibold text-[var(--notebook-borrow)] tabular-nums">
																					{" "}
																					·{" "}
																					{progress.projectedRemainingAmount ===
																					0
																						? "all even once accepted"
																						: `${formatLedgerCurrency(
																								progress.projectedRemainingAmount,
																								currency,
																								locale,
																								{ compactDecimals: true },
																							)} left once accepted`}
																				</span>
																			) : null}
																		</span>
																	</span>
																</li>
															) : null}
														</ul>
													</>
												) : null}
											</div>
										) : null}
										{isExpanded &&
										onRecordPayment &&
										!isCleared &&
										(entry.type === "credit" || entry.type === "borrow") ? (
											<div className="mt-1.5 mb-2 ml-2 flex justify-end px-2 sm:ml-11">
												<button
													type="button"
													onClick={() => onRecordPayment(entry)}
													className="receipt-btn inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--notebook-ink)] px-3.5 py-1.5 text-[11px] font-bold text-[var(--notebook-paper)] transition hover:opacity-90"
												>
													{entry.type === "credit"
														? "Record payment received"
														: "Log repayment"}
												</button>
											</div>
										) : null}
									</li>
								);
							})}
						</ul>
					)}
				</div>
			</div>

			{/* Notebook stack pagination */}
			{totalPages > 1 ? (
				<nav
					aria-label={interactive ? "Notebook pages" : undefined}
					className="mt-2 ml-12 mr-6 flex items-center justify-between gap-3 border-t border-dashed border-[var(--paper-border-strong)] pt-3"
				>
					<button
						type="button"
						tabIndex={interactive ? undefined : -1}
						disabled={pageNumber <= 1}
						onClick={
							interactive ? () => handlePageTurn(safePage - 1) : undefined
						}
						className="receipt-btn inline-flex cursor-pointer items-center gap-1 bg-[var(--notebook-paper-alt)] px-3 py-1.5 text-xs font-bold text-[var(--notebook-ink)] disabled:cursor-not-allowed disabled:opacity-40"
					>
						<ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
						Prev page
					</button>

					<div className="flex items-center gap-1.5">
						{Array.from({ length: totalPages }, (_, index) => {
							const pageNum = index + 1;
							const isCurrent = pageNum === pageNumber;
							return (
								<button
									key={pageNum}
									type="button"
									tabIndex={interactive ? undefined : -1}
									aria-label={interactive ? `Page ${pageNum}` : undefined}
									aria-current={interactive && isCurrent ? "page" : undefined}
									onClick={
										interactive ? () => handlePageTurn(pageNum) : undefined
									}
									className={cn(
										"h-7 min-w-7 cursor-pointer px-1.5 text-xs font-bold transition-colors",
										isCurrent
											? "highlighter-mark highlighter-yellow text-[var(--notebook-ink)] underline decoration-[var(--notebook-ink)] decoration-2 underline-offset-4"
											: "text-[var(--notebook-muted)] hover:text-[var(--notebook-ink)]",
									)}
								>
									{pageNum}
								</button>
							);
						})}
					</div>

					<button
						type="button"
						tabIndex={interactive ? undefined : -1}
						disabled={pageNumber >= totalPages}
						onClick={
							interactive ? () => handlePageTurn(safePage + 1) : undefined
						}
						className="receipt-btn inline-flex cursor-pointer items-center gap-1 bg-[var(--notebook-paper-alt)] px-3 py-1.5 text-xs font-bold text-[var(--notebook-ink)] disabled:cursor-not-allowed disabled:opacity-40"
					>
						Next page
						<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
					</button>
				</nav>
			) : null}
		</>
	);

	return (
		<div
			className={cn(
				"relative w-full",
				stackLayers > 0 && "pb-3 pr-2",
				className,
			)}
		>
			{/* Back sheets in the notebook stack */}
			{stackLayers >= 2 ? (
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 translate-x-[8px] translate-y-[9px] rotate-[1.1deg] border border-[var(--paper-border)] bg-[var(--notebook-paper-alt)] opacity-85 shadow-sm"
				/>
			) : null}
			{stackLayers >= 1 ? (
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 translate-x-[4px] translate-y-[5px] rotate-[0.55deg] border border-[var(--paper-border)] bg-[var(--notebook-paper)] opacity-95 shadow-sm"
				/>
			) : null}

			<div className="notebook-flip-stage relative z-10 w-full">
				{/* Shared graphite-tooth SVG filter for uneven pencil cross-out strokes */}
				<svg
					aria-hidden="true"
					width="0"
					height="0"
					className="pointer-events-none absolute"
				>
					<defs>
						<filter
							id={pencilFilterId}
							x="-5%"
							y="-40%"
							width="110%"
							height="180%"
						>
							<feTurbulence
								type="fractalNoise"
								baseFrequency="0.65 1.8"
								numOctaves="3"
								seed="7"
								result="grain"
							/>
							<feDisplacementMap
								in="SourceGraphic"
								in2="grain"
								scale="2.4"
								xChannelSelector="R"
								yChannelSelector="G"
								result="roughened"
							/>
							<feComponentTransfer in="roughened">
								<feFuncA type="gamma" amplitude="0.95" exponent="1.25" />
							</feComponentTransfer>
						</filter>
					</defs>
				</svg>

				<ReceiptPaper
					paperStyle="notebook"
					ariaLabel={title}
					bodyClassName="pb-4"
				>
					{renderNotebookPageContent(basePage, baseEntries, true)}
				</ReceiptPaper>

				{/* Cast shadow sweeping across the underlying page during a notebook flip */}
				{flipState ? (
					<div
						key={`flip-shadow-${flipState.id}`}
						aria-hidden="true"
						className={cn(
							"pointer-events-none absolute inset-0 z-20",
							flipState.direction === "next"
								? "notebook-flip-shadow-next"
								: "notebook-flip-shadow-prev",
						)}
					/>
				) : null}

				{/* 3-segment flexible notebook leaf bending around the left spine */}
				{flipState && leafPage !== null && leafEntries !== null
					? (() => {
							const isNext = flipState.direction === "next";
							const sheenClass = isNext
								? "notebook-flip-sheen-next"
								: "notebook-flip-sheen-prev";
							const leafContent = renderNotebookPageContent(
								leafPage,
								leafEntries,
								false,
							);

							const renderSliceFaces = (segIndex: 0 | 1 | 2) => {
								const frontLeft = `${-segIndex * 100}%`;
								const backLeft = `${-(2 - segIndex) * 100}%`;
								const seamOverlap = segIndex < 2 ? "-right-[0.5px]" : "right-0";

								return (
									<>
										{/* Front face slice */}
										<div
											className={cn(
												"notebook-flip-face pointer-events-none absolute inset-y-0 left-0 overflow-hidden",
												seamOverlap,
											)}
										>
											<div
												className="notebook-flip-sheet-front font-sans absolute inset-y-0 w-[300%] border border-[var(--paper-border)] pb-4 text-[var(--paper-ink)]"
												style={{ left: frontLeft }}
											>
												{leafContent}
												<div
													className={cn(
														"pointer-events-none absolute inset-0",
														sheenClass,
													)}
												/>
											</div>
										</div>

										{/* Reverse face slice (visible past 90deg) */}
										<div
											className={cn(
												"notebook-flip-face pointer-events-none absolute inset-y-0 left-0 overflow-hidden",
												seamOverlap,
											)}
											style={{ transform: "rotateY(180deg)" }}
										>
											<div
												className="notebook-flip-sheet-back absolute inset-y-0 w-[300%] border border-[var(--paper-border)]"
												style={{ left: backLeft }}
											/>
										</div>
									</>
								);
							};

							return (
								<div
									key={`flip-leaf-${flipState.id}`}
									aria-hidden="true"
									onAnimationEnd={(event) => {
										if (event.target === event.currentTarget) {
											finishFlip(flipState.id);
										}
									}}
									className={cn(
										"notebook-flip-root pointer-events-none absolute inset-y-0 left-0 z-30 w-[33.3334%]",
										isNext
											? "notebook-flip-seg1-next"
											: "notebook-flip-seg1-prev",
									)}
								>
									{renderSliceFaces(0)}

									{/* Middle bending segment */}
									<div
										className={cn(
											"notebook-flip-seg pointer-events-none absolute inset-y-0 left-full w-full",
											isNext
												? "notebook-flip-seg2-next"
												: "notebook-flip-seg2-prev",
										)}
									>
										{renderSliceFaces(1)}

										{/* Outer curling edge segment */}
										<div
											className={cn(
												"notebook-flip-seg pointer-events-none absolute inset-y-0 left-full w-full",
												isNext
													? "notebook-flip-seg3-next"
													: "notebook-flip-seg3-prev",
											)}
										>
											{renderSliceFaces(2)}
										</div>
									</div>
								</div>
							);
						})()
					: null}
			</div>
		</div>
	);
}
