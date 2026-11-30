import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { cn } from "#/lib/utils";
import type { LedgerHistoryEntry, LedgerHistoryFilter } from "../ledger.types";
import { HistoryEntryRow } from "./HistoryEntryRow";
import { FILTER_OPTIONS } from "./historyCopy";

export interface NotebookPageContentProps {
	title: string;
	pageNumber: number;
	totalPages: number;
	safePage: number;
	resolvedPageSize: number;
	pageEntries: LedgerHistoryEntry[];
	activeFilter: LedgerHistoryFilter;
	showFilterTabs: boolean;
	isLoading: boolean;
	emptyTitle: string;
	currency: string;
	locale: string;
	interactive: boolean;
	expandedId: string | null;
	animatingHighlight: { id: string; nonce: number } | null;
	pencilFilterId: string;
	onFilterSelect: (filter: LedgerHistoryFilter) => void;
	onPageTurn: (page: number) => void;
	onToggleEntry: (entry: LedgerHistoryEntry, isExpanded: boolean) => void;
	onClearNewEntryAnimation: () => void;
	onRecordPayment?: (entry: LedgerHistoryEntry) => void;
	onSelectPendingRequest?: (requestId: string) => void;
}

export function NotebookPageContent({
	title,
	pageNumber,
	totalPages,
	safePage,
	resolvedPageSize,
	pageEntries,
	activeFilter,
	showFilterTabs,
	isLoading,
	emptyTitle,
	currency,
	locale,
	interactive,
	expandedId,
	animatingHighlight,
	pencilFilterId,
	onFilterSelect,
	onPageTurn,
	onToggleEntry,
	onClearNewEntryAnimation,
	onRecordPayment,
	onSelectPendingRequest,
}: NotebookPageContentProps) {
	return (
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
										interactive ? () => onFilterSelect(option.value) : undefined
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
								const isExpanded = interactive && expandedId === entry.id;
								const isNewlyWritten =
									interactive &&
									animatingHighlight !== null &&
									entry.id === animatingHighlight.id;
								return (
									<HistoryEntryRow
										key={
											isNewlyWritten
												? `${entry.id}-write-${animatingHighlight.nonce}`
												: entry.id
										}
										entry={entry}
										currency={currency}
										locale={locale}
										interactive={interactive}
										isExpanded={isExpanded}
										isNewlyWritten={isNewlyWritten}
										highlightNonce={
											isNewlyWritten ? animatingHighlight.nonce : 0
										}
										pencilFilterId={pencilFilterId}
										onToggleExpand={() => onToggleEntry(entry, isExpanded)}
										onClearNewEntryAnimation={onClearNewEntryAnimation}
										onRecordPayment={onRecordPayment}
										onSelectPendingRequest={onSelectPendingRequest}
									/>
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
						onClick={interactive ? () => onPageTurn(safePage - 1) : undefined}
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
									onClick={interactive ? () => onPageTurn(pageNum) : undefined}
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
						onClick={interactive ? () => onPageTurn(safePage + 1) : undefined}
						className="receipt-btn inline-flex cursor-pointer items-center gap-1 bg-[var(--notebook-paper-alt)] px-3 py-1.5 text-xs font-bold text-[var(--notebook-ink)] disabled:cursor-not-allowed disabled:opacity-40"
					>
						Next page
						<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
					</button>
				</nav>
			) : null}
		</>
	);
}
