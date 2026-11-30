import {
	Ban,
	Check,
	ChevronDown,
	ChevronRight,
	ChevronUp,
	Clock,
	Copy,
	Link2,
	Loader2,
	MoreHorizontal,
	Pencil,
	Plus,
	Search,
	ShieldCheck,
	Trash2,
	UserMinus,
	UserPlus,
	Users,
	X,
} from "lucide-react";
import {
	type FormEvent,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { cn } from "#/lib/utils";
import {
	formatEntryDate,
	formatLedgerCurrency,
	getFriendAvatarTone,
	getInitials,
	type LedgerBlockedPeer,
	type LedgerGeneratedInvite,
	type LedgerPeer,
	type LedgerPeerInvite,
	type LedgerPeerRequest,
	type LedgerPeerSearchResult,
} from "./ledger.types";
import { ReceiptPaper } from "./ReceiptPaper";

export type LedgerPeersTab = "friends" | "requests" | "add";
export type LedgerPeersPresentation = "sheet" | "inline";

export interface LedgerPeersCardProps {
	/** Accepted peers available on demand */
	peers: LedgerPeer[];
	/** Incoming peer connection requests awaiting approval */
	incomingRequests?: LedgerPeerRequest[];
	/** Outgoing peer connection requests waiting for the other person */
	outgoingRequests?: LedgerPeerRequest[];
	/** Pending single-use invite links */
	activeInvites?: LedgerPeerInvite[];
	/** Peers blocked by the current user */
	blockedPeers?: LedgerBlockedPeer[];
	/** ISO 4217 currency code */
	currency?: string;
	/** BCP 47 locale for currency & dates */
	locale?: string;
	/** Section title shown in the opened calling-card case */
	title?: string;
	/**
	 * How the on-demand calling-card directory opens when triggered:
	 * - `"sheet"` (default): mobile-first slide-up bottom sheet (centered card case on desktop)
	 * - `"inline"`: unfolds the calling-card case directly below the Yellow Pages strip
	 */
	presentation?: LedgerPeersPresentation;
	/** Controlled open state of the on-demand friend list */
	open?: boolean;
	/** Initial open state when uncontrolled (defaults to false — strictly on demand) */
	defaultOpen?: boolean;
	/** Fired when the on-demand drawer/sheet opens or closes */
	onOpenChange?: (open: boolean) => void;
	/** Close the bottom sheet automatically after tapping a calling card to filter the ledger (defaults to true in sheet mode) */
	closeOnSelectPeer?: boolean;
	/** Controlled active peer id (filters/highlights main ledger & morphs the Yellow Pages strip) */
	selectedPeerId?: string | null;
	/** Controlled active tab inside the opened calling-card case */
	activeTab?: LedgerPeersTab;
	/** Initial tab when uncontrolled */
	defaultTab?: LedgerPeersTab;
	/** Loading skeleton state */
	isLoading?: boolean;
	/** Active mutation key to disable controls & show inline spinner */
	busyActionKey?: string | null;
	/** Controlled search query inside the Add peer tab */
	searchQuery?: string;
	/** Search results for the Add peer tab */
	searchResults?: LedgerPeerSearchResult[];
	/** True while handle search is running */
	isSearching?: boolean;
	/** Error message for handle search */
	searchError?: string | null;
	/** Most recently created invite slip ready to copy */
	latestInvite?: LedgerGeneratedInvite | null;
	/** Invite id currently showing "Copied" feedback */
	copiedInviteId?: string | null;
	/** Fired when active tab changes */
	onTabChange?: (tab: LedgerPeersTab) => void;
	/** Fired when user selects or clears a peer filter */
	onSelectPeer?: (peer: LedgerPeer | null) => void;
	/** Fired when user starts a new ledger note for a peer */
	onNewEntryForPeer?: (peer: LedgerPeer) => void;
	/** Fired when accepting an incoming peer request */
	onAcceptRequest?: (connectionId: string) => void;
	/** Fired when declining an incoming peer request */
	onDeclineRequest?: (connectionId: string) => void;
	/** Fired when cancelling an outgoing peer request */
	onCancelRequest?: (connectionId: string) => void;
	/** Fired when saving a custom nickname (null clears nickname) */
	onSaveNickname?: (
		peerId: string,
		nickname: string | null,
	) => boolean | undefined | Promise<boolean | undefined>;
	/** Fired when removing a connected peer */
	onRemovePeer?: (peerId: string) => void;
	/** Fired when blocking a peer */
	onBlockPeer?: (peerId: string) => void;
	/** Fired when unblocking a peer */
	onUnblockPeer?: (peerId: string) => void;
	/** Fired when handle search input changes */
	onSearchQueryChange?: (query: string) => void;
	/** Fired when handle search form submits */
	onSearchSubmit?: (query: string) => void;
	/** Fired when sending a peer request from search results */
	onSendRequest?: (
		targetHandleOrId: string,
		result?: LedgerPeerSearchResult,
	) => void;
	/** Fired when creating a single-use invite link */
	onCreateInvite?: (inviteeLabel: string | null) => void;
	/** Fired when copying the latest invite link */
	onCopyInvite?: (invite: LedgerGeneratedInvite) => void;
	/** Fired when revoking an active invite link */
	onRevokeInvite?: (inviteId: string) => void;
	className?: string;
}

const MAX_STACKED_AVATARS = 3;

interface BalanceSummary {
	amountText: string;
	label: string;
	tone: "credit" | "borrow" | "even";
}

function formatPeerBalanceShort(
	netBalance: number,
	currency: string,
	locale: string,
): BalanceSummary {
	if (netBalance > 0.005) {
		return {
			amountText: `+${formatLedgerCurrency(netBalance, currency, locale, {
				compactDecimals: true,
			})}`,
			label: "owes you",
			tone: "credit",
		};
	}
	if (netBalance < -0.005) {
		return {
			amountText: `-${formatLedgerCurrency(
				Math.abs(netBalance),
				currency,
				locale,
				{
					compactDecimals: true,
				},
			)}`,
			label: "you owe",
			tone: "borrow",
		};
	}
	return {
		amountText: "Even",
		label: "all even",
		tone: "even",
	};
}

function getPeerBreakdownNote(
	peer: LedgerPeer,
	currency: string,
	locale: string,
): string {
	const parts: string[] = [];
	const lent = peer.totalCredits ?? (peer.netBalance > 0 ? peer.netBalance : 0);
	const borrowed =
		peer.totalBorrowed ?? (peer.netBalance < 0 ? Math.abs(peer.netBalance) : 0);

	if (lent > 0.005) {
		parts.push(
			`Lent ${formatLedgerCurrency(lent, currency, locale, { compactDecimals: true })}`,
		);
	}
	if (borrowed > 0.005) {
		parts.push(
			`Borrowed ${formatLedgerCurrency(borrowed, currency, locale, { compactDecimals: true })}`,
		);
	}
	if (peer.openTabCount && peer.openTabCount > 0) {
		parts.push(
			`${peer.openTabCount} open tab${peer.openTabCount === 1 ? "" : "s"}`,
		);
	}

	if (parts.length === 0) {
		return "All even — no open tabs right now.";
	}
	return parts.join(" · ");
}

interface CallingCardItemProps {
	peer: LedgerPeer;
	currency: string;
	locale: string;
	isSelected: boolean;
	hasAnySelection: boolean;
	isManaging: boolean;
	isBusy: boolean;
	busyActionKey: string | null;
	editingNickname: boolean;
	nicknameDraft: string;
	pendingConfirm: { peerId: string; kind: "remove" | "block" } | null;
	presentation: LedgerPeersPresentation;
	onFocusPeer: (peer: LedgerPeer) => void;
	onToggleManage: (peerId: string) => void;
	onNewEntryForPeer?: (peer: LedgerPeer) => void;
	onStartEditNickname: (peer: LedgerPeer) => void;
	onNicknameDraftChange: (value: string) => void;
	onSubmitNickname: (e: FormEvent, peer: LedgerPeer) => Promise<void>;
	onCancelNickname: () => void;
	onRequestConfirm: (
		confirm: { peerId: string; kind: "remove" | "block" } | null,
	) => void;
	onConfirmRemove: (peerId: string) => void;
	onConfirmBlock: (peerId: string) => void;
	hasNicknameHandler: boolean;
	hasRemoveHandler: boolean;
	hasBlockHandler: boolean;
	onCloseSheet: () => void;
}

function CallingCardItem({
	peer,
	currency,
	locale,
	isSelected,
	hasAnySelection,
	isManaging,
	isBusy,
	busyActionKey,
	editingNickname,
	nicknameDraft,
	pendingConfirm,
	presentation,
	onFocusPeer,
	onToggleManage,
	onNewEntryForPeer,
	onStartEditNickname,
	onNicknameDraftChange,
	onSubmitNickname,
	onCancelNickname,
	onRequestConfirm,
	onConfirmRemove,
	onConfirmBlock,
	hasNicknameHandler,
	hasRemoveHandler,
	hasBlockHandler,
	onCloseSheet,
}: CallingCardItemProps) {
	const balance = formatPeerBalanceShort(peer.netBalance, currency, locale);
	const avatarTone = getFriendAvatarTone(peer.displayName);
	const breakdown = getPeerBreakdownNote(peer, currency, locale);

	return (
		<li>
			<article
				className={cn(
					"calling-card overflow-hidden p-1.5",
					isSelected && "calling-card-active",
					hasAnySelection && !isSelected && "opacity-75 hover:opacity-100",
				)}
			>
				<div
					className={cn(
						"calling-card-frame relative overflow-hidden px-3.5 py-3",
						isSelected && "calling-card-frame-active",
					)}
				>
					{/* Full-container stamped watermark when actively viewing */}
					{isSelected ? (
						<span
							aria-hidden="true"
							className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 -rotate-12 select-none border-2 border-[var(--stamp-green)]/15 px-2.5 py-0.5 text-2xl font-black tracking-[0.22em] text-[var(--stamp-green)]/[0.11] uppercase dark:border-[var(--stamp-green)]/20 dark:text-[var(--stamp-green)]/[0.14]"
						>
							Viewing
						</span>
					) : null}

					{/* Full-width top viewing ribbon spanning the whole calling card */}
					{isSelected ? (
						<div className="-mx-3.5 -mt-3 mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--stamp-green)]/35 bg-[var(--stamp-green)]/14 px-3.5 py-1.5">
							<span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.14em] text-[var(--stamp-green)] uppercase">
								<span
									aria-hidden="true"
									className="h-1.5 w-1.5 bg-[var(--stamp-green)]"
								/>
								Viewing in notebook
							</span>
							<span className="text-[11px] font-semibold text-[var(--stamp-green)]/90">
								Tap to show all
							</span>
						</div>
					) : null}

					{/* Calling Card Front Face */}
					<button
						type="button"
						aria-pressed={isSelected}
						onClick={() => onFocusPeer(peer)}
						className="relative z-10 flex w-full cursor-pointer items-start justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--paper-ink)]"
					>
						<div className="flex min-w-0 items-center gap-3">
							<span
								className={cn(
									"shrink-0 border bg-[var(--paper)] p-0.5",
									isSelected
										? "border-[var(--stamp-green)]"
										: "border-[var(--paper-border-strong)]",
								)}
							>
								<span
									className={cn(
										"flex h-9 w-9 items-center justify-center text-xs font-bold tracking-wider",
										avatarTone,
									)}
								>
									{getInitials(peer.displayName)}
								</span>
							</span>

							<div className="min-w-0">
								<p className="display-title truncate text-lg leading-tight font-bold text-[var(--paper-ink)]">
									{peer.displayName}
								</p>

								<p className="mt-0.5 truncate text-xs font-medium tracking-wide text-[var(--paper-muted)]">
									@{peer.handle}
									{peer.nickname ? ` · ${peer.name}` : ""}
									{peer.openTabCount && peer.openTabCount > 0
										? ` · ${peer.openTabCount} open`
										: ""}
								</p>
							</div>
						</div>

						<div className="shrink-0 text-right">
							{balance.tone === "even" ? (
								<span className="receipt-stamp inline-flex items-center gap-1 px-2 py-0.5 text-[11px] text-[var(--paper-muted)]">
									Even
								</span>
							) : (
								<>
									<p
										className={cn(
											"hand-display text-2xl leading-none font-bold tabular-nums",
											balance.tone === "credit"
												? "text-[var(--stamp-green)]"
												: "text-[var(--stamp-warm)]",
										)}
									>
										{balance.amountText}
									</p>
									<p className="hand-note text-xs leading-tight text-[var(--paper-muted)]">
										{balance.label}
									</p>
								</>
							)}
						</div>
					</button>

					{/* Engraved Calling Card Footer */}
					<div
						className={cn(
							"relative z-10 mt-2.5 flex items-center justify-between gap-2 border-t pt-2",
							isSelected
								? "border-[var(--stamp-green)]/35"
								: "border-[var(--paper-border)]",
						)}
					>
						<span
							className={cn(
								"min-w-0 truncate text-[11px] font-medium",
								isSelected
									? "text-[var(--stamp-green)]"
									: "tracking-[0.08em] text-[var(--paper-muted)] uppercase",
							)}
						>
							{isSelected ? breakdown : "Tap card to filter"}
						</span>

						<div className="flex shrink-0 items-center gap-1.5">
							{onNewEntryForPeer ? (
								<button
									type="button"
									disabled={isBusy}
									onClick={() => {
										onNewEntryForPeer(peer);
										if (presentation === "sheet") {
											onCloseSheet();
										}
									}}
									className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-[var(--paper-border-strong)] bg-[var(--paper-alt)] px-2.5 py-1 text-xs font-bold text-[var(--paper-ink)] transition hover:bg-[var(--paper-ink)] hover:text-[var(--paper)] disabled:opacity-55 sm:min-h-7 sm:text-[11px]"
								>
									<Plus className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
									Note
								</button>
							) : null}

							<button
								type="button"
								aria-expanded={isManaging}
								aria-label={`Manage ${peer.displayName}`}
								onClick={() => onToggleManage(peer.id)}
								className={cn(
									"inline-flex h-8 w-8 cursor-pointer items-center justify-center border text-[var(--paper-muted)] transition-colors hover:text-[var(--paper-ink)] sm:h-7 sm:w-7",
									isManaging
										? "border-[var(--paper-ink)] bg-[var(--paper-alt)] text-[var(--paper-ink)]"
										: "border-[var(--paper-border)] bg-[var(--paper)] hover:border-[var(--paper-border-strong)]",
								)}
							>
								<MoreHorizontal className="h-4 w-4" aria-hidden="true" />
							</button>
						</div>
					</div>

					{/* Back-of-Card Management Panel */}
					{isManaging ? (
						<div className="relative z-10 mt-2.5 border-t border-dashed border-[var(--paper-border-strong)] pt-2.5">
							{!isSelected ? (
								<p className="hand-note text-sm text-[var(--paper-muted)]">
									{breakdown}
								</p>
							) : null}

							{editingNickname ? (
								<form
									onSubmit={(e) => void onSubmitNickname(e, peer)}
									className="mt-2 flex flex-wrap items-center gap-2"
								>
									<input
										type="text"
										aria-label={`Nickname for ${peer.name}`}
										maxLength={80}
										placeholder="Custom nickname (empty to clear)"
										value={nicknameDraft}
										onChange={(e) => onNicknameDraftChange(e.target.value)}
										className="min-w-0 flex-1 border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-2 text-xs text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
									/>
									<button
										type="submit"
										disabled={isBusy}
										className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--paper-ink)] px-3 py-1.5 text-xs font-bold text-[var(--paper)] disabled:opacity-55"
									>
										{busyActionKey === `nickname:${peer.id}` ? (
											<Loader2
												className="h-3 w-3 animate-spin"
												aria-hidden="true"
											/>
										) : (
											<Check className="h-3 w-3" aria-hidden="true" />
										)}
										Save
									</button>
									<button
										type="button"
										disabled={isBusy}
										onClick={onCancelNickname}
										className="min-h-8 cursor-pointer px-2.5 py-1.5 text-xs font-bold text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
									>
										Cancel
									</button>
								</form>
							) : pendingConfirm && pendingConfirm.peerId === peer.id ? (
								<div className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-dashed border-[var(--stamp-warm)]/65 bg-[var(--paper-alt)] px-3 py-2.5">
									<p className="hand-note text-sm text-[var(--paper-ink)]">
										{pendingConfirm.kind === "block"
											? `Block ${peer.displayName}? Pending slips will be cancelled.`
											: `Remove ${peer.displayName}? Past notes stay saved.`}
									</p>
									<div className="flex items-center gap-1.5">
										<button
											type="button"
											disabled={isBusy}
											onClick={() => {
												if (pendingConfirm.kind === "block") {
													onConfirmBlock(peer.id);
												} else {
													onConfirmRemove(peer.id);
												}
											}}
											className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--stamp-warm)] px-3 py-1 text-xs font-bold text-white disabled:opacity-55 dark:text-[#1b120c]"
										>
											Confirm {pendingConfirm.kind}
										</button>
										<button
											type="button"
											disabled={isBusy}
											onClick={() => onRequestConfirm(null)}
											className="min-h-8 cursor-pointer px-2 py-1 text-xs font-bold text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
										>
											Cancel
										</button>
									</div>
								</div>
							) : (
								<div className="mt-2 flex flex-wrap items-center gap-2">
									{hasNicknameHandler ? (
										<button
											type="button"
											disabled={isBusy}
											onClick={() => onStartEditNickname(peer)}
											className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1.5 bg-[var(--paper)] px-2.5 py-1 text-xs font-bold text-[var(--paper-ink)] disabled:opacity-55"
										>
											<Pencil className="h-3 w-3" aria-hidden="true" />
											Nickname
										</button>
									) : null}

									{hasRemoveHandler ? (
										<button
											type="button"
											disabled={isBusy}
											onClick={() =>
												onRequestConfirm({
													peerId: peer.id,
													kind: "remove",
												})
											}
											className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1.5 bg-[var(--paper-alt)] px-2.5 py-1 text-xs font-bold text-[var(--paper-muted)] hover:text-[var(--paper-ink)] disabled:opacity-55"
										>
											<UserMinus className="h-3 w-3" aria-hidden="true" />
											Remove
										</button>
									) : null}

									{hasBlockHandler ? (
										<button
											type="button"
											disabled={isBusy}
											onClick={() =>
												onRequestConfirm({
													peerId: peer.id,
													kind: "block",
												})
											}
											className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1.5 border-[var(--stamp-warm)]/45 bg-[var(--paper)] px-2.5 py-1 text-xs font-bold text-[var(--stamp-warm)] disabled:opacity-55"
										>
											<Ban className="h-3 w-3" aria-hidden="true" />
											Block
										</button>
									) : null}
								</div>
							)}
						</div>
					) : null}
				</div>
			</article>
		</li>
	);
}

