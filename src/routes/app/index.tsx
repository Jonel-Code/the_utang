import {
	createFileRoute,
	Link,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import {
	ArrowLeft,
	CheckCircle2,
	Moon,
	Plus,
	Sun,
	UserPlus,
	Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AddFriendDialog } from "#/components/app/AddFriendDialog";
import { EntryDetailDialog } from "#/components/app/EntryDetailDialog";
import { NewEntryDialog } from "#/components/app/NewEntryDialog";
import {
	type LedgerEntryType,
	type LedgerHistoryEntry,
	type LedgerHistoryFilter,
	LedgerHistoryList,
	LedgerSummaryCard,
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

export const Route = createFileRoute("/app/")({
	validateSearch: (search: Record<string, unknown>): { as?: string } => ({
		as:
			typeof search.as === "string" && search.as.trim() ? search.as : undefined,
	}),
	loaderDeps: ({ search }) => ({ as: search.as }),
	loader: ({ deps }) => getLedgerOverviewFn({ data: { userId: deps.as } }),
	component: AppLedgerPage,
});

function AppLedgerPage() {
	const data = Route.useLoaderData();
	const router = useRouter();
	const navigate = useNavigate({ from: "/app/" });

	const [activeFilter, setActiveFilter] = useState<LedgerHistoryFilter>("all");
	const [newlyAddedEntryId, setNewlyAddedEntryId] = useState<string | null>(
		null,
	);
	const [isMutating, setIsMutating] = useState(false);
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

	useEffect(() => {
		if (typeof document !== "undefined") {
			setIsDark(document.documentElement.classList.contains("dark"));
		}
	}, []);

	useEffect(() => {
		if (!toast) return;
		const timer = window.setTimeout(() => setToast(null), 4200);
		return () => window.clearTimeout(timer);
	}, [toast]);

	const friends = useMemo(
		() => data.users.filter((u) => u.id !== data.activeUser.id),
		[data.users, data.activeUser.id],
	);

	const summaryBucket: SummaryBucket =
		activeFilter === "credit" || activeFilter === "borrow"
			? activeFilter
			: "all";

	const showToast = (kind: "ok" | "error", message: string) => {
		setToast({ kind, message });
	};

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
		setNewlyAddedEntryId(null);
		setDetailEntry(null);
		setActiveFilter("all");
		void navigate({
			search: { as: nextUserId },
			replace: true,
		});
	};

	const handleApproveRequest = async (requestId: string) => {
		setIsMutating(true);
		try {
			const res = await approveLedgerRequestFn({
				data: {
					transactionId: requestId,
					actorUserId: data.activeUser.id,
				},
			});
			setNewlyAddedEntryId(res.highlightEntryId);
			setActiveFilter("all");
			await router.invalidate();
			showToast("ok", "Stamped okay and added to your notebook.");
		} catch (err) {
			showToast(
				"error",
				err instanceof Error ? err.message : "Could not approve request.",
			);
		} finally {
			setIsMutating(false);
		}
	};

	const handleDeclineRequest = async (requestId: string) => {
		setIsMutating(true);
		try {
			await declineLedgerRequestFn({
				data: {
					transactionId: requestId,
					actorUserId: data.activeUser.id,
				},
			});
			await router.invalidate();
			showToast("ok", "Request turned down.");
		} catch (err) {
			showToast(
				"error",
				err instanceof Error ? err.message : "Could not decline request.",
			);
		} finally {
			setIsMutating(false);
		}
	};

	const handleCancelRequest = async (requestId: string) => {
		setIsMutating(true);
		try {
			await cancelLedgerRequestFn({
				data: {
					transactionId: requestId,
					actorUserId: data.activeUser.id,
				},
			});
			await router.invalidate();
			showToast("ok", "Outgoing slip cancelled.");
		} catch (err) {
			showToast(
				"error",
				err instanceof Error ? err.message : "Could not cancel request.",
			);
		} finally {
			setIsMutating(false);
		}
	};

	const handleCreateEntry = async (payload: {
		toUserId: string;
		type: LedgerEntryType;
		amount: number;
		note: string;
		contractId?: string | null;
	}) => {
		setIsMutating(true);
		try {
			await createLedgerRequestFn({
				data: {
					fromUserId: data.activeUser.id,
					...payload,
				},
			});
			await router.invalidate();
			const friend = friends.find((f) => f.id === payload.toUserId);
			showToast(
				"ok",
				friend
					? `Sent slip to ${friend.name} — switch to @${friend.handle} to approve.`
					: "Slip sent for confirmation.",
			);
		} finally {
			setIsMutating(false);
		}
	};

	const handleAddFriend = async (payload: {
		name: string;
		handle: string;
		email: string;
	}) => {
		setIsMutating(true);
		try {
			const created = await createUserFn({ data: payload });
			await router.invalidate();
			showToast("ok", `Added ${created.name} (@${created.handle}).`);
		} finally {
			setIsMutating(false);
		}
	};

	const handleRecordPayment = async (payload: {
		transactionId: string;
		amount: number;
		note: string;
	}) => {
		setIsMutating(true);
		try {
			const res = await recordPartialPaymentFn({
				data: {
					transactionId: payload.transactionId,
					actorUserId: data.activeUser.id,
					amount: payload.amount,
					note: payload.note,
				},
			});
			if (res.mode === "settled") {
				setNewlyAddedEntryId(res.highlightEntryId);
			}
			await router.invalidate();
			showToast(
				"ok",
				res.mode === "settled"
					? "Payment recorded and balance updated."
					: "Repayment slip sent for confirmation.",
			);
		} finally {
			setIsMutating(false);
		}
	};

	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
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
								onClick={() => setAddFriendOpen(true)}
								className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-ink)] shadow-2xs transition hover:-translate-y-0.5"
								title="Add a friend"
							>
								<UserPlus className="h-3.5 w-3.5" />
								<span className="hidden sm:inline">Add friend</span>
							</button>

							<button
								type="button"
								onClick={() => setNewEntryOpen(true)}
								className="inline-flex items-center gap-1 rounded-full bg-[var(--paper-ink)] px-3.5 py-1.5 text-xs font-semibold text-[var(--paper)] shadow-2xs transition hover:-translate-y-0.5 hover:opacity-95"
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

						<label className="inline-flex items-center gap-2 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs shadow-2xs">
							<Users className="h-3.5 w-3.5 text-[var(--paper-muted)]" />
							<span className="text-[var(--paper-muted)]">Viewing as</span>
							<select
								aria-label="Switch active user"
								value={data.activeUser.id}
								onChange={(e) => handleSwitchUser(e.target.value)}
								className="cursor-pointer bg-transparent pr-1 font-bold text-[var(--paper-ink)] outline-none"
							>
								{data.users.map((user) => (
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

				{/* Live toast banner */}
				{toast && (
					<output
						className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-xs ${
							toast.kind === "error"
								? "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200"
								: "border-[var(--stamp-green)]/30 bg-[var(--paper)] text-[var(--paper-ink)]"
						}`}
					>
						<CheckCircle2
							className={`h-4 w-4 shrink-0 ${
								toast.kind === "error"
									? "text-rose-600 dark:text-rose-400"
									: "text-[var(--stamp-green)]"
							}`}
						/>
						<span>{toast.message}</span>
					</output>
				)}

				{/* Current total ledger for borrow and credits */}
				<LedgerSummaryCard
					totalCredits={data.totalCredits}
					totalBorrowed={data.totalBorrowed}
					activeBucket={summaryBucket}
					onSelectBucket={(bucket) => setActiveFilter(bucket)}
					onQuickAdd={() => setNewEntryOpen(true)}
				/>

				{/* Current ledger update request stack if there are any */}
				<LedgerUpdateRequestCard
					requests={data.pendingRequests}
					isSubmitting={isMutating}
					onApprove={handleApproveRequest}
					onDecline={handleDeclineRequest}
					onCancel={handleCancelRequest}
				/>

				{/* Ledger history notebook */}
				<LedgerHistoryList
					entries={data.history}
					activeFilter={activeFilter}
					newlyAddedEntryId={newlyAddedEntryId}
					onFilterChange={setActiveFilter}
					onRecordPayment={(entry) => setDetailEntry(entry)}
				/>
			</main>

			<NewEntryDialog
				open={newEntryOpen}
				activeUser={data.activeUser}
				friends={friends}
				openLoans={data.openLoans}
				isSubmitting={isMutating}
				onClose={() => setNewEntryOpen(false)}
				onOpenAddFriend={() => {
					setNewEntryOpen(false);
					setAddFriendOpen(true);
				}}
				onSubmit={handleCreateEntry}
			/>

			<AddFriendDialog
				open={addFriendOpen}
				isSubmitting={isMutating}
				onClose={() => setAddFriendOpen(false)}
				onSubmit={handleAddFriend}
			/>

			<EntryDetailDialog
				entry={detailEntry}
				isSubmitting={isMutating}
				onClose={() => setDetailEntry(null)}
				onRecordPayment={handleRecordPayment}
			/>
		</div>
	);
}
