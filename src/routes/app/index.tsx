import {
	createFileRoute,
	Link,
	useNavigate,
	useRouterState,
} from "@tanstack/react-router";
import {
	ArrowLeft,
	CheckCircle2,
	Loader2,
	Moon,
	Plus,
	Sun,
	UserPlus,
	Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AddFriendDialog } from "#/components/app/AddFriendDialog";
import { EntryDetailDialog } from "#/components/app/EntryDetailDialog";
import { NewEntryDialog } from "#/components/app/NewEntryDialog";
import {
	formatLedgerCurrency,
	type LedgerEntryType,
	type LedgerHistoryEntry,
	type LedgerHistoryFilter,
	LedgerHistoryList,
	LedgerSummaryCard,
	type LedgerUpdateRequestAction,
	LedgerUpdateRequestCard,
	type SummaryBucket,
} from "#/components/shared";
import {
	approveLedgerRequestFn,
	cancelLedgerRequestFn,
	createLedgerRequestFn,
	createUserFn,
	declineLedgerRequestFn,
	getLedgerOverviewFn,
	recordPartialPaymentFn,
} from "#/server/index.ts";
import type { LedgerOverviewData } from "#/server/services/ledger.service";

export const Route = createFileRoute("/app/")({
	validateSearch: (search: Record<string, unknown>): { as?: string } => ({
		as:
			typeof search.as === "string" && search.as.trim() ? search.as : undefined,
	}),
	loaderDeps: ({ search }) => ({ as: search.as }),
	staleTime: 0,
	gcTime: 0,
	loader: ({ deps }) => getLedgerOverviewFn({ data: { userId: deps.as } }),
	component: AppLedgerPage,
});

interface BufferedActionResult {
	action: LedgerUpdateRequestAction;
	actorUserId: string;
	overview: LedgerOverviewData;
	highlightEntryId?: string;
	consolidatedAmount?: number;
}

function getActionSuccessToast(
	action: LedgerUpdateRequestAction,
	consolidatedAmount?: number,
): string {
	if (action === "approve") {
		if (consolidatedAmount && consolidatedAmount > 0.001) {
			const formatted = formatLedgerCurrency(
				consolidatedAmount,
				"USD",
				"en-US",
				{ compactDecimals: true },
			);
			return `Stamped okay — ${formatted} consolidated against existing tabs.`;
		}
		return "Stamped okay and added to your notebook.";
	}
	if (action === "decline") {
		return "Request turned down.";
	}
	return "Outgoing slip cancelled.";
}

