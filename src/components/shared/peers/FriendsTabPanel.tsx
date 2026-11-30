import { Search, Users, X } from "lucide-react";
import type { LedgerPeer } from "../ledger.types";
import { CallingCardItem } from "./CallingCardItem";

export interface FriendsTabPanelProps {
	panelId: string;
	peers: LedgerPeer[];
	orderedFilteredPeers: LedgerPeer[];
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
	onNewEntryForPeer,
	onSaveNickname,
	onRemovePeer,
	onBlockPeer,
	onCloseSheet,
}: FriendsTabPanelProps) {
	return (
		<div id={panelId} role="tabpanel" className="space-y-3">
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
							Open the Add peer tab to find a friend by @handle or hand over a
							single-use calling card slip.
						</p>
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
