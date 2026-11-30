import { Link } from "@tanstack/react-router";
import { Link2, Search, Users } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
	PaperModal,
	shallowEqual,
	useAppRoutes,
	useStoreSelector,
} from "#/components/shared";
import { normalizeHandleInput } from "#/components/shared/utils/formatters";
import { ConnectPeerInviteTab } from "./ConnectPeerInviteTab";
import { ConnectPeerSearchTab } from "./ConnectPeerSearchTab";
import { useOptionalPeerManager } from "./PeerManagerProvider";
import {
	defaultPeerManagerGateway,
	type PeerManagerGateway,
} from "./peerManager.gateway";
import {
	createPeerManagerStore,
	EMPTY_PEER_OVERVIEW,
} from "./peerManager.store";
import { useDebouncedPeerSearch } from "./useDebouncedPeerSearch";

export type ConnectPeerTab = "search" | "invite";

export interface ConnectPeerDialogProps {
	open: boolean;
	onClose: () => void;
	onPeersChanged?: () => void | Promise<void>;
	gateway?: PeerManagerGateway;
	showDirectoryLink?: boolean;
	initialTab?: ConnectPeerTab;
}

/**
 * Dialog for finding peers by `@handle` or creating single-use invite links.
 * Reuses the enclosing `<PeerManagerProvider>` store when present (and no custom
 * `gateway` override is passed) so mutations never trigger duplicate directory refreshes.
 */
export function ConnectPeerDialog({
	open,
	onClose,
	onPeersChanged,
	gateway,
	showDirectoryLink = false,
	initialTab = "search",
}: ConnectPeerDialogProps) {
	const parentManager = useOptionalPeerManager();
	const { peersTo, inviteBasePath } = useAppRoutes();
	const usesParentStore = parentManager !== null && gateway === undefined;

	const [tab, setTab] = useState<ConnectPeerTab>(initialTab);
	const [inviteLabel, setInviteLabel] = useState("");
	const [hasSearched, setHasSearched] = useState(false);

	const [fallbackManager] = useState(() =>
		usesParentStore
			? null
			: createPeerManagerStore({
					initialOverview: EMPTY_PEER_OVERVIEW,
					gateway: gateway ?? defaultPeerManagerGateway,
					inviteBasePath,
					onPeersChanged,
				}),
	);

	const manager = (
		usesParentStore ? parentManager : fallbackManager
	) as NonNullable<typeof parentManager>;

	useEffect(() => {
		if (!usesParentStore && fallbackManager) {
			fallbackManager.setPeersChangedHandler(onPeersChanged);
		}
	}, [usesParentStore, fallbackManager, onPeersChanged]);

	useEffect(() => {
		if (!fallbackManager) return;
		return () => {
			fallbackManager.dispose();
		};
	}, [fallbackManager]);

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

	const handleTooShort = useCallback(() => setHasSearched(false), []);
	const handleSearchDone = useCallback(() => setHasSearched(true), []);

	useDebouncedPeerSearch(manager, searchQuery, open && tab === "search", {
		onTooShort: handleTooShort,
		onComplete: handleSearchDone,
	});

	const isBusy = activeActionKey !== null;
	const cleanedQuery = normalizeHandleInput(searchQuery);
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
		<PaperModal
			open={open}
			onClose={onClose}
			ariaLabel="Connect a peer"
			eyebrow="Peers"
			title="Connect a peer"
			paperStyle="sticky"
			tornBottom={false}
			isBusy={isBusy || isSearching}
			busyLabel="Connecting peer"
			bodyClassName="px-6 py-6"
		>
			<div
				role="tablist"
				aria-label="Connect peer options"
				className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/70 p-1"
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

			{tab === "search" ? (
				<ConnectPeerSearchTab
					searchQuery={searchQuery}
					searchResults={searchResults}
					isSearching={isSearching}
					searchError={searchError}
					hasSearched={hasSearched}
					isBusy={isBusy}
					activeActionKey={activeActionKey}
					onQueryChange={manager.setSearchQuery}
					onSubmit={handleSearchSubmit}
					onSendRequest={(handle, id) => void manager.sendRequest(handle, id)}
					onAcceptRequest={(id) => void manager.acceptRequest(id)}
				/>
			) : (
				<ConnectPeerInviteTab
					inviteLabel={inviteLabel}
					isBusy={isBusy}
					isCreating={activeActionKey === "invite:create"}
					latestInvite={latestInvite}
					isInviteCopied={isInviteCopied}
					onLabelChange={setInviteLabel}
					onSubmit={handleCreateInvite}
					onCopy={() => void manager.copyLatestInvite()}
				/>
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
						to={peersTo}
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
		</PaperModal>
	);
}
