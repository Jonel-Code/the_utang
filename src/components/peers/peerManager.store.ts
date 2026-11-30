import type {
	CreatePeerInviteInput,
	PeerInviteItem,
	PeerOverviewData,
	PeerSearchResult,
} from "../../server/services/peer.service.ts";
import {
	type ControllerStore,
	createControllerStore,
} from "../shared/controllers/createStore.ts";
import type { PeerManagerGateway } from "./peerManager.gateway.ts";

const TOAST_DURATION_MS = 4500;
const COPY_FEEDBACK_DURATION_MS = 2500;

export interface PeerToast {
	kind: "ok" | "error";
	message: string;
}

export interface GeneratedPeerInvite {
	invite: PeerInviteItem;
	token: string;
	url: string;
}

export interface PeerManagerState {
	overview: PeerOverviewData;
	searchQuery: string;
	searchResults: PeerSearchResult[];
	isSearching: boolean;
	searchError: string | null;
	activeActionKey: string | null;
	activeNetworkLabel: string | null;
	latestInvite: GeneratedPeerInvite | null;
	copiedInviteToken: string | null;
	editingNicknameUserId: string | null;
	nicknameDraft: string;
	toast: PeerToast | null;
}

export interface PeerManagerStoreOptions {
	initialOverview: PeerOverviewData;
	gateway: PeerManagerGateway;
	getOrigin?: () => string;
	inviteBasePath?: string;
	copyText?: (text: string) => Promise<void>;
	onPeersChanged?: () => void | Promise<void>;
}

export const EMPTY_PEER_OVERVIEW: PeerOverviewData = {
	accepted: [],
	incomingRequests: [],
	outgoingRequests: [],
	blocked: [],
	invites: [],
};

function defaultGetOrigin(): string {
	// BASE_URL is "/" unless the build is served below the site root.
	return typeof window !== "undefined"
		? `${window.location.origin}${import.meta.env.BASE_URL}`
		: "";
}

async function defaultCopyText(text: string): Promise<void> {
	if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(text);
	}
}

export function buildInviteUrl(
	origin: string,
	token: string,
	basePath = "/invite",
): string {
	const cleanOrigin = origin.replace(/\/+$/, "");
	const cleanBase = basePath.replace(/\/+$/, "");
	return `${cleanOrigin}${cleanBase}/${encodeURIComponent(token)}`;
}

function normalizeSearchQuery(raw: string): string {
	return raw.trim().replace(/^@+/, "");
}

