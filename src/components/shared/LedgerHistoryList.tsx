import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "#/lib/utils";
import {
	type LedgerHistoryController,
	useOptionalLedgerDeskController,
	useOptionalStoreSnapshot,
} from "./controllers";
import { NotebookPageContent } from "./history/NotebookPageContent";
import {
	type NotebookFlipState,
	NotebookPageFlipOverlay,
} from "./history/NotebookPageFlipOverlay";
import { PencilGrainFilterDefs } from "./history/pencilCrossOut";
import type { LedgerHistoryEntry, LedgerHistoryFilter } from "./ledger.types";
import { ReceiptPaper } from "./ReceiptPaper";
import { prefersReducedMotion, useIsomorphicLayoutEffect } from "./utils/dom";

export type { LedgerHistoryFilter };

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
	const [flipState, setFlipState] = useState<NotebookFlipState | null>(null);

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

		const entryIndex = filteredEntries.findIndex(
			(entry) => entry.id === newlyAddedEntryId,
		);
		if (entryIndex < 0) return;

		const highlightKey = `${newlyAddedEntryId}:${newlyAddedEntryNonce}`;
		if (lastPlayedHighlightKeyRef.current === highlightKey) return;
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

		setCurrentPage(clamped);
		setExpandedId(null);
		clearFlipTimer();
		clearNewEntryAnimation();

		if (prefersReducedMotion()) {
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

		flipTimerRef.current = window.setTimeout(() => {
			finishFlip(nextFlipId);
		}, 850);
	};

	pageTurnHandlerRef.current = handlePageTurn;

	const handleToggleEntry = (
		entry: LedgerHistoryEntry,
		isExpanded: boolean,
	) => {
		setExpandedId(isExpanded ? null : entry.id);
		onSelectEntry?.(entry);
	};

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

	const sharedPageProps = {
		title,
		totalPages,
		safePage,
		resolvedPageSize,
		activeFilter,
		showFilterTabs,
		isLoading,
		emptyTitle,
		currency,
		locale,
		expandedId,
		animatingHighlight,
		pencilFilterId,
		onFilterSelect: handleFilterSelect,
		onPageTurn: handlePageTurn,
		onToggleEntry: handleToggleEntry,
		onClearNewEntryAnimation: clearNewEntryAnimation,
		onRecordPayment,
		onSelectPendingRequest,
	};

	return (
		<div
			className={cn(
				"relative w-full",
				stackLayers > 0 && "pb-3 pr-2",
				className,
			)}
		>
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
				<PencilGrainFilterDefs filterId={pencilFilterId} />

				<ReceiptPaper
					paperStyle="notebook"
					ariaLabel={title}
					bodyClassName="pb-4"
				>
					<NotebookPageContent
						{...sharedPageProps}
						pageNumber={basePage}
						pageEntries={getEntriesForPage(basePage)}
						interactive
					/>
				</ReceiptPaper>

				{flipState && leafPage !== null ? (
					<NotebookPageFlipOverlay
						flipState={flipState}
						onFinish={finishFlip}
						leafContent={
							<NotebookPageContent
								{...sharedPageProps}
								pageNumber={leafPage}
								pageEntries={getEntriesForPage(leafPage)}
								interactive={false}
							/>
						}
					/>
				) : null}
			</div>
		</div>
	);
}