export function LedgerPeersCard({
	peers,
	incomingRequests = [],
	outgoingRequests = [],
	activeInvites = [],
	blockedPeers = [],
	currency = "USD",
	locale = "en-US",
	title = "Friends",
	presentation = "sheet",
	open: controlledOpen,
	defaultOpen = false,
	onOpenChange,
	closeOnSelectPeer,
	selectedPeerId: controlledSelectedPeerId,
	activeTab: controlledTab,
	defaultTab = "friends",
	isLoading = false,
	busyActionKey = null,
	searchQuery: controlledSearchQuery,
	searchResults = [],
	isSearching = false,
	searchError = null,
	latestInvite = null,
	copiedInviteId = null,
	onTabChange,
	onSelectPeer,
	onNewEntryForPeer,
	onAcceptRequest,
	onDeclineRequest,
	onCancelRequest,
	onSaveNickname,
	onRemovePeer,
	onBlockPeer,
	onUnblockPeer,
	onSearchQueryChange,
	onSearchSubmit,
	onSendRequest,
	onCreateInvite,
	onCopyInvite,
	onRevokeInvite,
	className,
}: LedgerPeersCardProps) {
	const baseId = useId();
	const sheetTitleId = `${baseId}-title`;
	const searchInputId = `${baseId}-search`;
	const inviteInputId = `${baseId}-invite`;
	const panelFriendsId = `${baseId}-panel-friends`;
	const panelRequestsId = `${baseId}-panel-requests`;
	const panelAddId = `${baseId}-panel-add`;

	const [internalOpen, setInternalOpen] = useState(defaultOpen);
	const [internalTab, setInternalTab] = useState<LedgerPeersTab>(defaultTab);
	const [internalSelectedPeerId, setInternalSelectedPeerId] = useState<
		string | null
	>(null);
	const [managingPeerId, setManagingPeerId] = useState<string | null>(null);
	const [rosterFilter, setRosterFilter] = useState("");
	const [editingNickname, setEditingNickname] = useState(false);
	const [nicknameDraft, setNicknameDraft] = useState("");
	const [pendingConfirm, setPendingConfirm] = useState<{
		peerId: string;
		kind: "remove" | "block";
	} | null>(null);
	const [showBlocked, setShowBlocked] = useState(false);
	const [internalSearchQuery, setInternalSearchQuery] = useState("");
	const [inviteLabel, setInviteLabel] = useState("");

	const closeButtonRef = useRef<HTMLButtonElement | null>(null);
	const lastTriggerRef = useRef<HTMLElement | null>(null);

	const isOpen = controlledOpen ?? internalOpen;
	const activeTab = controlledTab ?? internalTab;
	const selectedPeerId =
		controlledSelectedPeerId !== undefined
			? controlledSelectedPeerId
			: internalSelectedPeerId;
	const searchQuery = controlledSearchQuery ?? internalSearchQuery;
	const isBusy = busyActionKey !== null;
	const shouldCloseOnSelect = closeOnSelectPeer ?? presentation === "sheet";

	const setOpenState = (next: boolean) => {
		if (next && typeof document !== "undefined") {
			const active = document.activeElement;
			if (active instanceof HTMLElement) {
				lastTriggerRef.current = active;
			}
		}
		if (controlledOpen === undefined) {
			setInternalOpen(next);
		}
		if (!next) {
			setPendingConfirm(null);
			setEditingNickname(false);
			setManagingPeerId(null);
			const trigger = lastTriggerRef.current;
			lastTriggerRef.current = null;
			if (trigger?.isConnected) {
				window.requestAnimationFrame(() => trigger.focus());
			}
		}
		onOpenChange?.(next);
	};

	const openToTab = (tab: LedgerPeersTab) => {
		if (controlledTab === undefined) {
			setInternalTab(tab);
		}
		setPendingConfirm(null);
		setEditingNickname(false);
		onTabChange?.(tab);
		setOpenState(true);
	};

	const closeSheetRef = useRef<() => void>(() => {});
	closeSheetRef.current = () => setOpenState(false);

	// Sheet lifecycle: Escape to dismiss, body scroll lock, and initial keyboard focus
	useEffect(() => {
		if (!isOpen || presentation !== "sheet") return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				closeSheetRef.current();
			}
		};
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		window.addEventListener("keydown", onKeyDown);
		const focusRaf = window.requestAnimationFrame(() => {
			closeButtonRef.current?.focus();
		});
		return () => {
			window.cancelAnimationFrame(focusRaf);
			document.body.style.overflow = prevOverflow;
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [isOpen, presentation]);

	const pendingActiveInvites = useMemo(
		() =>
			activeInvites.filter((inv) => inv.status === "pending" && !inv.expired),
		[activeInvites],
	);

	const requestsBadgeCount =
		incomingRequests.length +
		outgoingRequests.length +
		pendingActiveInvites.length;

	const selectedPeer = useMemo(
		() => peers.find((peer) => peer.id === selectedPeerId) ?? null,
		[peers, selectedPeerId],
	);

	// Pin the actively viewed calling card to the top when not filtering by text
	const orderedFilteredPeers = useMemo(() => {
		const trimmed = rosterFilter.trim().toLowerCase();
		const base = trimmed
			? peers.filter(
					(peer) =>
						peer.displayName.toLowerCase().includes(trimmed) ||
						peer.name.toLowerCase().includes(trimmed) ||
						peer.handle.toLowerCase().includes(trimmed),
				)
			: peers;

		if (!selectedPeer || trimmed) return base;
		const activeIdx = base.findIndex((p) => p.id === selectedPeer.id);
		if (activeIdx <= 0) return base;
		return [
			base[activeIdx],
			...base.slice(0, activeIdx),
			...base.slice(activeIdx + 1),
		];
	}, [peers, rosterFilter, selectedPeer]);

	const isSelectedHiddenByFilter = Boolean(
		selectedPeer &&
			!orderedFilteredPeers.some((peer) => peer.id === selectedPeer.id),
	);

	const previewAvatars = useMemo(
		() => peers.slice(0, MAX_STACKED_AVATARS),
		[peers],
	);
	const overflowAvatarCount = Math.max(0, peers.length - previewAvatars.length);

	const handleSelectTab = (nextTab: LedgerPeersTab) => {
		if (controlledTab === undefined) {
			setInternalTab(nextTab);
		}
		setPendingConfirm(null);
		setEditingNickname(false);
		onTabChange?.(nextTab);
	};

	const handleFocusPeer = (peer: LedgerPeer) => {
		const isSame = selectedPeer?.id === peer.id;
		const nextPeer = isSame ? null : peer;
		if (controlledSelectedPeerId === undefined) {
			setInternalSelectedPeerId(nextPeer?.id ?? null);
		}
		setEditingNickname(false);
		setPendingConfirm(null);
		onSelectPeer?.(nextPeer);
		if (shouldCloseOnSelect) {
			setOpenState(false);
		}
	};

	const handleClearSelection = () => {
		if (controlledSelectedPeerId === undefined) {
			setInternalSelectedPeerId(null);
		}
		setEditingNickname(false);
		setPendingConfirm(null);
		onSelectPeer?.(null);
	};

	const handleToggleManagePeer = (peerId: string) => {
		setManagingPeerId((prev) => (prev === peerId ? null : peerId));
		setEditingNickname(false);
		setPendingConfirm(null);
	};

	const handleStartEditNickname = (peer: LedgerPeer) => {
		setPendingConfirm(null);
		setNicknameDraft(peer.nickname ?? "");
		setEditingNickname(true);
	};

	const handleSubmitNickname = async (e: FormEvent, peer: LedgerPeer) => {
		e.preventDefault();
		const cleaned = nicknameDraft.trim() || null;
		const result = await onSaveNickname?.(peer.id, cleaned);
		if (result !== false) {
			setEditingNickname(false);
		}
	};

	const handleSearchInput = (value: string) => {
		if (controlledSearchQuery === undefined) {
			setInternalSearchQuery(value);
		}
		onSearchQueryChange?.(value);
	};

	const handleSearchFormSubmit = (e: FormEvent) => {
		e.preventDefault();
		const cleaned = searchQuery.trim().replace(/^@+/, "");
		if (cleaned.length < 2) return;
		onSearchSubmit?.(cleaned);
	};

	const handleCreateInviteSubmit = (e: FormEvent) => {
		e.preventDefault();
		onCreateInvite?.(inviteLabel.trim() || null);
		setInviteLabel("");
	};

	// Torn Yellow Pages strip skeleton while loading
	if (isLoading) {
		return (
			<ReceiptPaper
				paperStyle="yellowpages"
				tornTop
				tornBottom
				tearRoughness={1.2}
				grainStrength={0.14}
				lightStrength={0.05}
				animateEntry={false}
				ariaLabel="Loading friends directory"
				ariaBusy
				className={cn("-rotate-[0.35deg]", className)}
				bodyClassName="px-4 py-3 animate-pulse sm:px-5"
			>
				<div className="mb-2 flex items-center justify-between border-b-[3px] border-double border-[var(--yp-rule)] pb-1">
					<div className="h-2.5 w-28 bg-[var(--yp-ink)]/15" />
					<div className="h-2.5 w-10 bg-[var(--yp-ink)]/15" />
				</div>
				<div className="flex items-center justify-between gap-3">
					<div className="flex items-center gap-2.5">
						<div className="flex -space-x-1.5">
							{[0, 1, 2].map((slot) => (
								<div
									key={slot}
									className="h-7 w-7 border border-[var(--yp-rule)] bg-[var(--yp-ink)]/12 ring-2 ring-[var(--yp-ring)]"
								/>
							))}
						</div>
						<div className="h-4 w-24 bg-[var(--yp-ink)]/15" />
					</div>
					<div className="h-7 w-16 bg-[var(--yp-ink)]/15" />
				</div>
			</ReceiptPaper>
		);
	}

	const firstIncoming = incomingRequests[0] ?? null;
	const cleanedSearch = searchQuery.trim().replace(/^@+/, "");
	const selectedBalance = selectedPeer
		? formatPeerBalanceShort(selectedPeer.netBalance, currency, locale)
		: null;

	const renderDirectoryBody = () => (
		<>
			{/* Engraved Calling-Card Case Header */}
			<div className="flex items-start justify-between gap-2">
				<div>
					<p className="text-[11px] font-bold tracking-[0.18em] text-[var(--paper-muted)] uppercase">
						Calling Cards
					</p>
					<div className="mt-0.5 flex items-baseline gap-2">
						<h2
							id={sheetTitleId}
							className="display-title text-2xl leading-none font-bold tracking-tight text-[var(--paper-ink)]"
						>
							{title}
						</h2>
						<span className="hand-note text-sm text-[var(--paper-muted)]">
							{peers.length === 0
								? "case empty"
								: `${peers.length} ${peers.length === 1 ? "card" : "cards"}`}
						</span>
					</div>
				</div>

				<button
					ref={closeButtonRef}
					type="button"
					onClick={() => setOpenState(false)}
					aria-label={`Close ${title.toLowerCase()}`}
					className="inline-flex h-9 w-9 cursor-pointer items-center justify-center border border-[var(--paper-border-strong)] bg-[var(--paper)] text-[var(--paper-muted)] hover:text-[var(--paper-ink)] sm:h-8 sm:w-8"
				>
					<X className="h-4 w-4" aria-hidden="true" />
				</button>
			</div>

			<div
				role="tablist"
				aria-label="Friends sections"
				className="mt-3.5 flex flex-wrap items-center gap-4"
			>
				<button
					type="button"
					role="tab"
					aria-selected={activeTab === "friends"}
					aria-controls={panelFriendsId}
					onClick={() => handleSelectTab("friends")}
					className={cn(
						"cursor-pointer border-b-2 pb-1.5 text-xs font-bold transition-colors",
						activeTab === "friends"
							? "border-[var(--paper-ink)] text-[var(--paper-ink)]"
							: "border-transparent text-[var(--paper-muted)] hover:border-[var(--paper-border-strong)] hover:text-[var(--paper-ink)]",
					)}
				>
					Cards ({peers.length})
				</button>

				<button
					type="button"
					role="tab"
					aria-selected={activeTab === "requests"}
					aria-controls={panelRequestsId}
					onClick={() => handleSelectTab("requests")}
					className={cn(
						"inline-flex cursor-pointer items-center gap-1.5 border-b-2 pb-1.5 text-xs font-bold transition-colors",
						activeTab === "requests"
							? "border-[var(--paper-ink)] text-[var(--paper-ink)]"
							: "border-transparent text-[var(--paper-muted)] hover:border-[var(--paper-border-strong)] hover:text-[var(--paper-ink)]",
					)}
				>
					<span>Requests</span>
					{incomingRequests.length > 0 ? (
						<span className="inline-flex min-w-4 items-center justify-center bg-[var(--stamp-green)] px-1.5 py-0.5 text-[10px] leading-none font-bold text-white dark:text-[#0f1a14]">
							{incomingRequests.length}
						</span>
					) : requestsBadgeCount > 0 ? (
						<span className="text-[11px] font-semibold text-[var(--paper-muted)]">
							({requestsBadgeCount})
						</span>
					) : null}
				</button>

				<button
					type="button"
					role="tab"
					aria-selected={activeTab === "add"}
					aria-controls={panelAddId}
					onClick={() => handleSelectTab("add")}
					className={cn(
						"inline-flex cursor-pointer items-center gap-1 border-b-2 pb-1.5 text-xs font-bold transition-colors",
						activeTab === "add"
							? "border-[var(--paper-ink)] text-[var(--paper-ink)]"
							: "border-transparent text-[var(--paper-ink)]/80 hover:border-[var(--paper-border-strong)] hover:text-[var(--paper-ink)]",
					)}
				>
					<Plus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
					<span>Add peer</span>
				</button>
			</div>

			<div className="receipt-divider my-3" aria-hidden="true" />

			{/* Scrollable Calling-Card Stack */}
			<div
				className={cn(
					"space-y-3",
					presentation === "sheet" &&
						"min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5",
				)}
			>
				{/* TAB 1: Calling Cards */}
				{activeTab === "friends" ? (
					<div id={panelFriendsId} role="tabpanel" className="space-y-3">
						{/* Incoming unfiled calling card nudge */}
						{firstIncoming ? (
							<div className="border border-dashed border-[var(--stamp-green)]/65 bg-[var(--paper-alt)]/75 p-1.5">
								<div className="flex flex-wrap items-center justify-between gap-2.5 border border-[var(--stamp-green)]/30 px-3 py-2.5">
									<div className="flex min-w-0 items-center gap-2.5">
										<span
											className={cn(
												"flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--paper-border-strong)] text-[11px] font-bold",
												getFriendAvatarTone(firstIncoming.name),
											)}
										>
											{getInitials(firstIncoming.name)}
										</span>
										<div className="min-w-0">
											<p className="text-[10.5px] font-bold tracking-[0.14em] text-[var(--stamp-green)] uppercase">
												New calling card
											</p>
											<p className="display-title truncate text-base leading-tight font-bold text-[var(--paper-ink)]">
												{firstIncoming.name}
											</p>
											<p className="truncate text-xs text-[var(--paper-muted)]">
												@{firstIncoming.handle}
												{incomingRequests.length > 1
													? ` · +${incomingRequests.length - 1} more`
													: ""}
											</p>
										</div>
									</div>

									<div className="flex shrink-0 items-center gap-1.5">
										<button
											type="button"
											disabled={isBusy}
											onClick={() =>
												onAcceptRequest?.(firstIncoming.connectionId)
											}
											className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--stamp-green)] px-3 py-1 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-55 dark:text-[#0f1a14]"
										>
											{busyActionKey ===
											`accept:${firstIncoming.connectionId}` ? (
												<Loader2
													className="h-3 w-3 animate-spin"
													aria-hidden="true"
												/>
											) : (
												<Check
													className="h-3 w-3 stroke-[2.5]"
													aria-hidden="true"
												/>
											)}
											Keep card
										</button>
										<button
											type="button"
											disabled={isBusy}
											aria-label={`Decline ${firstIncoming.name}`}
											onClick={() =>
												onDeclineRequest?.(firstIncoming.connectionId)
											}
											className="receipt-btn inline-flex h-8 w-8 cursor-pointer items-center justify-center bg-[var(--paper)] text-[var(--paper-muted)] hover:text-[var(--paper-ink)] disabled:cursor-not-allowed disabled:opacity-55"
										>
											<X className="h-3.5 w-3.5" aria-hidden="true" />
										</button>
										{incomingRequests.length > 1 ? (
											<button
												type="button"
												onClick={() => handleSelectTab("requests")}
												className="min-h-8 cursor-pointer px-1.5 text-xs font-bold text-[var(--paper-ink)] underline underline-offset-2"
											>
												All ({incomingRequests.length})
											</button>
										) : null}
									</div>
								</div>
							</div>
						) : null}

						{peers.length === 0 ? (
							<div className="calling-card p-1.5">
								<div className="calling-card-frame flex flex-col items-center justify-center px-5 py-7 text-center">
									<Users
										className="h-5 w-5 text-[var(--paper-muted)]"
										aria-hidden="true"
									/>
									<p className="display-title mt-2 text-lg font-bold text-[var(--paper-ink)]">
										Your card case is empty
									</p>
									<p className="hand-note mt-1 max-w-xs text-base text-[var(--paper-muted)]">
										Find a friend by @handle or hand over a single-use calling
										card slip.
									</p>
									<button
										type="button"
										onClick={() => handleSelectTab("add")}
										className="receipt-btn mt-4 inline-flex min-h-9 cursor-pointer items-center gap-1.5 bg-[var(--paper-ink)] px-3.5 py-1.5 text-xs font-bold text-[var(--paper)]"
									>
										<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
										Add your first friend
									</button>
								</div>
							</div>
						) : (
							<>
								{/* Search bar appears automatically once roster has 4+ cards */}
								{peers.length >= 4 ? (
									<div className="relative">
										<Search
											className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--paper-muted)]"
											aria-hidden="true"
										/>
										<input
											type="text"
											value={rosterFilter}
											onChange={(e) => setRosterFilter(e.target.value)}
											aria-label="Filter calling cards"
											placeholder="Find a card by name or @handle…"
											className="w-full border border-[var(--paper-border-strong)] bg-[var(--paper)] py-2 pr-9 pl-8 text-xs text-[var(--paper-ink)] outline-none placeholder:text-[var(--paper-muted)]/75 focus:border-[var(--paper-ink)]"
										/>
										{rosterFilter ? (
											<button
												type="button"
												aria-label="Clear card filter"
												onClick={() => setRosterFilter("")}
												className="absolute top-1/2 right-1.5 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
											>
												<X className="h-3.5 w-3.5" aria-hidden="true" />
											</button>
										) : null}
									</div>
								) : null}

								{/* Only show compact active-filter banner if search query hides the active card */}
								{isSelectedHiddenByFilter && selectedPeer ? (
									<div className="flex items-center justify-between border border-dashed border-[var(--stamp-green)]/55 bg-[var(--stamp-green)]/10 px-3 py-1.5 text-xs">
										<span className="hand-note text-sm text-[var(--paper-ink)]">
											Viewing {selectedPeer.displayName} in notebook
										</span>
										<button
											type="button"
											onClick={handleClearSelection}
											className="cursor-pointer font-bold text-[var(--stamp-green)] underline underline-offset-2 hover:opacity-80"
										>
											Show all
										</button>
									</div>
								) : null}

								{orderedFilteredPeers.length === 0 ? (
									<p className="hand-note py-4 text-center text-base text-[var(--paper-muted)]">
										No calling cards match "{rosterFilter}".
									</p>
								) : (
									<ul aria-label="Connected friends" className="space-y-2.5">
										{orderedFilteredPeers.map((peer) => (
											<CallingCardItem
												key={peer.connectionId}
												peer={peer}
												currency={currency}
												locale={locale}
												isSelected={selectedPeer?.id === peer.id}
												hasAnySelection={selectedPeer !== null}
												isManaging={managingPeerId === peer.id}
												isBusy={isBusy}
												busyActionKey={busyActionKey}
												editingNickname={editingNickname}
												nicknameDraft={nicknameDraft}
												pendingConfirm={pendingConfirm}
												presentation={presentation}
												onFocusPeer={handleFocusPeer}
												onToggleManage={handleToggleManagePeer}
												onNewEntryForPeer={onNewEntryForPeer}
												onStartEditNickname={handleStartEditNickname}
												onNicknameDraftChange={setNicknameDraft}
												onSubmitNickname={handleSubmitNickname}
												onCancelNickname={() => setEditingNickname(false)}
												onRequestConfirm={setPendingConfirm}
												onConfirmRemove={(id) => {
													onRemovePeer?.(id);
													setPendingConfirm(null);
													setManagingPeerId(null);
												}}
												onConfirmBlock={(id) => {
													onBlockPeer?.(id);
													setPendingConfirm(null);
													setManagingPeerId(null);
												}}
												hasNicknameHandler={Boolean(onSaveNickname)}
												hasRemoveHandler={Boolean(onRemovePeer)}
												hasBlockHandler={Boolean(onBlockPeer)}
												onCloseSheet={() => setOpenState(false)}
											/>
										))}
									</ul>
								)}
							</>
						)}
					</div>
				) : null}

				{/* TAB 2: Pending calling-card requests, active invites & blocked disclosure */}
				{activeTab === "requests" ? (
					<div id={panelRequestsId} role="tabpanel" className="space-y-4">
						{incomingRequests.length === 0 &&
						outgoingRequests.length === 0 &&
						pendingActiveInvites.length === 0 ? (
							<div className="calling-card p-1.5">
								<div className="calling-card-frame px-4 py-6 text-center">
									<p className="hand-note text-base text-[var(--paper-muted)]">
										All quiet — no incoming calling cards or open invite slips.
									</p>
									<button
										type="button"
										onClick={() => handleSelectTab("add")}
										className="receipt-btn mt-3 inline-flex min-h-8 cursor-pointer items-center gap-1.5 bg-[var(--paper)] px-3 py-1.5 text-xs font-bold text-[var(--paper-ink)]"
									>
										<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
										Add someone
									</button>
								</div>
							</div>
						) : (
							<>
								{incomingRequests.length > 0 ? (
									<div>
										<p className="text-[11px] font-bold tracking-[0.14em] text-[var(--paper-muted)] uppercase">
											Incoming cards ({incomingRequests.length})
										</p>
										<ul
											aria-label="Incoming peer requests"
											className="mt-2 space-y-2"
										>
											{incomingRequests.map((req) => (
												<li
													key={req.connectionId}
													className="calling-card p-1.5"
												>
													<div className="calling-card-frame flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5">
														<div className="flex min-w-0 items-center gap-2.5">
															<span
																className={cn(
																	"flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--paper-border-strong)] text-[11px] font-bold",
																	getFriendAvatarTone(req.name),
																)}
															>
																{getInitials(req.name)}
															</span>
															<div className="min-w-0">
																<p className="display-title truncate text-base leading-tight font-bold text-[var(--paper-ink)]">
																	{req.name}
																</p>
																<p className="truncate text-xs text-[var(--paper-muted)]">
																	@{req.handle} ·{" "}
																	{formatEntryDate(req.createdAt, locale)}
																</p>
															</div>
														</div>

														<div className="flex items-center gap-1.5">
															<button
																type="button"
																disabled={isBusy}
																onClick={() =>
																	onAcceptRequest?.(req.connectionId)
																}
																className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--stamp-green)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-55 dark:text-[#0f1a14]"
															>
																{busyActionKey ===
																`accept:${req.connectionId}` ? (
																	<Loader2
																		className="h-3 w-3 animate-spin"
																		aria-hidden="true"
																	/>
																) : (
																	<Check
																		className="h-3 w-3 stroke-[2.5]"
																		aria-hidden="true"
																	/>
																)}
																Accept
															</button>
															<button
																type="button"
																disabled={isBusy}
																onClick={() =>
																	onDeclineRequest?.(req.connectionId)
																}
																className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--paper-alt)] px-2.5 py-1.5 text-xs font-bold text-[var(--paper-ink)] disabled:opacity-55"
															>
																{busyActionKey ===
																`decline:${req.connectionId}` ? (
																	<Loader2
																		className="h-3 w-3 animate-spin"
																		aria-hidden="true"
																	/>
																) : (
																	<X className="h-3 w-3" aria-hidden="true" />
																)}
																Decline
															</button>
														</div>
													</div>
												</li>
											))}
										</ul>
									</div>
								) : null}

								{outgoingRequests.length > 0 ? (
									<div
										className={cn(
											incomingRequests.length > 0 && "receipt-divider pt-3",
										)}
									>
										<p className="text-[11px] font-bold tracking-[0.14em] text-[var(--paper-muted)] uppercase">
											Cards sent ({outgoingRequests.length})
										</p>
										<ul
											aria-label="Outgoing peer requests"
											className="mt-2 space-y-2"
										>
											{outgoingRequests.map((req) => (
												<li
													key={req.connectionId}
													className="calling-card p-1.5"
												>
													<div className="calling-card-frame flex items-center justify-between gap-2.5 px-3 py-2.5">
														<div className="flex min-w-0 items-center gap-2.5">
															<span
																className={cn(
																	"flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--paper-border-strong)] text-[11px] font-bold",
																	getFriendAvatarTone(req.name),
																)}
															>
																{getInitials(req.name)}
															</span>
															<div className="min-w-0">
																<p className="display-title truncate text-base leading-tight font-bold text-[var(--paper-ink)]">
																	{req.name}
																</p>
																<p className="truncate text-xs text-[var(--paper-muted)]">
																	@{req.handle} · sent{" "}
																	{formatEntryDate(req.createdAt, locale)}
																</p>
															</div>
														</div>

														<div className="flex shrink-0 items-center gap-1.5">
															<span className="hidden items-center gap-1 border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-alt)] px-2 py-1 text-[11px] font-semibold text-[var(--paper-muted)] sm:inline-flex">
																<Clock className="h-3 w-3" aria-hidden="true" />
																Waiting
															</span>
															<button
																type="button"
																disabled={isBusy}
																onClick={() =>
																	onCancelRequest?.(req.connectionId)
																}
																className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--paper)] px-2.5 py-1.5 text-xs font-bold text-[var(--paper-ink)] disabled:opacity-55"
															>
																{busyActionKey ===
																`cancel:${req.connectionId}` ? (
																	<Loader2
																		className="h-3 w-3 animate-spin"
																		aria-hidden="true"
																	/>
																) : (
																	<X className="h-3 w-3" aria-hidden="true" />
																)}
																Cancel
															</button>
														</div>
													</div>
												</li>
											))}
										</ul>
									</div>
								) : null}

								{pendingActiveInvites.length > 0 ? (
									<div
										className={cn(
											(incomingRequests.length > 0 ||
												outgoingRequests.length > 0) &&
												"receipt-divider pt-3",
										)}
									>
										<p className="text-[11px] font-bold tracking-[0.14em] text-[var(--paper-muted)] uppercase">
											Open invite slips ({pendingActiveInvites.length})
										</p>
										<ul
											aria-label="Active invite links"
											className="mt-2 divide-y divide-dashed divide-[var(--paper-border-strong)] border border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/45 px-3"
										>
											{pendingActiveInvites.map((inv) => (
												<li
													key={inv.id}
													className="flex items-center justify-between gap-2.5 py-2.5"
												>
													<div className="flex min-w-0 items-center gap-2.5">
														<span className="flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--paper-border-strong)] bg-[var(--paper)] text-[var(--paper-muted)]">
															<Link2
																className="h-3.5 w-3.5"
																aria-hidden="true"
															/>
														</span>
														<div className="min-w-0">
															<p className="truncate text-sm font-bold text-[var(--paper-ink)]">
																{inv.inviteeLabel ?? "Single-use invite slip"}
															</p>
															<p className="truncate text-xs text-[var(--paper-muted)]">
																Expires {formatEntryDate(inv.expiresAt, locale)}
															</p>
														</div>
													</div>

													<button
														type="button"
														disabled={isBusy}
														onClick={() => onRevokeInvite?.(inv.id)}
														className="receipt-btn inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 border-[var(--stamp-warm)]/45 bg-[var(--paper)] px-2.5 py-1.5 text-xs font-bold text-[var(--stamp-warm)] disabled:opacity-55"
													>
														{busyActionKey === `invite:revoke:${inv.id}` ? (
															<Loader2
																className="h-3 w-3 animate-spin"
																aria-hidden="true"
															/>
														) : (
															<Trash2 className="h-3 w-3" aria-hidden="true" />
														)}
														Revoke
													</button>
												</li>
											))}
										</ul>
									</div>
								) : null}
							</>
						)}

						{blockedPeers.length > 0 ? (
							<div className="receipt-divider pt-3">
								<button
									type="button"
									aria-expanded={showBlocked}
									onClick={() => setShowBlocked((prev) => !prev)}
									className="flex min-h-8 w-full cursor-pointer items-center justify-between text-xs font-bold text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
								>
									<span>Blocked peers ({blockedPeers.length})</span>
									{showBlocked ? (
										<ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
									) : (
										<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
									)}
								</button>

								{showBlocked ? (
									<ul
										aria-label="Blocked peers"
										className="mt-2 divide-y divide-dashed divide-[var(--paper-border-strong)]"
									>
										{blockedPeers.map((item) => (
											<li
												key={item.connectionId}
												className="flex items-center justify-between gap-2.5 py-2.5 first:pt-1 last:pb-0"
											>
												<div className="min-w-0">
													<p className="display-title truncate text-base font-bold text-[var(--paper-ink)]">
														{item.name}
													</p>
													<p className="truncate text-xs text-[var(--paper-muted)]">
														@{item.handle}
													</p>
												</div>

												<button
													type="button"
													disabled={isBusy}
													onClick={() => onUnblockPeer?.(item.peerId)}
													className="receipt-btn inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 bg-[var(--paper)] px-2.5 py-1.5 text-xs font-bold text-[var(--paper-ink)] disabled:opacity-55"
												>
													{busyActionKey === `unblock:${item.peerId}` ? (
														<Loader2
															className="h-3 w-3 animate-spin"
															aria-hidden="true"
														/>
													) : (
														<ShieldCheck
															className="h-3 w-3"
															aria-hidden="true"
														/>
													)}
													Unblock
												</button>
											</li>
										))}
									</ul>
								) : null}
							</div>
						) : null}
					</div>
				) : null}

				{/* TAB 3: Add peer inline (search @handle + calling card invite slip) */}
				{activeTab === "add" ? (
					<div id={panelAddId} role="tabpanel" className="space-y-4">
						<div>
							<label
								htmlFor={searchInputId}
								className="hand-note block text-base text-[var(--paper-ink)]/85"
							>
								Look up a friend by @handle
							</label>
							<form
								onSubmit={handleSearchFormSubmit}
								className="mt-1.5 flex items-center gap-2"
							>
								<div className="relative min-w-0 flex-1">
									<Search
										className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--paper-muted)]"
										aria-hidden="true"
									/>
									<input
										id={searchInputId}
										type="text"
										value={searchQuery}
										onChange={(e) => handleSearchInput(e.target.value)}
										placeholder="@maya, @devon…"
										autoComplete="off"
										className="w-full border border-[var(--paper-border-strong)] bg-[var(--paper)] py-2 pr-9 pl-8 text-xs font-medium text-[var(--paper-ink)] outline-none placeholder:text-[var(--paper-muted)]/75 focus:border-[var(--paper-ink)]"
									/>
									{isSearching ? (
										<Loader2
											className="absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[var(--stamp-green)]"
											aria-hidden="true"
										/>
									) : searchQuery ? (
										<button
											type="button"
											aria-label="Clear search"
											onClick={() => handleSearchInput("")}
											className="absolute top-1/2 right-1.5 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
										>
											<X className="h-3.5 w-3.5" aria-hidden="true" />
										</button>
									) : null}
								</div>

								<button
									type="submit"
									disabled={cleanedSearch.length < 2 || isSearching}
									className="receipt-btn inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 bg-[var(--paper-ink)] px-3.5 py-2 text-xs font-bold text-[var(--paper)] disabled:cursor-not-allowed disabled:opacity-50"
								>
									Find
								</button>
							</form>

							{searchError ? (
								<p
									role="alert"
									className="mt-1.5 text-xs font-semibold text-[var(--stamp-warm)]"
								>
									{searchError}
								</p>
							) : null}

							{searchResults.length > 0 ? (
								<ul
									aria-label="Peer search results"
									className="mt-2.5 space-y-2"
								>
									{searchResults.map((result) => (
										<li key={result.id} className="calling-card p-1.5">
											<div className="calling-card-frame flex items-center justify-between gap-2.5 px-3 py-2">
												<div className="flex min-w-0 items-center gap-2.5">
													<span
														className={cn(
															"flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--paper-border-strong)] text-[11px] font-bold",
															getFriendAvatarTone(result.name),
														)}
													>
														{getInitials(result.name)}
													</span>
													<div className="min-w-0">
														<p className="display-title truncate text-base leading-tight font-bold text-[var(--paper-ink)]">
															{result.name}
														</p>
														<p className="truncate text-xs text-[var(--paper-muted)]">
															@{result.handle}
														</p>
													</div>
												</div>

												{result.relationship === "accepted" ? (
													<span className="receipt-stamp shrink-0 px-2 py-0.5 text-[10.5px] text-[var(--stamp-green)]">
														In case
													</span>
												) : result.relationship === "pending_out" ? (
													<span className="inline-flex shrink-0 items-center gap-1 border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-alt)] px-2 py-1 text-[11px] font-semibold text-[var(--paper-muted)]">
														<Clock className="h-3 w-3" aria-hidden="true" />
														Sent
													</span>
												) : result.relationship === "pending_in" &&
													result.connectionId ? (
													<button
														type="button"
														disabled={isBusy}
														onClick={() =>
															onAcceptRequest?.(result.connectionId as string)
														}
														className="receipt-btn inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 bg-[var(--stamp-green)] px-2.5 py-1 text-xs font-bold text-white disabled:opacity-55 dark:text-[#0f1a14]"
													>
														<Check
															className="h-3 w-3 stroke-[2.5]"
															aria-hidden="true"
														/>
														Accept
													</button>
												) : (
													<button
														type="button"
														disabled={isBusy}
														onClick={() =>
															onSendRequest?.(result.handle, result)
														}
														className="receipt-btn inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 bg-[var(--paper-ink)] px-2.5 py-1 text-xs font-bold text-[var(--paper)] disabled:opacity-55"
													>
														{busyActionKey === `send:${result.id}` ||
														busyActionKey === `send:${result.handle}` ? (
															<Loader2
																className="h-3 w-3 animate-spin"
																aria-hidden="true"
															/>
														) : (
															<UserPlus
																className="h-3 w-3"
																aria-hidden="true"
															/>
														)}
														Exchange
													</button>
												)}
											</div>
										</li>
									))}
								</ul>
							) : cleanedSearch.length >= 2 && !isSearching && !searchError ? (
								<p className="hand-note mt-2 text-sm text-[var(--paper-muted)]">
									No handle matches "@{cleanedSearch}" — hand over a calling
									card invite below instead.
								</p>
							) : null}
						</div>

						<div className="receipt-divider pt-3.5">
							<label
								htmlFor={inviteInputId}
								className="hand-note block text-base text-[var(--paper-ink)]/85"
							>
								Or print a single-use calling card invite
							</label>
							<form
								onSubmit={handleCreateInviteSubmit}
								className="mt-1.5 flex flex-wrap items-center gap-2"
							>
								<input
									id={inviteInputId}
									type="text"
									maxLength={120}
									value={inviteLabel}
									onChange={(e) => setInviteLabel(e.target.value)}
									placeholder="Note for yourself (e.g. Roommate Sam)"
									className="min-w-0 flex-1 border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-2 text-xs text-[var(--paper-ink)] outline-none placeholder:text-[var(--paper-muted)]/75 focus:border-[var(--paper-ink)]"
								/>
								<button
									type="submit"
									disabled={isBusy}
									className="receipt-btn inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 bg-[var(--paper-alt)] px-3.5 py-2 text-xs font-bold text-[var(--paper-ink)] disabled:opacity-55"
								>
									{busyActionKey === "invite:create" ? (
										<Loader2
											className="h-3.5 w-3.5 animate-spin"
											aria-hidden="true"
										/>
									) : (
										<Link2 className="h-3.5 w-3.5" aria-hidden="true" />
									)}
									Make card
								</button>
							</form>

							{latestInvite ? (
								<div className="calling-card mt-3 p-1.5">
									<div className="calling-card-frame border-dashed border-[var(--stamp-green)]/60 bg-[var(--paper-alt)]/55 p-3">
										<div className="flex flex-wrap items-center justify-between gap-2">
											<div>
												<p className="text-[10.5px] font-bold tracking-[0.14em] text-[var(--stamp-green)] uppercase">
													Single-use invite card
												</p>
												<p className="display-title text-base font-bold text-[var(--paper-ink)]">
													{latestInvite.inviteeLabel ?? "Personal invitation"}
												</p>
											</div>
											<button
												type="button"
												onClick={() => onCopyInvite?.(latestInvite)}
												className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--stamp-green)] px-2.5 py-1 text-xs font-bold text-white dark:text-[#0f1a14]"
											>
												{copiedInviteId === latestInvite.id ? (
													<>
														<Check
															className="h-3 w-3 stroke-[2.5]"
															aria-hidden="true"
														/>
														Copied
													</>
												) : (
													<>
														<Copy className="h-3 w-3" aria-hidden="true" />
														Copy link
													</>
												)}
											</button>
										</div>
										<p className="mt-1.5 truncate font-mono text-[11px] text-[var(--paper-muted)]">
											{latestInvite.url}
										</p>
									</div>
								</div>
							) : null}
						</div>
					</div>
				) : null}
			</div>
		</>
	);

	return (
		<div className={cn("w-full space-y-2.5", className)}>
			{/* Home screen resting trigger: Torn-out Yellow Pages phonebook strip */}
			<ReceiptPaper
				paperStyle="yellowpages"
				tornTop
				tornBottom
				tearRoughness={1.25}
				grainStrength={0.14}
				lightStrength={0.05}
				animateEntry={false}
				ariaLabel="Yellow Pages friends directory"
				className="-rotate-[0.35deg]"
				bodyClassName="px-4 py-2.5 text-[var(--yp-ink)] sm:px-5"
			>
				{/* Vintage phonebook directory micro running-head */}
				<div className="mb-1.5 flex items-center justify-between gap-2 border-b-[3px] border-double border-[var(--yp-rule)] pb-1">
					<span className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold tracking-[0.15em] text-[var(--yp-muted)] uppercase">
						{selectedPeer ? (
							<>
								<span
									aria-hidden="true"
									className="h-1.5 w-1.5 bg-[var(--yp-credit)]"
								/>
								Yellow Pages · Filtering
							</>
						) : (
							"Yellow Pages · Friends"
						)}
					</span>
					<span className="font-mono text-[10.5px] font-bold tracking-[0.12em] text-[var(--yp-muted)] uppercase">
						{selectedPeer ? "Viewing" : "A — Z"}
					</span>
				</div>

				{/* Clipped phonebook entry line */}
				<div className="flex items-center justify-between gap-2">
					{selectedPeer && selectedBalance ? (
						<>
							<button
								type="button"
								aria-expanded={isOpen}
								onClick={() => openToTab("friends")}
								className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--yp-ink)] sm:min-h-8"
							>
								<span
									className={cn(
										"flex h-7 w-7 shrink-0 items-center justify-center border border-[var(--yp-rule)] text-[10.5px] font-bold",
										getFriendAvatarTone(selectedPeer.displayName),
									)}
								>
									{getInitials(selectedPeer.displayName)}
								</span>

								<span className="display-title truncate text-base leading-none font-bold">
									{selectedPeer.displayName}
								</span>

								<span className="hidden truncate font-mono text-[11px] text-[var(--yp-muted)] sm:inline">
									@{selectedPeer.handle}
								</span>

								<span
									aria-hidden="true"
									className="min-w-2 flex-1 border-b border-dotted border-[var(--yp-rule)]"
								/>

								<span
									className={cn(
										"hand-display shrink-0 text-lg leading-none font-bold tabular-nums",
										selectedBalance.tone === "credit"
											? "text-[var(--yp-credit)]"
											: selectedBalance.tone === "borrow"
												? "text-[var(--yp-borrow)]"
												: "text-[var(--yp-muted)]",
									)}
								>
									{selectedBalance.amountText}
								</span>
							</button>

							<div className="flex shrink-0 items-center gap-1.5">
								{onNewEntryForPeer ? (
									<button
										type="button"
										onClick={() => onNewEntryForPeer(selectedPeer)}
										className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-[var(--yp-ink)] bg-[var(--yp-ink)] px-2.5 py-1 text-xs font-bold text-[var(--yp-ring)] transition hover:opacity-90"
									>
										<Plus className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
										<span>Note</span>
									</button>
								) : null}

								<button
									type="button"
									onClick={handleClearSelection}
									aria-label={`Clear ${selectedPeer.displayName} filter`}
									className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[var(--yp-rule)] bg-[var(--yp-ink)]/8 transition hover:bg-[var(--yp-ink)]/15"
								>
									<X className="h-3.5 w-3.5" aria-hidden="true" />
								</button>
							</div>
						</>
					) : (
						<>
							<button
								type="button"
								aria-expanded={isOpen}
								onClick={() =>
									isOpen && activeTab === "friends"
										? setOpenState(false)
										: openToTab("friends")
								}
								className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--yp-ink)] sm:min-h-8"
							>
								{previewAvatars.length > 0 ? (
									<div
										className="flex shrink-0 -space-x-1.5"
										aria-hidden="true"
									>
										{previewAvatars.map((peer) => (
											<span
												key={peer.connectionId}
												className={cn(
													"flex h-7 w-7 items-center justify-center border border-[var(--yp-rule)] text-[10.5px] font-bold ring-2 ring-[var(--yp-ring)]",
													getFriendAvatarTone(peer.displayName),
												)}
											>
												{getInitials(peer.displayName)}
											</span>
										))}
										{overflowAvatarCount > 0 ? (
											<span className="flex h-7 w-7 items-center justify-center border border-[var(--yp-rule)] bg-[var(--yp-ink)]/12 text-[10.5px] font-extrabold text-[var(--yp-ink)] ring-2 ring-[var(--yp-ring)]">
												+{overflowAvatarCount}
											</span>
										) : null}
									</div>
								) : (
									<span className="flex h-7 w-7 shrink-0 items-center justify-center border border-dashed border-[var(--yp-rule)] bg-[var(--yp-ink)]/8">
										<Users className="h-3.5 w-3.5" aria-hidden="true" />
									</span>
								)}

								<span className="display-title shrink-0 text-base leading-none font-bold">
									{peers.length > 0
										? `${peers.length} ${peers.length === 1 ? "Friend" : "Friends"}`
										: "No friends"}
								</span>

								<span
									aria-hidden="true"
									className="min-w-2 flex-1 border-b border-dotted border-[var(--yp-rule)]"
								/>

								<span className="hidden shrink-0 font-mono text-[10.5px] font-semibold tracking-wide text-[var(--yp-muted)] uppercase sm:inline">
									{peers.length > 0 ? "cards" : "add"}
								</span>
							</button>

							<div className="flex shrink-0 items-center gap-1.5">
								{incomingRequests.length > 0 ? (
									<button
										type="button"
										onClick={() => openToTab("requests")}
										aria-label={`${incomingRequests.length} incoming peer request${incomingRequests.length === 1 ? "" : "s"}`}
										className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-[var(--yp-credit)] bg-[var(--stamp-green)] px-2 py-1 text-[10.5px] font-extrabold tracking-wider text-white uppercase shadow-[0_1px_0_rgba(0,0,0,0.2)] transition hover:opacity-90 dark:text-[#0f1a14]"
									>
										<span>{incomingRequests.length} new</span>
									</button>
								) : null}

								<button
									type="button"
									onClick={() => openToTab("add")}
									aria-label="Add peer"
									className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-[var(--yp-rule)] bg-[var(--yp-ink)]/8 px-2 py-1 text-xs font-bold transition hover:bg-[var(--yp-ink)] hover:text-[var(--yp-ring)]"
								>
									<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
									<span className="hidden sm:inline">Add</span>
								</button>

								<button
									type="button"
									aria-expanded={isOpen}
									aria-label={
										isOpen ? "Hide calling cards" : "Open calling cards"
									}
									onClick={() =>
										isOpen ? setOpenState(false) : openToTab("friends")
									}
									className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[var(--yp-rule)] bg-[var(--yp-ink)]/6 transition hover:bg-[var(--yp-ink)]/15"
								>
									{presentation === "inline" ? (
										isOpen ? (
											<ChevronUp className="h-4 w-4" aria-hidden="true" />
										) : (
											<ChevronDown className="h-4 w-4" aria-hidden="true" />
										)
									) : (
										<ChevronRight className="h-4 w-4" aria-hidden="true" />
									)}
								</button>
							</div>
						</>
					)}
				</div>
			</ReceiptPaper>

			{/* ON-DEMAND MODE A: Inline fold-out calling-card case */}
			{isOpen && presentation === "inline" ? (
				<ReceiptPaper
					paperStyle="receipt"
					tornBottom={false}
					tornTop={false}
					animateEntry={false}
					ariaLabel={title}
					className="sheet-slide-up"
					bodyClassName="px-5 py-4 sm:px-6 sm:py-5"
				>
					{renderDirectoryBody()}
				</ReceiptPaper>
			) : null}

			{/* ON-DEMAND MODE B (default): Mobile-first slide-up calling-card sheet */}
			{isOpen && presentation === "sheet" ? (
				<div
					role="dialog"
					aria-modal="true"
					aria-labelledby={sheetTitleId}
					className="sheet-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
				>
					<button
						type="button"
						tabIndex={-1}
						aria-label="Close calling cards sheet"
						onClick={() => setOpenState(false)}
						className="fixed inset-0 cursor-default bg-transparent"
					/>
					<div className="sheet-slide-up relative z-10 w-full max-w-lg sm:max-w-md">
						<ReceiptPaper
							paperStyle="receipt"
							tornBottom={false}
							tornTop={false}
							animateEntry={false}
							ariaLabel={title}
							bodyClassName="flex max-h-[84dvh] flex-col px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-5 sm:pb-5"
						>
							{/* Mobile tactile pull-bar indicator */}
							<div
								aria-hidden="true"
								className="mx-auto mb-3 h-1 w-10 bg-[var(--paper-border-strong)] sm:hidden"
							/>
							{renderDirectoryBody()}
						</ReceiptPaper>
					</div>
				</div>
			) : null}
		</div>
	);
}