function getErrorMessage(err: unknown, fallback: string): string {
	return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * Pure, framework-agnostic ViewModel / Store for Peer Management (`/app/peers`
 * and peer actions). Matches `LedgerScreenStore`'s `createControllerStore` +
 * Gateway DI pattern so all state transitions are deterministically unit-testable.
 */
export class PeerManagerStore {
	readonly store: ControllerStore<PeerManagerState>;

	private readonly gateway: PeerManagerGateway;
	private readonly getOrigin: () => string;
	private readonly inviteBasePath: string;
	private readonly copyText: (text: string) => Promise<void>;
	private onPeersChanged?: () => void | Promise<void>;
	/** Tracks last loader/refreshed reference so React re-renders don't reset local state. */
	private lastSyncedOverview: PeerOverviewData;
	private searchSeq = 0;
	private toastTimer: ReturnType<typeof setTimeout> | null = null;
	private copyTimer: ReturnType<typeof setTimeout> | null = null;

	constructor(options: PeerManagerStoreOptions) {
		this.gateway = options.gateway;
		this.getOrigin = options.getOrigin ?? defaultGetOrigin;
		this.inviteBasePath = options.inviteBasePath ?? "/invite";
		this.copyText = options.copyText ?? defaultCopyText;
		this.onPeersChanged = options.onPeersChanged;
		this.lastSyncedOverview = options.initialOverview;

		this.store = createControllerStore<PeerManagerState>({
			overview: options.initialOverview,
			searchQuery: "",
			searchResults: [],
			isSearching: false,
			searchError: null,
			activeActionKey: null,
			activeNetworkLabel: null,
			latestInvite: null,
			copiedInviteToken: null,
			editingNicknameUserId: null,
			nicknameDraft: "",
			toast: null,
		});
	}

	get state(): PeerManagerState {
		return this.store.getState();
	}

	setPeersChangedHandler(
		handler: (() => void | Promise<void>) | undefined,
	): void {
		this.onPeersChanged = handler;
	}

	syncFromLoader(nextOverview: PeerOverviewData): void {
		if (Object.is(this.lastSyncedOverview, nextOverview)) return;
		this.lastSyncedOverview = nextOverview;
		this.store.setState({
			overview: nextOverview,
			activeNetworkLabel: null,
		});
	}

	// ---- Toast notifications ----

	showToast(kind: PeerToast["kind"], message: string): void {
		this.clearToastTimer();
		this.store.setState({ toast: { kind, message } });
		this.toastTimer = setTimeout(() => {
			this.toastTimer = null;
			this.store.setState({ toast: null });
		}, TOAST_DURATION_MS);
	}

	dismissToast(): void {
		this.clearToastTimer();
		this.store.setState({ toast: null });
	}

	// ---- Overview refresh ----

	readonly refresh = async (): Promise<PeerOverviewData | null> => {
		try {
			const fresh = await this.gateway.listPeers();
			this.lastSyncedOverview = fresh;
			this.store.setState({ overview: fresh });
			return fresh;
		} catch (err) {
			this.showToast(
				"error",
				getErrorMessage(err, "Could not refresh your peer directory."),
			);
			return null;
		}
	};

	// ---- Handle search ----

	readonly setSearchQuery = (query: string): void => {
		const cleaned = normalizeSearchQuery(query);
		if (cleaned.length < 2) {
			this.searchSeq += 1;
			this.store.setState({
				searchQuery: query,
				searchResults: [],
				isSearching: false,
				searchError: null,
			});
			return;
		}
		this.store.setState({
			searchQuery: query,
			searchError: null,
		});
	};

	readonly search = async (rawQuery?: string): Promise<PeerSearchResult[]> => {
		const query = rawQuery !== undefined ? rawQuery : this.state.searchQuery;
		const cleaned = normalizeSearchQuery(query);
		const seq = ++this.searchSeq;

		if (cleaned.length < 2) {
			this.store.setState({
				searchQuery: query,
				searchResults: [],
				isSearching: false,
				searchError: null,
			});
			return [];
		}

		this.store.setState({
			searchQuery: query,
			isSearching: true,
			searchError: null,
		});

		try {
			const results = await this.gateway.searchPeers(cleaned);
			if (seq !== this.searchSeq) {
				return this.state.searchResults;
			}
			this.store.setState({
				searchResults: results,
				isSearching: false,
				searchError: null,
			});
			return results;
		} catch (err) {
			if (seq !== this.searchSeq) {
				return this.state.searchResults;
			}
			const message = getErrorMessage(err, "Could not search peers.");
			this.store.setState({
				isSearching: false,
				searchError: message,
			});
			this.showToast("error", message);
			return [];
		}
	};

	readonly clearSearch = (): void => {
		this.searchSeq += 1;
		this.store.setState({
			searchQuery: "",
			searchResults: [],
			isSearching: false,
			searchError: null,
		});
	};

	// ---- Peer requests & connections ----

	readonly sendRequest = (
		target: string,
		targetKey?: string,
	): Promise<boolean> =>
		this.runBooleanMutation({
			actionKey: `send:${targetKey ?? target}`,
			loadingLabel: "Sending peer request…",
			errorFallback: "Could not send peer request.",
			notifyPeersChanged: true,
			execute: async () => {
				const result = await this.gateway.sendRequest(target);
				this.updateSearchResultById(result.peer.id, {
					relationship: result.autoAccepted ? "accepted" : "pending_out",
					connectionId: result.connection.id,
				});
				return result.autoAccepted
					? `Connected with ${result.peer.name} (@${result.peer.handle})!`
					: `Peer request sent to ${result.peer.name} (@${result.peer.handle}).`;
			},
		});

	readonly acceptRequest = (connectionId: string): Promise<boolean> =>
		this.runBooleanMutation({
			actionKey: `accept:${connectionId}`,
			loadingLabel: "Accepting peer request…",
			errorFallback: "Could not accept peer request.",
			notifyPeersChanged: true,
			execute: async () => {
				await this.gateway.acceptRequest(connectionId);
				this.updateSearchResultByConnectionId(connectionId, {
					relationship: "accepted",
				});
				return "Peer request accepted — you're now connected.";
			},
		});

	readonly declineRequest = (connectionId: string): Promise<boolean> =>
		this.runBooleanMutation({
			actionKey: `decline:${connectionId}`,
			loadingLabel: "Declining peer request…",
			errorFallback: "Could not decline peer request.",
			notifyPeersChanged: true,
			execute: async () => {
				await this.gateway.declineRequest(connectionId);
				this.updateSearchResultByConnectionId(connectionId, {
					relationship: "none",
					connectionId: null,
				});
				return "Peer request declined.";
			},
		});

	readonly cancelRequest = (connectionId: string): Promise<boolean> =>
		this.runBooleanMutation({
			actionKey: `cancel:${connectionId}`,
			loadingLabel: "Cancelling peer request…",
			errorFallback: "Could not cancel peer request.",
			notifyPeersChanged: true,
			execute: async () => {
				await this.gateway.cancelRequest(connectionId);
				this.updateSearchResultByConnectionId(connectionId, {
					relationship: "none",
					connectionId: null,
				});
				return "Outgoing peer request cancelled.";
			},
		});

	readonly removePeer = (peerUserId: string): Promise<boolean> =>
		this.runBooleanMutation({
			actionKey: `remove:${peerUserId}`,
			loadingLabel: "Removing peer…",
			errorFallback: "Could not remove peer.",
			notifyPeersChanged: true,
			execute: async () => {
				await this.gateway.removePeer(peerUserId);
				this.updateSearchResultById(peerUserId, {
					relationship: "none",
					connectionId: null,
				});
				if (this.state.editingNicknameUserId === peerUserId) {
					this.store.setState({
						editingNicknameUserId: null,
						nicknameDraft: "",
					});
				}
				return "Peer removed. Historical ledger entries stay in your notebook.";
			},
		});

	readonly blockPeer = (peerUserId: string): Promise<boolean> =>
		this.runBooleanMutation({
			actionKey: `block:${peerUserId}`,
			loadingLabel: "Blocking peer…",
			errorFallback: "Could not block peer.",
			notifyPeersChanged: true,
			execute: async () => {
				const res = await this.gateway.blockPeer(peerUserId);
				this.store.setState((prev) => ({
					searchResults: prev.searchResults.filter((r) => r.id !== peerUserId),
					editingNicknameUserId:
						prev.editingNicknameUserId === peerUserId
							? null
							: prev.editingNicknameUserId,
					nicknameDraft:
						prev.editingNicknameUserId === peerUserId ? "" : prev.nicknameDraft,
				}));
				const suffix =
					res.cancelledTransactionCount > 0
						? ` (${res.cancelledTransactionCount} pending slip${res.cancelledTransactionCount === 1 ? "" : "s"} cancelled.)`
						: "";
				return `Peer blocked.${suffix}`;
			},
		});

	readonly unblockPeer = (peerUserId: string): Promise<boolean> =>
		this.runBooleanMutation({
			actionKey: `unblock:${peerUserId}`,
			loadingLabel: "Unblocking peer…",
			errorFallback: "Could not unblock peer.",
			notifyPeersChanged: true,
			execute: async () => {
				await this.gateway.unblockPeer(peerUserId);
				return "Peer unblocked.";
			},
		});

	// ---- Nickname editing ----

	readonly startEditingNickname = (
		peerUserId: string,
		currentNickname: string | null,
	): void => {
		this.store.setState({
			editingNicknameUserId: peerUserId,
			nicknameDraft: currentNickname ?? "",
		});
	};

	readonly setNicknameDraft = (nicknameDraft: string): void => {
		this.store.setState({ nicknameDraft });
	};

	readonly cancelEditingNickname = (): void => {
		this.store.setState({
			editingNicknameUserId: null,
			nicknameDraft: "",
		});
	};

	readonly saveNickname = (
		peerUserId: string,
		explicitNickname?: string | null,
	): Promise<boolean> => {
		const raw =
			explicitNickname !== undefined
				? explicitNickname
				: this.state.nicknameDraft;
		const cleaned = raw && raw.trim().length > 0 ? raw.trim() : null;

		return this.runBooleanMutation({
			actionKey: `nickname:${peerUserId}`,
			loadingLabel: "Saving nickname…",
			errorFallback: "Could not update nickname.",
			notifyPeersChanged: false,
			execute: async () => {
				await this.gateway.updateNickname(peerUserId, cleaned);
				this.store.setState({
					editingNicknameUserId: null,
					nicknameDraft: "",
				});
				return cleaned
					? `Nickname updated to "${cleaned}".`
					: "Nickname cleared.";
			},
		});
	};

	// ---- Invite links ----

	readonly createInvite = async (
		input?: CreatePeerInviteInput,
	): Promise<GeneratedPeerInvite | null> => {
		this.store.setState({
			activeActionKey: "invite:create",
			activeNetworkLabel: "Creating invite link…",
		});

		try {
			const res = await this.gateway.createInvite(input);
			const generated: GeneratedPeerInvite = {
				invite: res.invite,
				token: res.token,
				url: buildInviteUrl(this.getOrigin(), res.token, this.inviteBasePath),
			};
			this.store.setState({
				latestInvite: generated,
				copiedInviteToken: null,
			});
			await this.refreshSilent();
			this.showToast("ok", "Invite link created.");
			return generated;
		} catch (err) {
			this.showToast(
				"error",
				getErrorMessage(err, "Could not create invite link."),
			);
			return null;
		} finally {
			this.clearActionBusy();
		}
	};

	readonly copyLatestInvite = async (): Promise<boolean> => {
		const latest = this.state.latestInvite;
		if (!latest) return false;
		try {
			await this.copyText(latest.url);
			this.clearCopyTimer();
			this.store.setState({ copiedInviteToken: latest.token });
			this.copyTimer = setTimeout(() => {
				this.copyTimer = null;
				this.store.setState({ copiedInviteToken: null });
			}, COPY_FEEDBACK_DURATION_MS);
			this.showToast("ok", "Invite link copied to clipboard.");
			return true;
		} catch {
			this.showToast("error", "Could not copy invite link.");
			return false;
		}
	};

	readonly revokeInvite = (inviteId: string): Promise<boolean> =>
		this.runBooleanMutation({
			actionKey: `invite:revoke:${inviteId}`,
			loadingLabel: "Revoking invite link…",
			errorFallback: "Could not revoke invite link.",
			notifyPeersChanged: false,
			execute: async () => {
				await this.gateway.revokeInvite(inviteId);
				this.store.setState((prev) => ({
					latestInvite:
						prev.latestInvite?.invite.id === inviteId
							? null
							: prev.latestInvite,
				}));
				return "Invite link revoked.";
			},
		});

	// ---- Internals ----

	/**
	 * Shared lifecycle wrapper for peer mutations: sets busy/network indicators,
	 * runs the RPC, silently refreshes the directory, shows a toast, optionally
	 * notifies outer listeners (e.g. `LedgerScreenStore`), and always clears busy state.
	 */
	private async runBooleanMutation(config: {
		actionKey: string;
		loadingLabel: string;
		errorFallback: string;
		notifyPeersChanged: boolean;
		execute: () => Promise<string>;
	}): Promise<boolean> {
		this.store.setState({
			activeActionKey: config.actionKey,
			activeNetworkLabel: config.loadingLabel,
		});

		try {
			const successMessage = await config.execute();
			await this.refreshSilent();
			this.showToast("ok", successMessage);
			if (config.notifyPeersChanged) {
				await this.notifyPeersChanged();
			}
			return true;
		} catch (err) {
			this.showToast("error", getErrorMessage(err, config.errorFallback));
			return false;
		} finally {
			this.clearActionBusy();
		}
	}

	private async refreshSilent(): Promise<void> {
		try {
			const fresh = await this.gateway.listPeers();
			this.lastSyncedOverview = fresh;
			this.store.setState({ overview: fresh });
		} catch {
			// Preserve primary action success toast if background refresh fails
		}
	}

	private async notifyPeersChanged(): Promise<void> {
		if (!this.onPeersChanged) return;
		try {
			await this.onPeersChanged();
		} catch {
			// Do not mask peer mutation result if outer refresh fails
		}
	}

	private updateSearchResultById(
		userId: string,
		patch: Partial<PeerSearchResult>,
	): void {
		this.store.setState((prev) => {
			if (!prev.searchResults.some((item) => item.id === userId)) return null;
			return {
				searchResults: prev.searchResults.map((item) =>
					item.id === userId ? { ...item, ...patch } : item,
				),
			};
		});
	}

	private updateSearchResultByConnectionId(
		connectionId: string,
		patch: Partial<PeerSearchResult>,
	): void {
		this.store.setState((prev) => {
			if (
				!prev.searchResults.some((item) => item.connectionId === connectionId)
			) {
				return null;
			}
			return {
				searchResults: prev.searchResults.map((item) =>
					item.connectionId === connectionId ? { ...item, ...patch } : item,
				),
			};
		});
	}

	private clearActionBusy(): void {
		this.store.setState({
			activeActionKey: null,
			activeNetworkLabel: null,
		});
	}

	private clearToastTimer(): void {
		if (this.toastTimer !== null) {
			clearTimeout(this.toastTimer);
			this.toastTimer = null;
		}
	}

	private clearCopyTimer(): void {
		if (this.copyTimer !== null) {
			clearTimeout(this.copyTimer);
			this.copyTimer = null;
		}
	}

	dispose(): void {
		this.clearToastTimer();
		this.clearCopyTimer();
	}
}

export function createPeerManagerStore(
	options: PeerManagerStoreOptions,
): PeerManagerStore {
	return new PeerManagerStore(options);
}
