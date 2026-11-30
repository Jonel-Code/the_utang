import { createFileRoute, Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	Ban,
	Check,
	CheckCircle2,
	Link2,
	Loader2,
	Pencil,
	ShieldCheck,
	Trash2,
	UserMinus,
	UserPlus,
	Users,
	X,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { PeersPageSkeleton } from "#/components/app/RouteSkeletons";
import {
	ConnectPeerDialog,
	PeerManagerProvider,
	usePeerManager,
	usePeerManagerShallow,
} from "#/components/peers";
import { formatLedgerCurrency, ReceiptPaper } from "#/components/shared";
import { listPeersFn } from "#/server/index.ts";

export const Route = createFileRoute("/app/peers")({
	staleTime: 0,
	loader: () => listPeersFn(),
	pendingComponent: PeersPageSkeleton,
	component: AppPeersPage,
});

function formatShortDate(iso: string): string {
	const parsed = new Date(iso);
	if (Number.isNaN(parsed.getTime())) return iso;
	return new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	}).format(parsed);
}

function AppPeersPage() {
	const loaderData = Route.useLoaderData();

	return (
		<PeerManagerProvider loaderData={loaderData}>
			<PeersDirectoryScreen />
		</PeerManagerProvider>
	);
}

function PeersDirectoryScreen() {
	const manager = usePeerManager();
	const [connectOpen, setConnectOpen] = useState(false);

	const {
		overview,
		activeActionKey,
		activeNetworkLabel,
		editingNicknameUserId,
		nicknameDraft,
		toast,
	} = usePeerManagerShallow((s) => ({
		overview: s.overview,
		activeActionKey: s.activeActionKey,
		activeNetworkLabel: s.activeNetworkLabel,
		editingNicknameUserId: s.editingNicknameUserId,
		nicknameDraft: s.nicknameDraft,
		toast: s.toast,
	}));

	const isBusy = activeActionKey !== null;
	const activeInvites = overview.invites.filter(
		(inv) => inv.status === "pending" && !inv.expired,
	);

	const handleNicknameSubmit = (e: FormEvent, peerUserId: string) => {
		e.preventDefault();
		void manager.saveNickname(peerUserId);
	};

	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
			{activeNetworkLabel ? (
				<div
					role="progressbar"
					aria-label={activeNetworkLabel}
					className="ink-loader-bar fixed inset-x-0 top-0 z-50 h-1"
				/>
			) : null}

			<main className="page-stage mx-auto max-w-xl space-y-5 px-4 py-7 sm:py-10">
				{/* Top header */}
				<header className="space-y-3 px-1">
					<div className="flex items-center justify-between gap-2">
						<Link
							to="/app"
							className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
						>
							<ArrowLeft className="h-3.5 w-3.5" />
							Back to ledger
						</Link>

						<button
							type="button"
							onClick={() => setConnectOpen(true)}
							className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-3.5 py-1.5 text-xs font-semibold text-[var(--paper)] shadow-2xs transition hover:-translate-y-0.5 hover:opacity-95"
						>
							<UserPlus className="h-3.5 w-3.5" />
							Connect peer
						</button>
					</div>

					<div className="flex flex-wrap items-end justify-between gap-2">
						<div>
							<h1 className="hand-display text-4xl leading-none font-bold tracking-tight text-[var(--paper-ink)]">
								Peers
							</h1>
							<p className="mt-1 text-xs text-[var(--paper-muted)]">
								Only connected friends can exchange slips in your notebook.
							</p>
						</div>
						<span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1 text-xs font-semibold text-[var(--paper-ink)]">
							<Users className="h-3.5 w-3.5 text-[var(--paper-muted)]" />
							{overview.accepted.length} connected
						</span>
					</div>
				</header>

				{/* Incoming peer requests */}
				{overview.incomingRequests.length > 0 ? (
					<ReceiptPaper
						paperStyle="sticky"
						enableShader={false}
						animateEntry={false}
						ariaLabel="Incoming requests"
						bodyClassName="px-6 py-5"
					>
						<div className="flex items-center justify-between gap-2">
							<h2 className="hand-display text-2xl font-bold tracking-tight">
								Incoming requests ({overview.incomingRequests.length})
							</h2>
						</div>

						<ul
							aria-label="Incoming peer requests"
							className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
						>
							{overview.incomingRequests.map((req) => {
								const accepting =
									activeActionKey === `accept:${req.connectionId}`;
								const declining =
									activeActionKey === `decline:${req.connectionId}`;
								return (
									<li
										key={req.connectionId}
										className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
									>
										<div className="min-w-0">
											<p className="truncate text-sm font-bold text-[var(--paper-ink)]">
												{req.peer.name}
											</p>
											<p className="truncate text-xs text-[var(--paper-muted)]">
												@{req.peer.handle}
											</p>
										</div>

										<div className="flex items-center gap-1.5">
											<button
												type="button"
												disabled={isBusy}
												onClick={() =>
													void manager.acceptRequest(req.connectionId)
												}
												className="inline-flex items-center gap-1 rounded-full bg-[var(--stamp-green)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:opacity-90 disabled:opacity-55"
											>
												{accepting ? (
													<Loader2 className="h-3.5 w-3.5 animate-spin" />
												) : (
													<Check className="h-3.5 w-3.5" />
												)}
												Accept
											</button>
											<button
												type="button"
												disabled={isBusy}
												onClick={() =>
													void manager.declineRequest(req.connectionId)
												}
												className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)] disabled:opacity-55"
											>
												{declining ? (
													<Loader2 className="h-3.5 w-3.5 animate-spin" />
												) : (
													<X className="h-3.5 w-3.5" />
												)}
												Decline
											</button>
										</div>
									</li>
								);
							})}
						</ul>
					</ReceiptPaper>
				) : null}

				{/* Connected peers */}
				<ReceiptPaper
					paperStyle="receipt"
					tornBottom={false}
					enableShader={false}
					animateEntry={false}
					ariaLabel="Connected peers"
					bodyClassName="px-6 py-5"
				>
					<div className="flex items-center justify-between gap-2">
						<h2 className="hand-display text-2xl font-bold tracking-tight">
							Connected peers ({overview.accepted.length})
						</h2>
					</div>

					{overview.accepted.length === 0 ? (
						<div className="mt-4 rounded-xl border border-dashed border-[var(--paper-border-strong)] px-4 py-6 text-center">
							<p className="text-sm font-semibold text-[var(--paper-ink)]">
								No connected peers yet
							</p>
							<p className="mt-1 text-xs text-[var(--paper-muted)]">
								Find a friend by @handle or share an invite link to start
								keeping tabs together.
							</p>
							<button
								type="button"
								onClick={() => setConnectOpen(true)}
								className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-4 py-2 text-xs font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
							>
								<UserPlus className="h-3.5 w-3.5" />
								Connect a friend
							</button>
						</div>
					) : (
						<ul
							aria-label="Connected peers list"
							className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
						>
							{overview.accepted.map((item) => {
								const isEditing = editingNicknameUserId === item.peer.id;
								const removing = activeActionKey === `remove:${item.peer.id}`;
								const blocking = activeActionKey === `block:${item.peer.id}`;
								const savingNick =
									activeActionKey === `nickname:${item.peer.id}`;

								const absBalance = Math.abs(item.netBalance);
								const formattedBalance = formatLedgerCurrency(
									absBalance,
									"USD",
									"en-US",
									{ compactDecimals: true },
								);

								return (
									<li
										key={item.connectionId}
										className="space-y-2.5 py-3.5 first:pt-1 last:pb-0"
									>
										<div className="flex flex-wrap items-start justify-between gap-2">
											<div className="min-w-0">
												<p className="truncate text-sm font-bold text-[var(--paper-ink)]">
													{item.displayName}
													{item.nickname ? (
														<span className="ml-1.5 text-xs font-normal text-[var(--paper-muted)]">
															({item.peer.name})
														</span>
													) : null}
												</p>
												<p className="truncate text-xs text-[var(--paper-muted)]">
													@{item.peer.handle}
													{item.openTabCount > 0
														? ` · ${item.openTabCount} open tab${item.openTabCount === 1 ? "" : "s"}`
														: ""}
												</p>
											</div>

											<span
												className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
													item.netBalance > 0.005
														? "bg-[var(--stamp-green)]/12 text-[var(--stamp-green)]"
														: item.netBalance < -0.005
															? "bg-rose-500/12 text-rose-700 dark:text-rose-300"
															: "bg-[var(--paper-alt)] text-[var(--paper-muted)]"
												}`}
											>
												{item.netBalance > 0.005
													? `Owes you ${formattedBalance}`
													: item.netBalance < -0.005
														? `You owe ${formattedBalance}`
														: "Settled"}
											</span>
										</div>

										{isEditing ? (
											<form
												onSubmit={(e) => handleNicknameSubmit(e, item.peer.id)}
												className="flex flex-wrap items-center gap-2"
											>
												<input
													type="text"
													aria-label={`Nickname for ${item.peer.name}`}
													maxLength={80}
													placeholder="Custom nickname (leave empty to clear)"
													value={nicknameDraft}
													onChange={(e) =>
														manager.setNicknameDraft(e.target.value)
													}
													className="min-w-0 flex-1 rounded-lg border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-1.5 text-xs text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
												/>
												<button
													type="submit"
													disabled={isBusy}
													className="inline-flex items-center gap-1 rounded-full bg-[var(--paper-ink)] px-3 py-1.5 text-xs font-semibold text-[var(--paper)] transition hover:opacity-90 disabled:opacity-55"
												>
													{savingNick ? (
														<Loader2 className="h-3 w-3 animate-spin" />
													) : (
														<Check className="h-3 w-3" />
													)}
													Save
												</button>
												<button
													type="button"
													disabled={isBusy}
													onClick={manager.cancelEditingNickname}
													className="rounded-full px-2.5 py-1.5 text-xs font-semibold text-[var(--paper-muted)] transition hover:bg-black/5 dark:hover:bg-white/10"
												>
													Cancel
												</button>
											</form>
										) : (
											<div className="flex flex-wrap items-center gap-1.5">
												<button
													type="button"
													disabled={isBusy}
													onClick={() =>
														manager.startEditingNickname(
															item.peer.id,
															item.nickname,
														)
													}
													className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-1 text-[11px] font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)] disabled:opacity-55"
												>
													<Pencil className="h-3 w-3" />
													Edit nickname
												</button>

												<button
													type="button"
													disabled={isBusy}
													onClick={() => void manager.removePeer(item.peer.id)}
													className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-1 text-[11px] font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)] disabled:opacity-55"
												>
													{removing ? (
														<Loader2 className="h-3 w-3 animate-spin" />
													) : (
														<UserMinus className="h-3 w-3" />
													)}
													Remove
												</button>

												<button
													type="button"
													disabled={isBusy}
													onClick={() => void manager.blockPeer(item.peer.id)}
													className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/5 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-500/10 disabled:opacity-55 dark:text-rose-300"
												>
													{blocking ? (
														<Loader2 className="h-3 w-3 animate-spin" />
													) : (
														<Ban className="h-3 w-3" />
													)}
													Block
												</button>
											</div>
										)}
									</li>
								);
							})}
						</ul>
					)}
				</ReceiptPaper>

				{/* Outgoing peer requests */}
				{overview.outgoingRequests.length > 0 ? (
					<ReceiptPaper
						paperStyle="notebook"
						enableShader={false}
						animateEntry={false}
						ariaLabel="Outgoing requests"
						bodyClassName="px-6 py-5"
					>
						<h2 className="hand-display text-2xl font-bold tracking-tight">
							Outgoing requests ({overview.outgoingRequests.length})
						</h2>
						<ul
							aria-label="Outgoing peer requests"
							className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
						>
							{overview.outgoingRequests.map((req) => {
								const cancelling =
									activeActionKey === `cancel:${req.connectionId}`;
								return (
									<li
										key={req.connectionId}
										className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
									>
										<div className="min-w-0">
											<p className="truncate text-sm font-semibold text-[var(--paper-ink)]">
												{req.peer.name}
											</p>
											<p className="truncate text-xs text-[var(--paper-muted)]">
												@{req.peer.handle} · Pending
											</p>
										</div>

										<button
											type="button"
											disabled={isBusy}
											onClick={() =>
												void manager.cancelRequest(req.connectionId)
											}
											className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)] disabled:opacity-55"
										>
											{cancelling ? (
												<Loader2 className="h-3.5 w-3.5 animate-spin" />
											) : (
												<X className="h-3.5 w-3.5" />
											)}
											Cancel
										</button>
									</li>
								);
							})}
						</ul>
					</ReceiptPaper>
				) : null}

				{/* Active invite links */}
				{activeInvites.length > 0 ? (
					<ReceiptPaper
						paperStyle="notebook"
						enableShader={false}
						animateEntry={false}
						ariaLabel="Active invite links"
						bodyClassName="px-6 py-5"
					>
						<div className="flex items-center justify-between gap-2">
							<h2 className="hand-display text-2xl font-bold tracking-tight">
								Active invite links ({activeInvites.length})
							</h2>
							<Link2 className="h-4 w-4 text-[var(--paper-muted)]" />
						</div>
						<ul
							aria-label="Active invite links list"
							className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
						>
							{activeInvites.map((inv) => {
								const revoking = activeActionKey === `invite:revoke:${inv.id}`;
								return (
									<li
										key={inv.id}
										className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
									>
										<div className="min-w-0">
											<p className="truncate text-sm font-semibold text-[var(--paper-ink)]">
												{inv.inviteeLabel ?? "Single-use invite link"}
											</p>
											<p className="truncate text-xs text-[var(--paper-muted)]">
												Expires {formatShortDate(inv.expiresAt)}
											</p>
										</div>

										<button
											type="button"
											disabled={isBusy}
											onClick={() => void manager.revokeInvite(inv.id)}
											className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/5 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/10 disabled:opacity-55 dark:text-rose-300"
										>
											{revoking ? (
												<Loader2 className="h-3.5 w-3.5 animate-spin" />
											) : (
												<Trash2 className="h-3.5 w-3.5" />
											)}
											Revoke
										</button>
									</li>
								);
							})}
						</ul>
					</ReceiptPaper>
				) : null}

				{/* Blocked peers */}
				{overview.blocked.length > 0 ? (
					<ReceiptPaper
						paperStyle="notebook"
						enableShader={false}
						animateEntry={false}
						ariaLabel="Blocked peers"
						bodyClassName="px-6 py-5"
					>
						<h2 className="hand-display text-2xl font-bold tracking-tight">
							Blocked peers ({overview.blocked.length})
						</h2>
						<ul
							aria-label="Blocked peers list"
							className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
						>
							{overview.blocked.map((item) => {
								const unblocking =
									activeActionKey === `unblock:${item.peer.id}`;
								return (
									<li
										key={item.connectionId}
										className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
									>
										<div className="min-w-0">
											<p className="truncate text-sm font-semibold text-[var(--paper-ink)]">
												{item.peer.name}
											</p>
											<p className="truncate text-xs text-[var(--paper-muted)]">
												@{item.peer.handle}
											</p>
										</div>

										<button
											type="button"
											disabled={isBusy}
											onClick={() => void manager.unblockPeer(item.peer.id)}
											className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-ink)] transition hover:bg-black/5 disabled:opacity-55 dark:hover:bg-white/10"
										>
											{unblocking ? (
												<Loader2 className="h-3.5 w-3.5 animate-spin" />
											) : (
												<ShieldCheck className="h-3.5 w-3.5" />
											)}
											Unblock
										</button>
									</li>
								);
							})}
						</ul>
					</ReceiptPaper>
				) : null}
			</main>

			{/* Floating status / toast pill */}
			{activeNetworkLabel ? (
				<output
					aria-live="polite"
					className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-4 py-2.5 text-xs font-semibold text-[var(--paper-ink)] shadow-lg"
				>
					<Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--stamp-green)]" />
					<span className="truncate">{activeNetworkLabel}</span>
				</output>
			) : toast ? (
				toast.kind === "error" ? (
					<div
						role="alert"
						className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-rose-500/40 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 shadow-lg dark:bg-rose-950 dark:text-rose-200"
					>
						<span className="truncate">{toast.message}</span>
					</div>
				) : (
					<output className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--stamp-green)]/40 bg-[var(--paper)] px-4 py-2.5 text-xs font-semibold text-[var(--paper-ink)] shadow-lg">
						<CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--stamp-green)]" />
						<span className="truncate">{toast.message}</span>
					</output>
				)
			) : null}

			<ConnectPeerDialog
				open={connectOpen}
				onClose={() => setConnectOpen(false)}
				onPeersChanged={async () => {
					await manager.refresh();
				}}
			/>
		</div>
	);
}
