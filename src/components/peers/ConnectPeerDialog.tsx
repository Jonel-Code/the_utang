import { Link } from "@tanstack/react-router";
import {
	Check,
	Clock,
	Copy,
	Link2,
	Loader2,
	Search,
	UserCheck,
	UserPlus,
	Users,
	X,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import {
	ReceiptPaper,
	shallowEqual,
	useStoreSelector,
} from "#/components/shared";
import {
	defaultPeerManagerGateway,
	type PeerManagerGateway,
} from "./peerManager.gateway";
import {
	createPeerManagerStore,
	EMPTY_PEER_OVERVIEW,
} from "./peerManager.store";

export type ConnectPeerTab = "search" | "invite";

export interface ConnectPeerDialogProps {
	open: boolean;
	onClose: () => void;
	onPeersChanged?: () => void | Promise<void>;
	gateway?: PeerManagerGateway;
	showDirectoryLink?: boolean;
	initialTab?: ConnectPeerTab;
}

export function ConnectPeerDialog({
	open,
	onClose,
	onPeersChanged,
	gateway = defaultPeerManagerGateway,
	showDirectoryLink = false,
	initialTab = "search",
}: ConnectPeerDialogProps) {
	const [tab, setTab] = useState<ConnectPeerTab>(initialTab);
	const [inviteLabel, setInviteLabel] = useState("");
	const [hasSearched, setHasSearched] = useState(false);

	const [manager] = useState(() =>
		createPeerManagerStore({
			initialOverview: EMPTY_PEER_OVERVIEW,
			gateway,
			onPeersChanged,
		}),
	);

	manager.setPeersChangedHandler(onPeersChanged);

	useEffect(() => {
		return () => {
			manager.dispose();
		};
	}, [manager]);

	useEffect(() => {
		if (open) {
			setTab(initialTab);
			setHasSearched(false);
		} else {
			manager.clearSearch();
			manager.dismissToast();
			setInviteLabel("");
		}
	}, [open, initialTab, manager]);

	const {
		searchQuery,
		searchResults,
		isSearching,
		searchError,
		activeActionKey,
		latestInvite,
		copiedInviteToken,
		toast,
	} = useStoreSelector(
		manager.store,
		(s) => ({
			searchQuery: s.searchQuery,
			searchResults: s.searchResults,
			isSearching: s.isSearching,
			searchError: s.searchError,
			activeActionKey: s.activeActionKey,
			latestInvite: s.latestInvite,
			copiedInviteToken: s.copiedInviteToken,
			toast: s.toast,
		}),
		shallowEqual,
	);

	useEffect(() => {
		if (!open || tab !== "search") return;
		const cleaned = searchQuery.trim().replace(/^@+/, "");
		if (cleaned.length < 2) {
			setHasSearched(false);
			return;
		}
		const timer = setTimeout(() => {
			void manager.search(searchQuery).then(() => {
				setHasSearched(true);
			});
		}, 180);
		return () => {
			clearTimeout(timer);
		};
	}, [open, tab, searchQuery, manager]);

	if (!open) return null;

	const isBusy = activeActionKey !== null;
	const cleanedQuery = searchQuery.trim().replace(/^@+/, "");
	const isInviteCopied =
		latestInvite !== null && copiedInviteToken === latestInvite.token;

	const handleSearchSubmit = (e: FormEvent) => {
		e.preventDefault();
		if (cleanedQuery.length < 2) return;
		void manager.search(searchQuery).then(() => {
			setHasSearched(true);
		});
	};

	const handleCreateInvite = async (e: FormEvent) => {
		e.preventDefault();
		const created = await manager.createInvite({
			inviteeLabel: inviteLabel.trim() || null,
		});
		if (created) {
			setInviteLabel("");
			await onPeersChanged?.();
		}
	};

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
			role="dialog"
			aria-modal="true"
			aria-label="Connect a peer"
		>
			<div className="modal-pop w-full max-w-md">
				<ReceiptPaper
					paperStyle="sticky"
					enableShader={false}
					animateEntry={false}
					ariaLabel="Connect a peer"
					ariaBusy={isBusy || isSearching}
					bodyClassName="relative overflow-hidden px-6 py-6"
				>
					{isBusy || isSearching ? (
						<div
							aria-hidden="true"
							className="ink-loader-bar absolute inset-x-0 top-0 h-1"
						/>
					) : null}

					<div className="flex items-start justify-between gap-3">
						<div>
							<p className="text-[11px] font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
								Peers
							</p>
							<h2 className="hand-display text-3xl font-bold tracking-tight">
								Connect a peer
							</h2>
						</div>
						<button
							type="button"
							onClick={onClose}
							aria-label="Close dialog"
							className="rounded-full p-1.5 text-[var(--paper-muted)] transition hover:bg-black/5 hover:text-[var(--paper-ink)] dark:hover:bg-white/10"
						>
							<X className="h-4 w-4" />
						</button>
					</div>

					{/* Tabs */}
					<div
						role="tablist"
						aria-label="Connect peer options"
						className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/70 p-1"
					>
						<button
							type="button"
							role="tab"
							aria-selected={tab === "search"}
							onClick={() => setTab("search")}
							className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
								tab === "search"
									? "bg-[var(--paper-ink)] text-[var(--paper)] shadow-2xs"
									: "text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
							}`}
						>
							<Search className="h-3.5 w-3.5" />
							Find by @handle
						</button>
						<button
							type="button"
							role="tab"
							aria-selected={tab === "invite"}
							onClick={() => setTab("invite")}
							className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
								tab === "invite"
									? "bg-[var(--paper-ink)] text-[var(--paper)] shadow-2xs"
									: "text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
							}`}
						>
							<Link2 className="h-3.5 w-3.5" />
							Invite link
						</button>
					</div>

					{/* Tab 1: Search by @handle */}
					{tab === "search" ? (
						<div role="tabpanel" className="mt-4 space-y-3.5">
							<form onSubmit={handleSearchSubmit}>
								<label
									htmlFor="connect-peer-search"
									className="block text-xs font-semibold text-[var(--paper-muted)]"
								>
									Search by @handle
								</label>
								<div className="relative mt-1.5">
									<span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-[var(--paper-muted)]">
										@
									</span>
									<input
										id="connect-peer-search"
										name="handleSearch"
										type="search"
										autoComplete="off"
										placeholder="Type at least 2 characters, e.g. maya"
										value={searchQuery}
										onChange={(e) => manager.setSearchQuery(e.target.value)}
										className="w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] py-2.5 pr-9 pl-7 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
									/>
									{isSearching ? (
										<Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--paper-muted)]" />
									) : null}
								</div>
							</form>

							{searchError ? (
								<p
									role="alert"
									className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
								>
									{searchError}
								</p>
							) : null}

							{cleanedQuery.length < 2 ? (
								<p className="rounded-xl border border-dashed border-[var(--paper-border-strong)] px-3.5 py-4 text-center text-xs text-[var(--paper-muted)]">
									Enter at least 2 characters of a friend&apos;s @handle to find
									them.
								</p>
							) : searchResults.length === 0 && !isSearching && hasSearched ? (
								<p className="rounded-xl border border-dashed border-[var(--paper-border-strong)] px-3.5 py-4 text-center text-xs text-[var(--paper-muted)]">
									No peers found matching &ldquo;@{cleanedQuery}&rdquo;.
								</p>
							) : searchResults.length > 0 ? (
								<ul
									aria-label="Peer search results"
									className="max-h-60 divide-y divide-dashed divide-[var(--paper-border-strong)] overflow-y-auto rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)]"
								>
									{searchResults.map((peer) => {
										const sending = activeActionKey === `send:${peer.id}`;
										const accepting =
											peer.connectionId !== null &&
											activeActionKey === `accept:${peer.connectionId}`;

										return (
											<li
												key={peer.id}
												className="flex items-center justify-between gap-3 px-3.5 py-2.5"
											>
												<div className="min-w-0">
													<p className="truncate text-sm font-semibold text-[var(--paper-ink)]">
														{peer.name}
													</p>
													<p className="truncate text-xs text-[var(--paper-muted)]">
														@{peer.handle}
													</p>
												</div>

												{peer.relationship === "none" ? (
													<button
														type="button"
														disabled={isBusy}
														onClick={() =>
															void manager.sendRequest(peer.handle, peer.id)
														}
														className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--paper-ink)] px-3 py-1.5 text-xs font-semibold text-[var(--paper)] transition hover:opacity-90 disabled:opacity-55"
													>
														{sending ? (
															<Loader2 className="h-3.5 w-3.5 animate-spin" />
														) : (
															<UserPlus className="h-3.5 w-3.5" />
														)}
														Send request
													</button>
												) : peer.relationship === "pending_in" &&
													peer.connectionId ? (
													<button
														type="button"
														disabled={isBusy}
														onClick={() => {
															if (peer.connectionId) {
																void manager.acceptRequest(peer.connectionId);
															}
														}}
														className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--stamp-green)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-55"
													>
														{accepting ? (
															<Loader2 className="h-3.5 w-3.5 animate-spin" />
														) : (
															<UserCheck className="h-3.5 w-3.5" />
														)}
														Accept
													</button>
												) : peer.relationship === "pending_out" ? (
													<button
														type="button"
														disabled
														className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-muted)]"
													>
														<Clock className="h-3.5 w-3.5" />
														Pending
													</button>
												) : (
													<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--stamp-green)]/40 bg-[var(--stamp-green)]/10 px-3 py-1 text-xs font-semibold text-[var(--stamp-green)]">
														<Check className="h-3.5 w-3.5" />
														Connected
													</span>
												)}
											</li>
										);
									})}
								</ul>
							) : null}
						</div>
					) : (
						/* Tab 2: Invite link */
						<div role="tabpanel" className="mt-4 space-y-4">
							<form onSubmit={handleCreateInvite} className="space-y-3">
								<div>
									<label
										htmlFor="invite-peer-label"
										className="block text-xs font-semibold text-[var(--paper-muted)]"
									>
										Label (optional)
									</label>
									<input
										id="invite-peer-label"
										name="inviteLabel"
										type="text"
										maxLength={120}
										placeholder="e.g., Jordan from cabin trip"
										value={inviteLabel}
										onChange={(e) => setInviteLabel(e.target.value)}
										className="mt-1.5 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2.5 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
									/>
								</div>

								<button
									type="submit"
									disabled={isBusy}
									className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-xs font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90 disabled:opacity-60"
								>
									{activeActionKey === "invite:create" ? (
										<Loader2 className="h-3.5 w-3.5 animate-spin" />
									) : (
										<Link2 className="h-3.5 w-3.5" />
									)}
									{activeActionKey === "invite:create"
										? "Creating invite link…"
										: "Create invite link"}
								</button>
							</form>

							{latestInvite ? (
								<div className="space-y-2 rounded-xl border border-dashed border-[var(--stamp-green)]/50 bg-[var(--paper)] p-3.5">
									<label
										htmlFor="generated-invite-url"
										className="block text-[11px] font-semibold tracking-wide text-[var(--paper-muted)] uppercase"
									>
										Shareable invite link
									</label>
									<div className="flex items-center gap-2">
										<input
											id="generated-invite-url"
											type="text"
											readOnly
											value={latestInvite.url}
											onFocus={(e) => e.currentTarget.select()}
											className="min-w-0 flex-1 rounded-lg border border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/60 px-2.5 py-2 font-mono text-xs text-[var(--paper-ink)] outline-none"
										/>
										<button
											type="button"
											onClick={() => void manager.copyLatestInvite()}
											className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-semibold text-[var(--paper-ink)] transition hover:bg-black/5 dark:hover:bg-white/10"
										>
											{isInviteCopied ? (
												<Check className="h-3.5 w-3.5 text-[var(--stamp-green)]" />
											) : (
												<Copy className="h-3.5 w-3.5" />
											)}
											{isInviteCopied ? "Copied" : "Copy"}
										</button>
									</div>
									<p className="text-[11px] text-[var(--paper-muted)]">
										Single-use link. Expires in 7 days — share it directly with
										your friend.
									</p>
								</div>
							) : null}
						</div>
					)}

					{toast ? (
						toast.kind === "error" ? (
							<p
								role="alert"
								className="mt-4 rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
							>
								{toast.message}
							</p>
						) : (
							<output className="mt-4 block rounded-lg border border-[var(--stamp-green)]/35 bg-[var(--stamp-green)]/10 px-3 py-2 text-xs font-medium text-[var(--paper-ink)]">
								{toast.message}
							</output>
						)
					) : null}

					<div className="mt-5 flex items-center justify-between gap-2 border-t border-dashed border-[var(--paper-border-strong)] pt-4">
						{showDirectoryLink ? (
							<Link
								to="/app/peers"
								onClick={onClose}
								className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
							>
								<Users className="h-3.5 w-3.5" />
								Manage all peers
							</Link>
						) : (
							<span />
						)}
						<button
							type="button"
							onClick={onClose}
							className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--paper-muted)] transition hover:bg-black/5 dark:hover:bg-white/10"
						>
							Done
						</button>
					</div>
				</ReceiptPaper>
			</div>
		</div>
	);
}
