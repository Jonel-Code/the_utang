import { Check, Loader2, Search, UserPlus, Users, X } from "lucide-react";
import type { LedgerPeer, LedgerPeerRequest } from "../ledger.types";
import { PeerAvatar } from "../utils/PeerAvatar";
import { CallingCardItem } from "./CallingCardItem";

export interface FriendsTabPanelProps {
	panelId: string;
	peers: LedgerPeer[];
	orderedFilteredPeers: LedgerPeer[];
	incomingRequests: LedgerPeerRequest[];
	selectedPeer: LedgerPeer | null;
	isSelectedHiddenByFilter: boolean;
	rosterFilter: string;
	managingPeerId: string | null;
	currency: string;
	locale: string;
	isBusy: boolean;
	busyActionKey: string | null;
	closeSheetOnNewEntry: boolean;
	onRosterFilterChange: (value: string) => void;
	onFocusPeer: (peer: LedgerPeer) => void;
	onClearSelection: () => void;
	onToggleManage: (peerId: string) => void;
	onOpenTab: (tab: "requests" | "add") => void;
	onAcceptRequest?: (connectionId: string) => void;
	onDeclineRequest?: (connectionId: string) => void;
	onNewEntryForPeer?: (peer: LedgerPeer) => void;
	onSaveNickname?: (
		peerId: string,
		nickname: string | null,
	) => boolean | undefined | Promise<boolean | undefined>;
	onRemovePeer?: (peerId: string) => void;
	onBlockPeer?: (peerId: string) => void;
	onCloseSheet: () => void;
}

export function FriendsTabPanel({
	panelId,
	peers,
	orderedFilteredPeers,
	incomingRequests,
	selectedPeer,
	isSelectedHiddenByFilter,
	rosterFilter,
	managingPeerId,
	currency,
	locale,
	isBusy,
	busyActionKey,
	closeSheetOnNewEntry,
	onRosterFilterChange,
	onFocusPeer,
	onClearSelection,
	onToggleManage,
	onOpenTab,
	onAcceptRequest,
	onDeclineRequest,
	onNewEntryForPeer,
	onSaveNickname,
	onRemovePeer,
	onBlockPeer,
	onCloseSheet,
}: FriendsTabPanelProps) {
	const firstIncoming = incomingRequests[0] ?? null;

	return (
		<div id={panelId} role="tabpanel" className="space-y-3">
			{firstIncoming ? (
				<div className="border border-dashed border-[var(--stamp-green)]/65 bg-[var(--paper-alt)]/75 p-1.5">
					<div className="flex flex-wrap items-center justify-between gap-2.5 border border-[var(--stamp-green)]/30 px-3 py-2.5">
						<div className="flex min-w-0 items-center gap-2.5">
							<PeerAvatar
								name={firstIncoming.name}
								className="h-8 w-8 rounded-none border border-[var(--paper-border-strong)] text-[11px] font-bold"
							/>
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
								onClick={() => onAcceptRequest?.(firstIncoming.connectionId)}
								className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--stamp-green)] px-3 py-1 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-55 dark:text-[#0f1a14]"
							>
								{busyActionKey === `accept:${firstIncoming.connectionId}` ? (
									<Loader2
										className="h-3 w-3 animate-spin"
										aria-hidden="true"
									/>
								) : (
									<Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
								)}
								Keep card
							</button>
							<button
								type="button"
								disabled={isBusy}
								aria-label={`Decline ${firstIncoming.name}`}
								onClick={() => onDeclineRequest?.(firstIncoming.connectionId)}
								className="receipt-btn inline-flex h-8 w-8 cursor-pointer items-center justify-center bg-[var(--paper)] text-[var(--paper-muted)] hover:text-[var(--paper-ink)] disabled:cursor-not-allowed disabled:opacity-55"
							>
								<X className="h-3.5 w-3.5" aria-hidden="true" />
							</button>
							{incomingRequests.length > 1 ? (
								<button
									type="button"
									onClick={() => onOpenTab("requests")}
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
							Find a friend by @handle or hand over a single-use calling card
							slip.
						</p>
						<button
							type="button"
							onClick={() => onOpenTab("add")}
							className="receipt-btn mt-4 inline-flex min-h-9 cursor-pointer items-center gap-1.5 bg-[var(--paper-ink)] px-3.5 py-1.5 text-xs font-bold text-[var(--paper)]"
						>
							<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
							Add your first friend
						</button>
					</div>
				</div>
			) : (
				<>
					{peers.length >= 4 ? (
						<div className="relative">
							<Search
								className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--paper-muted)]"
								aria-hidden="true"
							/>
							<input
								type="text"
								value={rosterFilter}
								onChange={(e) => onRosterFilterChange(e.target.value)}
								aria-label="Filter calling cards"
								placeholder="Find a card by name or @handle…"
								className="w-full border border-[var(--paper-border-strong)] bg-[var(--paper)] py-2 pr-9 pl-8 text-xs text-[var(--paper-ink)] outline-none placeholder:text-[var(--paper-muted)]/75 focus:border-[var(--paper-ink)]"
							/>
							{rosterFilter ? (
								<button
									type="button"
									aria-label="Clear card filter"
									onClick={() => onRosterFilterChange("")}
									className="absolute top-1/2 right-1.5 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
								>
									<X className="h-3.5 w-3.5" aria-hidden="true" />
								</button>
							) : null}
						</div>
					) : null}

					{isSelectedHiddenByFilter && selectedPeer ? (
						<div className="flex items-center justify-between border border-dashed border-[var(--stamp-green)]/55 bg-[var(--stamp-green)]/10 px-3 py-1.5 text-xs">
							<span className="hand-note text-sm text-[var(--paper-ink)]">
								Viewing {selectedPeer.displayName} in notebook
							</span>
							<button
								type="button"
								onClick={onClearSelection}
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
									closeSheetOnNewEntry={closeSheetOnNewEntry}
									onFocusPeer={onFocusPeer}
									onToggleManage={onToggleManage}
									onNewEntryForPeer={onNewEntryForPeer}
									onSaveNickname={onSaveNickname}
									onRemovePeer={onRemovePeer}
									onBlockPeer={onBlockPeer}
									onCloseSheet={onCloseSheet}
								/>
							))}
						</ul>
					)}
				</>
			)}
		</div>
	);
}
