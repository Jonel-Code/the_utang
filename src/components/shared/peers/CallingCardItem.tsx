import {
	Ban,
	Check,
	Loader2,
	MoreHorizontal,
	Pencil,
	Plus,
	UserMinus,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { cn } from "#/lib/utils";
import type { LedgerPeer } from "../ledger.types";
import { PeerAvatar } from "../utils/PeerAvatar";
import {
	formatPeerBalanceShort,
	getPeerBreakdownNote,
} from "./peerBalanceFormat";

export interface CallingCardItemProps {
	peer: LedgerPeer;
	currency: string;
	locale: string;
	isSelected: boolean;
	hasAnySelection: boolean;
	isManaging: boolean;
	isBusy: boolean;
	busyActionKey: string | null;
	closeSheetOnNewEntry: boolean;
	onFocusPeer: (peer: LedgerPeer) => void;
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

export function CallingCardItem({
	peer,
	currency,
	locale,
	isSelected,
	hasAnySelection,
	isManaging,
	isBusy,
	busyActionKey,
	closeSheetOnNewEntry,
	onFocusPeer,
	onToggleManage,
	onNewEntryForPeer,
	onSaveNickname,
	onRemovePeer,
	onBlockPeer,
	onCloseSheet,
}: CallingCardItemProps) {
	const [editingNickname, setEditingNickname] = useState(false);
	const [nicknameDraft, setNicknameDraft] = useState("");
	const [pendingConfirmKind, setPendingConfirmKind] = useState<
		"remove" | "block" | null
	>(null);

	// Reset local inline edit/confirm sub-states whenever the management panel collapses.
	useEffect(() => {
		if (!isManaging) {
			setEditingNickname(false);
			setPendingConfirmKind(null);
		}
	}, [isManaging]);

	const balance = formatPeerBalanceShort(peer.netBalance, currency, locale);
	const breakdown = getPeerBreakdownNote(peer, currency, locale);

	const handleStartEditNickname = () => {
		setPendingConfirmKind(null);
		setNicknameDraft(peer.nickname ?? "");
		setEditingNickname(true);
	};

	const handleSubmitNickname = async (e: FormEvent) => {
		e.preventDefault();
		const cleaned = nicknameDraft.trim() || null;
		const result = await onSaveNickname?.(peer.id, cleaned);
		if (result !== false) {
			setEditingNickname(false);
		}
	};

	const handleConfirmDestructive = () => {
		if (pendingConfirmKind === "block") {
			onBlockPeer?.(peer.id);
		} else if (pendingConfirmKind === "remove") {
			onRemovePeer?.(peer.id);
		}
		setPendingConfirmKind(null);
		onToggleManage(peer.id);
	};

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
					{isSelected ? (
						<span
							aria-hidden="true"
							className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 -rotate-12 select-none border-2 border-[var(--stamp-green)]/15 px-2.5 py-0.5 text-2xl font-black tracking-[0.22em] text-[var(--stamp-green)]/[0.11] uppercase dark:border-[var(--stamp-green)]/20 dark:text-[var(--stamp-green)]/[0.14]"
						>
							Viewing
						</span>
					) : null}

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
								<PeerAvatar
									name={peer.displayName}
									className="h-9 w-9 rounded-none text-xs font-bold tracking-wider"
								/>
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
										if (closeSheetOnNewEntry) {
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
									onSubmit={(e) => void handleSubmitNickname(e)}
									className="mt-2 flex flex-wrap items-center gap-2"
								>
									<input
										type="text"
										aria-label={`Nickname for ${peer.name}`}
										maxLength={80}
										placeholder="Custom nickname (empty to clear)"
										value={nicknameDraft}
										onChange={(e) => setNicknameDraft(e.target.value)}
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
										onClick={() => setEditingNickname(false)}
										className="min-h-8 cursor-pointer px-2.5 py-1.5 text-xs font-bold text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
									>
										Cancel
									</button>
								</form>
							) : pendingConfirmKind ? (
								<div className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-dashed border-[var(--stamp-warm)]/65 bg-[var(--paper-alt)] px-3 py-2.5">
									<p className="hand-note text-sm text-[var(--paper-ink)]">
										{pendingConfirmKind === "block"
											? `Block ${peer.displayName}? Pending slips will be cancelled.`
											: `Remove ${peer.displayName}? Past notes stay saved.`}
									</p>
									<div className="flex items-center gap-1.5">
										<button
											type="button"
											disabled={isBusy}
											onClick={handleConfirmDestructive}
											className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1 bg-[var(--stamp-warm)] px-3 py-1 text-xs font-bold text-white disabled:opacity-55 dark:text-[#1b120c]"
										>
											Confirm {pendingConfirmKind}
										</button>
										<button
											type="button"
											disabled={isBusy}
											onClick={() => setPendingConfirmKind(null)}
											className="min-h-8 cursor-pointer px-2 py-1 text-xs font-bold text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
										>
											Cancel
										</button>
									</div>
								</div>
							) : (
								<div className="mt-2 flex flex-wrap items-center gap-2">
									{onSaveNickname ? (
										<button
											type="button"
											disabled={isBusy}
											onClick={handleStartEditNickname}
											className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1.5 bg-[var(--paper)] px-2.5 py-1 text-xs font-bold text-[var(--paper-ink)] disabled:opacity-55"
										>
											<Pencil className="h-3 w-3" aria-hidden="true" />
											Nickname
										</button>
									) : null}

									{onRemovePeer ? (
										<button
											type="button"
											disabled={isBusy}
											onClick={() => setPendingConfirmKind("remove")}
											className="receipt-btn inline-flex min-h-8 cursor-pointer items-center gap-1.5 bg-[var(--paper-alt)] px-2.5 py-1 text-xs font-bold text-[var(--paper-muted)] hover:text-[var(--paper-ink)] disabled:opacity-55"
										>
											<UserMinus className="h-3 w-3" aria-hidden="true" />
											Remove
										</button>
									) : null}

									{onBlockPeer ? (
										<button
											type="button"
											disabled={isBusy}
											onClick={() => setPendingConfirmKind("block")}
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