function AppLedgerPage() {
	const loaderData = Route.useLoaderData();
	const navigate = useNavigate({ from: "/app/" });
	const isRouteLoading = useRouterState({ select: (s) => s.isLoading });

	const [overview, setOverview] = useState<LedgerOverviewData>(loaderData);
	const overviewRef = useRef<LedgerOverviewData>(loaderData);

	const [activeFilter, setActiveFilter] = useState<LedgerHistoryFilter>("all");
	const [historyHighlight, setHistoryHighlight] = useState<{
		id: string;
		nonce: number;
	} | null>(null);
	const [requestHighlight, setRequestHighlight] = useState<{
		id: string;
		nonce: number;
	} | null>(null);
	const highlightCounterRef = useRef(0);
	const requestStackRef = useRef<HTMLDivElement | null>(null);

	// Tracks active network operations (sending slips, receiving/accepting requests, adding friends)
	const [isDialogSubmitting, setIsDialogSubmitting] = useState(false);
	const [activeNetworkLabel, setActiveNetworkLabel] = useState<string | null>(
		null,
	);
	const bufferedActionsRef = useRef<Map<string, BufferedActionResult>>(
		new Map(),
	);

	const [newEntryOpen, setNewEntryOpen] = useState(false);
	const [addFriendOpen, setAddFriendOpen] = useState(false);
	const [detailEntry, setDetailEntry] = useState<LedgerHistoryEntry | null>(
		null,
	);
	const [toast, setToast] = useState<{
		kind: "ok" | "error";
		message: string;
	} | null>(null);
	const [isDark, setIsDark] = useState(false);

	const commitOverview = useCallback((next: LedgerOverviewData) => {
		overviewRef.current = next;
		setOverview(next);
	}, []);

	const triggerHistoryHighlight = useCallback((entryId: string) => {
		highlightCounterRef.current += 1;
		setHistoryHighlight({ id: entryId, nonce: highlightCounterRef.current });
	}, []);

	const triggerRequestHighlight = useCallback((requestId: string) => {
		highlightCounterRef.current += 1;
		setRequestHighlight({ id: requestId, nonce: highlightCounterRef.current });
	}, []);

	const handleJumpToPendingRequest = useCallback(
		(requestId: string) => {
			setDetailEntry(null);
			triggerRequestHighlight(requestId);
			const prefersReduced =
				typeof window !== "undefined" &&
				window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
			requestStackRef.current?.scrollIntoView({
				behavior: prefersReduced ? "auto" : "smooth",
				block: "center",
			});
		},
		[triggerRequestHighlight],
	);

	// Sync local overview whenever route loader delivers fresh data (e.g. user switch)
	useEffect(() => {
		commitOverview(loaderData);
		bufferedActionsRef.current.clear();
		setActiveNetworkLabel(null);
		setHistoryHighlight(null);
		setRequestHighlight(null);
		setDetailEntry(null);
		setActiveFilter("all");
	}, [loaderData, commitOverview]);

	useEffect(() => {
		if (typeof document !== "undefined") {
			setIsDark(document.documentElement.classList.contains("dark"));
		}
	}, []);

	useEffect(() => {
		if (!toast) return;
		const timer = window.setTimeout(() => setToast(null), 4500);
		return () => window.clearTimeout(timer);
	}, [toast]);

	const friends = useMemo(
		() => overview.users.filter((u) => u.id !== overview.activeUser.id),
		[overview.users, overview.activeUser.id],
	);

	const summaryBucket: SummaryBucket =
		activeFilter === "credit" || activeFilter === "borrow"
			? activeFilter
			: "all";

	const showToast = useCallback((kind: "ok" | "error", message: string) => {
		setToast({ kind, message });
	}, []);

	const toggleTheme = () => {
		const next = !isDark;
		setIsDark(next);
		if (typeof document !== "undefined") {
			document.documentElement.classList.toggle("dark", next);
		}
		try {
			localStorage.setItem("peer-borrow-theme", next ? "dark" : "light");
		} catch {
			// Ignore storage errors in restricted contexts
		}
	};

	const handleSwitchUser = (nextUserId: string) => {
		setHistoryHighlight(null);
		setRequestHighlight(null);
		setDetailEntry(null);
		setActiveFilter("all");
		void navigate({
			search: { as: nextUserId },
			replace: true,
		});
	};

	/**
	 * Phase 1 (Loader): Runs the authoritative Postgres mutation & pairwise
	 * consolidation while the receipt displays its inline loader. Buffers the
	 * fresh server overview so Phase 2 (exit animation) plays smoothly and
	 * Phase 3 commits all consolidated UI updates on the exact completion frame.
	 */
	const handleRequestActionSubmit = useCallback(
		async (
			action: LedgerUpdateRequestAction,
			requestId: string,
		): Promise<boolean> => {
			const actorUserId = overviewRef.current.activeUser.id;
			setActiveNetworkLabel(
				action === "approve"
					? "Confirming & consolidating ledger…"
					: action === "decline"
						? "Turning down request…"
						: "Cancelling outgoing slip…",
			);

			try {
				if (action === "approve") {
					const res = await approveLedgerRequestFn({
						data: { transactionId: requestId, actorUserId },
					});
					if (overviewRef.current.activeUser.id !== actorUserId) return false;
					bufferedActionsRef.current.set(requestId, {
						action,
						actorUserId,
						overview: res.overview,
						highlightEntryId: res.highlightEntryId,
						consolidatedAmount: res.consolidatedAmount,
					});
					return true;
				}

				if (action === "decline") {
					const res = await declineLedgerRequestFn({
						data: { transactionId: requestId, actorUserId },
					});
					if (overviewRef.current.activeUser.id !== actorUserId) return false;
					bufferedActionsRef.current.set(requestId, {
						action,
						actorUserId,
						overview: res.overview,
					});
					return true;
				}

				const res = await cancelLedgerRequestFn({
					data: { transactionId: requestId, actorUserId },
				});
				if (overviewRef.current.activeUser.id !== actorUserId) return false;
				bufferedActionsRef.current.set(requestId, {
					action,
					actorUserId,
					overview: res.overview,
				});
				return true;
			} catch (err) {
				showToast(
					"error",
					err instanceof Error ? err.message : `Could not ${action} request.`,
				);
				return false;
			} finally {
				setActiveNetworkLabel(null);
			}
		},
		[showToast],
	);

	/**
	 * Phase 3 (Atomic Commit): Fires on the EXACT frame the exit animation ends,
	 * batched with clearing `exitingState` inside LedgerUpdateRequestCard.
	 */
	const handleRequestActionComplete = useCallback(
		(action: LedgerUpdateRequestAction, requestId: string) => {
			const buffered = bufferedActionsRef.current.get(requestId);
			bufferedActionsRef.current.delete(requestId);
			if (
				!buffered ||
				overviewRef.current.activeUser.id !== buffered.actorUserId
			) {
				return;
			}

			commitOverview(buffered.overview);
			if (action === "approve" && buffered.highlightEntryId) {
				setActiveFilter("all");
				triggerHistoryHighlight(buffered.highlightEntryId);
			}
			showToast(
				"ok",
				getActionSuccessToast(action, buffered.consolidatedAmount),
			);
		},
		[commitOverview, showToast, triggerHistoryHighlight],
	);

	const handleApproveRequest = useCallback(
		(requestId: string) => handleRequestActionComplete("approve", requestId),
		[handleRequestActionComplete],
	);

	const handleDeclineRequest = useCallback(
		(requestId: string) => handleRequestActionComplete("decline", requestId),
		[handleRequestActionComplete],
	);

	const handleCancelRequest = useCallback(
		(requestId: string) => handleRequestActionComplete("cancel", requestId),
		[handleRequestActionComplete],
	);

	const handleCreateEntry = async (payload: {
		toUserId: string;
		type: LedgerEntryType;
		amount: number;
		note: string;
		contractId?: string | null;
	}) => {
		setIsDialogSubmitting(true);
		setActiveNetworkLabel("Sending slip…");
		try {
			const res = await createLedgerRequestFn({
				data: {
					fromUserId: overviewRef.current.activeUser.id,
					...payload,
				},
			});
			commitOverview(res.overview);
			triggerRequestHighlight(res.transaction.id);
			const friend = friends.find((f) => f.id === payload.toUserId);
			showToast(
				"ok",
				friend
					? `Sent slip to ${friend.name} — switch to @${friend.handle} to approve.`
					: "Slip sent for confirmation.",
			);
		} finally {
			setIsDialogSubmitting(false);
			setActiveNetworkLabel(null);
		}
	};

	const handleAddFriend = async (payload: {
		name: string;
		handle: string;
		email: string;
	}) => {
		setIsDialogSubmitting(true);
		setActiveNetworkLabel("Adding friend…");
		try {
			const created = await createUserFn({ data: payload });
			const freshOverview = await getLedgerOverviewFn({
				data: { userId: overviewRef.current.activeUser.id },
			});
			commitOverview(freshOverview);
			showToast("ok", `Added ${created.name} (@${created.handle}).`);
		} finally {
			setIsDialogSubmitting(false);
			setActiveNetworkLabel(null);
		}
	};

	const handleRecordPayment = async (payload: {
		transactionId: string;
		amount: number;
		note: string;
	}) => {
		setIsDialogSubmitting(true);
		setActiveNetworkLabel("Updating payment…");
		try {
			const res = await recordPartialPaymentFn({
				data: {
					transactionId: payload.transactionId,
					actorUserId: overviewRef.current.activeUser.id,
					amount: payload.amount,
					note: payload.note,
				},
			});
			commitOverview(res.overview);
			if (res.mode === "settled") {
				setActiveFilter("all");
				triggerHistoryHighlight(res.highlightEntryId);
			} else {
				triggerRequestHighlight(res.transaction.id);
			}
			showToast(
				"ok",
				res.mode === "settled"
					? "Payment recorded and balance updated."
					: "Repayment slip sent for confirmation.",
			);
		} finally {
			setIsDialogSubmitting(false);
			setActiveNetworkLabel(null);
		}
	};

	const isDeskLoading = isRouteLoading || activeNetworkLabel !== null;

	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
			{/* Top desk progress sweep whenever sending, receiving, or switching users */}
			{isDeskLoading ? (
				<div
					role="progressbar"
					aria-label={activeNetworkLabel ?? "Loading ledger"}
					className="ink-loader-bar fixed inset-x-0 top-0 z-50 h-1"
				/>
			) : null}

			<main className="mx-auto max-w-xl space-y-5 px-4 py-7 sm:py-10">
				{/* Top desk navigation & active friend switcher */}
				<header className="space-y-3 px-1">
					<div className="flex items-center justify-between gap-2">
						<Link
							to="/"
							className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
						>
							<ArrowLeft className="h-3.5 w-3.5" />
							Peer Borrow
						</Link>

						<div className="flex items-center gap-1.5">
							<button
								type="button"
								disabled={isDeskLoading}
								onClick={() => setAddFriendOpen(true)}
								className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-ink)] shadow-2xs transition hover:-translate-y-0.5 disabled:opacity-55"
								title="Add a friend"
							>
								<UserPlus className="h-3.5 w-3.5" />
								<span className="hidden sm:inline">Add friend</span>
							</button>

							<button
								type="button"
								disabled={isDeskLoading}
								onClick={() => setNewEntryOpen(true)}
								className="inline-flex items-center gap-1 rounded-full bg-[var(--paper-ink)] px-3.5 py-1.5 text-xs font-semibold text-[var(--paper)] shadow-2xs transition hover:-translate-y-0.5 hover:opacity-95 disabled:opacity-55"
							>
								<Plus className="h-3.5 w-3.5" />
								New slip
							</button>

							<button
								type="button"
								onClick={toggleTheme}
								aria-label={
									isDark ? "Switch to light desk" : "Switch to dark desk"
								}
								className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] text-[var(--paper-ink)] shadow-2xs transition hover:-translate-y-0.5"
							>
								{isDark ? (
									<Sun className="h-3.5 w-3.5" />
								) : (
									<Moon className="h-3.5 w-3.5" />
								)}
							</button>
						</div>
					</div>

					<div className="flex flex-wrap items-end justify-between gap-3">
						<h1 className="hand-display text-4xl leading-none font-bold tracking-tight text-[var(--paper-ink)]">
							With friends
						</h1>

						<label
							className={`inline-flex items-center gap-2 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs shadow-2xs transition-opacity ${
								isRouteLoading ? "opacity-75" : ""
							}`}
						>
							{isRouteLoading ? (
								<Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--stamp-green)]" />
							) : (
								<Users className="h-3.5 w-3.5 text-[var(--paper-muted)]" />
							)}
							<span className="text-[var(--paper-muted)]">
								{isRouteLoading ? "Switching…" : "Viewing as"}
							</span>
							<select
								aria-label="Switch active user"
								value={overview.activeUser.id}
								disabled={isDeskLoading}
								onChange={(e) => handleSwitchUser(e.target.value)}
								className="cursor-pointer bg-transparent pr-1 font-bold text-[var(--paper-ink)] outline-none disabled:cursor-wait"
							>
								{overview.users.map((user) => (
									<option
										key={user.id}
										value={user.id}
										className="bg-[var(--paper)] text-[var(--paper-ink)]"
									>
										{user.name} (@{user.handle})
									</option>
								))}
							</select>
						</label>
					</div>
				</header>

				{/* Desk cards dim slightly while switching between user ledgers */}
				<div
					className={`space-y-5 transition-opacity duration-200 ${
						isRouteLoading ? "pointer-events-none opacity-65" : ""
					}`}
				>
					{/* Current total ledger for borrow and credits */}
					<LedgerSummaryCard
						key={`summary-${overview.activeUser.id}`}
						totalCredits={overview.totalCredits}
						totalBorrowed={overview.totalBorrowed}
						activeBucket={summaryBucket}
						onSelectBucket={(bucket) => setActiveFilter(bucket)}
						onQuickAdd={() => setNewEntryOpen(true)}
					/>

					{/* Current ledger update request stack if there are any */}
					{overview.pendingRequests.length > 0 ? (
						<div ref={requestStackRef} className="scroll-mt-8">
							<LedgerUpdateRequestCard
								key={`requests-${overview.activeUser.id}`}
								requests={overview.pendingRequests}
								isSubmitting={isDialogSubmitting}
								newlyAddedRequestId={requestHighlight?.id ?? null}
								newlyAddedRequestNonce={requestHighlight?.nonce ?? 0}
								onActionSubmit={handleRequestActionSubmit}
								onApprove={handleApproveRequest}
								onDecline={handleDeclineRequest}
								onCancel={handleCancelRequest}
							/>
						</div>
					) : null}

					{/* Ledger history notebook */}
					<LedgerHistoryList
						key={`history-${overview.activeUser.id}`}
						entries={overview.history}
						activeFilter={activeFilter}
						newlyAddedEntryId={historyHighlight?.id ?? null}
						newlyAddedEntryNonce={historyHighlight?.nonce ?? 0}
						onFilterChange={setActiveFilter}
						onRecordPayment={(entry) => setDetailEntry(entry)}
						onSelectPendingRequest={handleJumpToPendingRequest}
					/>
				</div>
			</main>

			{/* Floating bottom status / loader pill (zero vertical layout shift on desk cards) */}
			{activeNetworkLabel ? (
				<output
					aria-live="polite"
					className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-4 py-2.5 text-xs font-semibold text-[var(--paper-ink)] shadow-lg"
				>
					<Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--stamp-green)]" />
					<span className="truncate">{activeNetworkLabel}</span>
				</output>
			) : toast ? (
				<output
					className={`fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold shadow-lg ${
						toast.kind === "error"
							? "border-rose-500/40 bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200"
							: "border-[var(--stamp-green)]/40 bg-[var(--paper)] text-[var(--paper-ink)]"
					}`}
				>
					<CheckCircle2
						className={`h-4 w-4 shrink-0 ${
							toast.kind === "error"
								? "text-rose-600 dark:text-rose-400"
								: "text-[var(--stamp-green)]"
						}`}
					/>
					<span className="truncate">{toast.message}</span>
				</output>
			) : null}

			<NewEntryDialog
				open={newEntryOpen}
				activeUser={overview.activeUser}
				friends={friends}
				openLoans={overview.openLoans}
				isSubmitting={isDialogSubmitting}
				onClose={() => setNewEntryOpen(false)}
				onOpenAddFriend={() => {
					setNewEntryOpen(false);
					setAddFriendOpen(true);
				}}
				onSubmit={handleCreateEntry}
			/>

			<AddFriendDialog
				open={addFriendOpen}
				isSubmitting={isDialogSubmitting}
				onClose={() => setAddFriendOpen(false)}
				onSubmit={handleAddFriend}
			/>

			<EntryDetailDialog
				entry={detailEntry}
				isSubmitting={isDialogSubmitting}
				onClose={() => setDetailEntry(null)}
				onSelectPendingRequest={handleJumpToPendingRequest}
				onRecordPayment={handleRecordPayment}
			/>
		</div>
	);
}
