import {
	ChevronDown,
	ChevronRight,
	ChevronUp,
	Plus,
	UserPlus,
	Users,
	X,
} from "lucide-react";
import { cn } from "#/lib/utils";
import type {
	LedgerPeersPresentation,
	LedgerPeersTab,
} from "../LedgerPeersCard";
import type { LedgerPeer } from "../ledger.types";
import { ReceiptPaper } from "../ReceiptPaper";
import { PeerAvatar } from "../utils/PeerAvatar";
import type { BalanceSummary } from "./peerBalanceFormat";

const MAX_STACKED_AVATARS = 3;

export function YellowPagesStripSkeleton({
	className,
}: {
	className?: string;
}) {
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

export interface YellowPagesStripProps {
	peers: LedgerPeer[];
	incomingCount: number;
	selectedPeer: LedgerPeer | null;
	selectedBalance: BalanceSummary | null;
	isOpen: boolean;
	activeTab: LedgerPeersTab;
	presentation: LedgerPeersPresentation;
	onOpenToTab: (tab: LedgerPeersTab) => void;
	onClose: () => void;
	onClearSelection: () => void;
	onNewEntryForPeer?: (peer: LedgerPeer) => void;
}

export function YellowPagesStrip({
	peers,
	incomingCount,
	selectedPeer,
	selectedBalance,
	isOpen,
	activeTab,
	presentation,
	onOpenToTab,
	onClose,
	onClearSelection,
	onNewEntryForPeer,
}: YellowPagesStripProps) {
	const previewAvatars = peers.slice(0, MAX_STACKED_AVATARS);
	const overflowAvatarCount = Math.max(0, peers.length - previewAvatars.length);

	return (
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

			<div className="flex items-center justify-between gap-2">
				{selectedPeer && selectedBalance ? (
					<>
						<button
							type="button"
							aria-expanded={isOpen}
							onClick={() => onOpenToTab("friends")}
							className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--yp-ink)] sm:min-h-8"
						>
							<PeerAvatar
								name={selectedPeer.displayName}
								className="h-7 w-7 rounded-none border border-[var(--yp-rule)] text-[10.5px] font-bold"
							/>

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
								onClick={onClearSelection}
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
									? onClose()
									: onOpenToTab("friends")
							}
							className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--yp-ink)] sm:min-h-8"
						>
							{previewAvatars.length > 0 ? (
								<div className="flex shrink-0 -space-x-1.5" aria-hidden="true">
									{previewAvatars.map((peer) => (
										<PeerAvatar
											key={peer.connectionId}
											name={peer.displayName}
											className="h-7 w-7 rounded-none border border-[var(--yp-rule)] text-[10.5px] font-bold ring-2 ring-[var(--yp-ring)]"
										/>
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
							{incomingCount > 0 ? (
								<button
									type="button"
									onClick={() => onOpenToTab("requests")}
									aria-label={`${incomingCount} incoming peer request${incomingCount === 1 ? "" : "s"}`}
									className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-[var(--yp-credit)] bg-[var(--stamp-green)] px-2 py-1 text-[10.5px] font-extrabold tracking-wider text-white uppercase shadow-[0_1px_0_rgba(0,0,0,0.2)] transition hover:opacity-90 dark:text-[#0f1a14]"
								>
									<span>{incomingCount} new</span>
								</button>
							) : null}

							<button
								type="button"
								onClick={() => onOpenToTab("add")}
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
								onClick={() => (isOpen ? onClose() : onOpenToTab("friends"))}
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
	);
}
