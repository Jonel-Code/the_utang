import {
	Check,
	ChevronDown,
	ChevronUp,
	Clock,
	Link2,
	Loader2,
	ShieldCheck,
	Trash2,
	UserPlus,
	X,
} from "lucide-react";
import { useState } from "react";
import { cn } from "#/lib/utils";
import {
	formatEntryDate,
	type LedgerBlockedPeer,
	type LedgerPeerInvite,
	type LedgerPeerRequest,
} from "../ledger.types";
import { PeerAvatar } from "../utils/PeerAvatar";

export interface RequestsTabPanelProps {
	panelId: string;
	incomingRequests: LedgerPeerRequest[];
	outgoingRequests: LedgerPeerRequest[];
	pendingActiveInvites: LedgerPeerInvite[];
	blockedPeers: LedgerBlockedPeer[];
	locale: string;
	isBusy: boolean;
	busyActionKey: string | null;
	onOpenAddTab: () => void;
	onAcceptRequest?: (connectionId: string) => void;
	onDeclineRequest?: (connectionId: string) => void;
	onCancelRequest?: (connectionId: string) => void;
	onRevokeInvite?: (inviteId: string) => void;
	onUnblockPeer?: (peerId: string) => void;
}

export function RequestsTabPanel({
	panelId,
	incomingRequests,
	outgoingRequests,
	pendingActiveInvites,
	blockedPeers,
	locale,
	isBusy,
	busyActionKey,
	onOpenAddTab,
	onAcceptRequest,
	onDeclineRequest,
	onCancelRequest,
	onRevokeInvite,
	onUnblockPeer,
}: RequestsTabPanelProps) {
	const [showBlocked, setShowBlocked] = useState(false);

	const isEmpty =
		incomingRequests.length === 0 &&
		outgoingRequests.length === 0 &&
		pendingActiveInvites.length === 0;

	return (
		<div id={panelId} role="tabpanel" className="space-y-4">
			{isEmpty ? (
				<div className="calling-card p-1.5">
					<div className="calling-card-frame px-4 py-6 text-center">
						<p className="hand-note text-base text-[var(--paper-muted)]">
							All quiet — no incoming calling cards or open invite slips.
						</p>
						<button
							type="button"
							onClick={onOpenAddTab}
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
									<li key={req.connectionId} className="calling-card p-1.5">
										<div className="calling-card-frame flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5">
											<div className="flex min-w-0 items-center gap-2.5">
												<PeerAvatar
													name={req.name}
													className="h-8 w-8 rounded-none border border-[var(--paper-border-strong)] text-[11px] font-bold"
												/>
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
													onClick={() => onAcceptRequest?.(req.connectionId)}
													className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--stamp-green)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-55 dark:text-[#0f1a14]"
												>
													{busyActionKey === `accept:${req.connectionId}` ? (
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
													onClick={() => onDeclineRequest?.(req.connectionId)}
													className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--paper-alt)] px-2.5 py-1.5 text-xs font-bold text-[var(--paper-ink)] disabled:opacity-55"
												>
													{busyActionKey === `decline:${req.connectionId}` ? (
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
									<li key={req.connectionId} className="calling-card p-1.5">
										<div className="calling-card-frame flex items-center justify-between gap-2.5 px-3 py-2.5">
											<div className="flex min-w-0 items-center gap-2.5">
												<PeerAvatar
													name={req.name}
													className="h-8 w-8 rounded-none border border-[var(--paper-border-strong)] text-[11px] font-bold"
												/>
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
													onClick={() => onCancelRequest?.(req.connectionId)}
													className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--paper)] px-2.5 py-1.5 text-xs font-bold text-[var(--paper-ink)] disabled:opacity-55"
												>
													{busyActionKey === `cancel:${req.connectionId}` ? (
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
								(incomingRequests.length > 0 || outgoingRequests.length > 0) &&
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
												<Link2 className="h-3.5 w-3.5" aria-hidden="true" />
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
											<ShieldCheck className="h-3 w-3" aria-hidden="true" />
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
	);
}
