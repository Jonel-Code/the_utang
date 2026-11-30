import {
	Check,
	Clock,
	Copy,
	Link2,
	Loader2,
	Search,
	UserPlus,
	X,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import type {
	LedgerGeneratedInvite,
	LedgerPeerSearchResult,
} from "../ledger.types";
import { normalizeHandleInput } from "../utils/formatters";
import { PeerAvatar } from "../utils/PeerAvatar";

export interface AddPeerTabPanelProps {
	panelId: string;
	searchInputId: string;
	inviteInputId: string;
	searchQuery: string;
	searchResults: LedgerPeerSearchResult[];
	isSearching: boolean;
	searchError: string | null;
	latestInvite: LedgerGeneratedInvite | null;
	copiedInviteId: string | null;
	isBusy: boolean;
	busyActionKey: string | null;
	onSearchQueryChange: (value: string) => void;
	onSearchSubmit: (cleanedQuery: string) => void;
	onAcceptRequest?: (connectionId: string) => void;
	onSendRequest?: (target: string, result: LedgerPeerSearchResult) => void;
	onCreateInvite?: (label: string | null) => void;
	onCopyInvite?: (invite: LedgerGeneratedInvite) => void;
}

function SearchResultAction({
	result,
	isBusy,
	busyActionKey,
	onAcceptRequest,
	onSendRequest,
}: {
	result: LedgerPeerSearchResult;
	isBusy: boolean;
	busyActionKey: string | null;
	onAcceptRequest?: (connectionId: string) => void;
	onSendRequest?: (target: string, result: LedgerPeerSearchResult) => void;
}) {
	if (result.relationship === "accepted") {
		return (
			<span className="receipt-stamp shrink-0 px-2 py-0.5 text-[10.5px] text-[var(--stamp-green)]">
				In case
			</span>
		);
	}

	if (result.relationship === "pending_out") {
		return (
			<span className="inline-flex shrink-0 items-center gap-1 border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-alt)] px-2 py-1 text-[11px] font-semibold text-[var(--paper-muted)]">
				<Clock className="h-3 w-3" aria-hidden="true" />
				Sent
			</span>
		);
	}

	if (result.relationship === "pending_in" && result.connectionId) {
		const connectionId = result.connectionId;
		return (
			<button
				type="button"
				disabled={isBusy}
				onClick={() => onAcceptRequest?.(connectionId)}
				className="receipt-btn inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 bg-[var(--stamp-green)] px-2.5 py-1 text-xs font-bold text-white disabled:opacity-55 dark:text-[#0f1a14]"
			>
				<Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
				Accept
			</button>
		);
	}

	const sending =
		busyActionKey === `send:${result.id}` ||
		busyActionKey === `send:${result.handle}`;

	return (
		<button
			type="button"
			disabled={isBusy}
			onClick={() => onSendRequest?.(result.handle, result)}
			className="receipt-btn inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 bg-[var(--paper-ink)] px-2.5 py-1 text-xs font-bold text-[var(--paper)] disabled:opacity-55"
		>
			{sending ? (
				<Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
			) : (
				<UserPlus className="h-3 w-3" aria-hidden="true" />
			)}
			Exchange
		</button>
	);
}

export function AddPeerTabPanel({
	panelId,
	searchInputId,
	inviteInputId,
	searchQuery,
	searchResults,
	isSearching,
	searchError,
	latestInvite,
	copiedInviteId,
	isBusy,
	busyActionKey,
	onSearchQueryChange,
	onSearchSubmit,
	onAcceptRequest,
	onSendRequest,
	onCreateInvite,
	onCopyInvite,
}: AddPeerTabPanelProps) {
	const [inviteLabel, setInviteLabel] = useState("");
	const cleanedSearch = normalizeHandleInput(searchQuery);

	const handleSearchFormSubmit = (e: FormEvent) => {
		e.preventDefault();
		if (cleanedSearch.length < 2) return;
		onSearchSubmit(cleanedSearch);
	};

	const handleCreateInviteSubmit = (e: FormEvent) => {
		e.preventDefault();
		onCreateInvite?.(inviteLabel.trim() || null);
		setInviteLabel("");
	};

	return (
		<div id={panelId} role="tabpanel" className="space-y-4">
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
							onChange={(e) => onSearchQueryChange(e.target.value)}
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
								onClick={() => onSearchQueryChange("")}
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
					<ul aria-label="Peer search results" className="mt-2.5 space-y-2">
						{searchResults.map((result) => (
							<li key={result.id} className="calling-card p-1.5">
								<div className="calling-card-frame flex items-center justify-between gap-2.5 px-3 py-2">
									<div className="flex min-w-0 items-center gap-2.5">
										<PeerAvatar
											name={result.name}
											className="h-8 w-8 rounded-none border border-[var(--paper-border-strong)] text-[11px] font-bold"
										/>
										<div className="min-w-0">
											<p className="display-title truncate text-base leading-tight font-bold text-[var(--paper-ink)]">
												{result.name}
											</p>
											<p className="truncate text-xs text-[var(--paper-muted)]">
												@{result.handle}
											</p>
										</div>
									</div>

									<SearchResultAction
										result={result}
										isBusy={isBusy}
										busyActionKey={busyActionKey}
										onAcceptRequest={onAcceptRequest}
										onSendRequest={onSendRequest}
									/>
								</div>
							</li>
						))}
					</ul>
				) : cleanedSearch.length >= 2 && !isSearching && !searchError ? (
					<p className="hand-note mt-2 text-sm text-[var(--paper-muted)]">
						No handle matches "@{cleanedSearch}" — hand over a calling card
						invite below instead.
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
	);
}
