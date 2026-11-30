import { Plus, X } from "lucide-react";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import { cn } from "#/lib/utils";
import type {
	LedgerBlockedPeer,
	LedgerGeneratedInvite,
	LedgerPeer,
	LedgerPeerInvite,
	LedgerPeerRequest,
	LedgerPeerSearchResult,
} from "./ledger.types";
import { AddPeerTabPanel } from "./peers/AddPeerTabPanel";
import { CallingCardSheetShell } from "./peers/CallingCardSheetShell";
import { FriendsTabPanel } from "./peers/FriendsTabPanel";
import { formatPeerBalanceShort } from "./peers/peerBalanceFormat";
import { RequestsTabPanel } from "./peers/RequestsTabPanel";
import {
	YellowPagesStrip,
	YellowPagesStripSkeleton,
} from "./peers/YellowPagesStrip";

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
	/** Close the bottom sheet automatically after tapping a calling card to filter the ledger */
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
	const [internalSearchQuery, setInternalSearchQuery] = useState("");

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

	const setOpenState = useCallback(
		(next: boolean) => {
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
				setManagingPeerId(null);
				const trigger = lastTriggerRef.current;
				lastTriggerRef.current = null;
				if (trigger?.isConnected) {
					window.requestAnimationFrame(() => trigger.focus());
				}
			}
			onOpenChange?.(next);
		},
		[controlledOpen, onOpenChange],
	);

	const handleCloseSheet = useCallback(
		() => setOpenState(false),
		[setOpenState],
	);

	const openToTab = (tab: LedgerPeersTab) => {
		if (controlledTab === undefined) {
			setInternalTab(tab);
		}
		onTabChange?.(tab);
		setOpenState(true);
	};

	const handleSelectTab = (nextTab: LedgerPeersTab) => {
		if (controlledTab === undefined) {
			setInternalTab(nextTab);
		}
		onTabChange?.(nextTab);
	};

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

	// Pin the actively viewed calling card to the top when not filtering by text.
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

	const handleFocusPeer = (peer: LedgerPeer) => {
		const nextPeer = selectedPeer?.id === peer.id ? null : peer;
		if (controlledSelectedPeerId === undefined) {
			setInternalSelectedPeerId(nextPeer?.id ?? null);
		}
		onSelectPeer?.(nextPeer);
		if (shouldCloseOnSelect) {
			setOpenState(false);
		}
	};

	const handleClearSelection = () => {
		if (controlledSelectedPeerId === undefined) {
			setInternalSelectedPeerId(null);
		}
		onSelectPeer?.(null);
	};

	const handleSearchInput = (value: string) => {
		if (controlledSearchQuery === undefined) {
			setInternalSearchQuery(value);
		}
		onSearchQueryChange?.(value);
	};

	if (isLoading) {
		return <YellowPagesStripSkeleton className={className} />;
	}

	const selectedBalance = selectedPeer
		? formatPeerBalanceShort(selectedPeer.netBalance, currency, locale)
		: null;

	return (
		<div className={cn("w-full space-y-2.5", className)}>
			<YellowPagesStrip
				peers={peers}
				incomingCount={incomingRequests.length}
				selectedPeer={selectedPeer}
				selectedBalance={selectedBalance}
				isOpen={isOpen}
				activeTab={activeTab}
				presentation={presentation}
				onOpenToTab={openToTab}
				onClose={handleCloseSheet}
				onClearSelection={handleClearSelection}
				onNewEntryForPeer={onNewEntryForPeer}
			/>

			<CallingCardSheetShell
				isOpen={isOpen}
				presentation={presentation}
				title={title}
				sheetTitleId={sheetTitleId}
				closeButtonRef={closeButtonRef}
				onClose={handleCloseSheet}
			>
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
						onClick={handleCloseSheet}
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

				<div
					className={cn(
						"space-y-3",
						presentation === "sheet" &&
							"min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5",
					)}
				>
					{activeTab === "friends" ? (
						<FriendsTabPanel
							panelId={panelFriendsId}
							peers={peers}
							orderedFilteredPeers={orderedFilteredPeers}
							incomingRequests={incomingRequests}
							selectedPeer={selectedPeer}
							isSelectedHiddenByFilter={isSelectedHiddenByFilter}
							rosterFilter={rosterFilter}
							managingPeerId={managingPeerId}
							currency={currency}
							locale={locale}
							isBusy={isBusy}
							busyActionKey={busyActionKey}
							closeSheetOnNewEntry={presentation === "sheet"}
							onRosterFilterChange={setRosterFilter}
							onFocusPeer={handleFocusPeer}
							onClearSelection={handleClearSelection}
							onToggleManage={(peerId) =>
								setManagingPeerId((prev) => (prev === peerId ? null : peerId))
							}
							onOpenTab={handleSelectTab}
							onAcceptRequest={onAcceptRequest}
							onDeclineRequest={onDeclineRequest}
							onNewEntryForPeer={onNewEntryForPeer}
							onSaveNickname={onSaveNickname}
							onRemovePeer={onRemovePeer}
							onBlockPeer={onBlockPeer}
							onCloseSheet={handleCloseSheet}
						/>
					) : null}

					{activeTab === "requests" ? (
						<RequestsTabPanel
							panelId={panelRequestsId}
							incomingRequests={incomingRequests}
							outgoingRequests={outgoingRequests}
							pendingActiveInvites={pendingActiveInvites}
							blockedPeers={blockedPeers}
							locale={locale}
							isBusy={isBusy}
							busyActionKey={busyActionKey}
							onOpenAddTab={() => handleSelectTab("add")}
							onAcceptRequest={onAcceptRequest}
							onDeclineRequest={onDeclineRequest}
							onCancelRequest={onCancelRequest}
							onRevokeInvite={onRevokeInvite}
							onUnblockPeer={onUnblockPeer}
						/>
					) : null}

					{activeTab === "add" ? (
						<AddPeerTabPanel
							panelId={panelAddId}
							searchInputId={searchInputId}
							inviteInputId={inviteInputId}
							searchQuery={searchQuery}
							searchResults={searchResults}
							isSearching={isSearching}
							searchError={searchError}
							latestInvite={latestInvite}
							copiedInviteId={copiedInviteId}
							isBusy={isBusy}
							busyActionKey={busyActionKey}
							onSearchQueryChange={handleSearchInput}
							onSearchSubmit={(cleaned) => onSearchSubmit?.(cleaned)}
							onAcceptRequest={onAcceptRequest}
							onSendRequest={onSendRequest}
							onCreateInvite={onCreateInvite}
							onCopyInvite={onCopyInvite}
						/>
					) : null}
				</div>
			</CallingCardSheetShell>
		</div>
	);
}
