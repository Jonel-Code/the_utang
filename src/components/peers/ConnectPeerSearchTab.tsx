import { Check, Clock, Loader2, UserCheck, UserPlus } from "lucide-react";
import type { FormEvent } from "react";
import { normalizeHandleInput } from "#/components/shared/utils/formatters";
import type { PeerSearchResult } from "#/server/services/peer.service";

interface ConnectPeerSearchTabProps {
	searchQuery: string;
	searchResults: PeerSearchResult[];
	isSearching: boolean;
	searchError: string | null;
	hasSearched: boolean;
	isBusy: boolean;
	activeActionKey: string | null;
	onQueryChange: (value: string) => void;
	onSubmit: (e: FormEvent) => void;
	onSendRequest: (handle: string, userId: string) => void;
	onAcceptRequest: (connectionId: string) => void;
}

function PeerRelationshipAction({
	peer,
	isBusy,
	activeActionKey,
	onSendRequest,
	onAcceptRequest,
}: {
	peer: PeerSearchResult;
	isBusy: boolean;
	activeActionKey: string | null;
	onSendRequest: (handle: string, userId: string) => void;
	onAcceptRequest: (connectionId: string) => void;
}) {
	if (peer.relationship === "none") {
		const sending = activeActionKey === `send:${peer.id}`;
		return (
			<button
				type="button"
				disabled={isBusy}
				onClick={() => onSendRequest(peer.handle, peer.id)}
				className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--paper-ink)] px-3 py-1.5 text-xs font-semibold text-[var(--paper)] transition hover:opacity-90 disabled:opacity-55"
			>
				{sending ? (
					<Loader2 className="h-3.5 w-3.5 animate-spin" />
				) : (
					<UserPlus className="h-3.5 w-3.5" />
				)}
				Send request
			</button>
		);
	}

	if (peer.relationship === "pending_in" && peer.connectionId) {
		const connectionId = peer.connectionId;
		const accepting = activeActionKey === `accept:${connectionId}`;
		return (
			<button
				type="button"
				disabled={isBusy}
				onClick={() => onAcceptRequest(connectionId)}
				className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--stamp-green)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-55"
			>
				{accepting ? (
					<Loader2 className="h-3.5 w-3.5 animate-spin" />
				) : (
					<UserCheck className="h-3.5 w-3.5" />
				)}
				Accept
			</button>
		);
	}

	if (peer.relationship === "pending_out") {
		return (
			<button
				type="button"
				disabled
				className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-muted)]"
			>
				<Clock className="h-3.5 w-3.5" />
				Pending
			</button>
		);
	}

	return (
		<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--stamp-green)]/40 bg-[var(--stamp-green)]/10 px-3 py-1 text-xs font-semibold text-[var(--stamp-green)]">
			<Check className="h-3.5 w-3.5" />
			Connected
		</span>
	);
}

export function ConnectPeerSearchTab({
	searchQuery,
	searchResults,
	isSearching,
	searchError,
	hasSearched,
	isBusy,
	activeActionKey,
	onQueryChange,
	onSubmit,
	onSendRequest,
	onAcceptRequest,
}: ConnectPeerSearchTabProps) {
	const cleanedQuery = normalizeHandleInput(searchQuery);

	return (
		<div role="tabpanel" className="mt-4 space-y-3.5">
			<form onSubmit={onSubmit}>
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
						onChange={(e) => onQueryChange(e.target.value)}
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
					Enter at least 2 characters of a friend&apos;s @handle to find them.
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
					{searchResults.map((peer) => (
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
							<PeerRelationshipAction
								peer={peer}
								isBusy={isBusy}
								activeActionKey={activeActionKey}
								onSendRequest={onSendRequest}
								onAcceptRequest={onAcceptRequest}
							/>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}
