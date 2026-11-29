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
	return typeof window !== "undefined" ? window.location.origin : "";
}

async function defaultCopyText(text: string): Promise<void> {
	if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(text);
	}
}

export function buildInviteUrl(origin: string, token: string): string {
	const cleanOrigin = origin.replace(/\/+$/, "");
	return `${cleanOrigin}/invite/${encodeURIComponent(token)}`;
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
	private readonly copyText: (text: string) => Promise<void>;
	private onPeersChanged?: () => void | Promise<void>;
	private lastSyncedOverview: PeerOverviewData;
	private searchSeq = 0;
	private toastTimer: ReturnType<typeof setTimeout> | null = null;
	private copyTimer: ReturnType<typeof setTimeout> | null = null;

	constructor(options: PeerManagerStoreOptions) {
		this.gateway = options.gateway;
		this.getOrigin = options.getOrigin ?? defaultGetOrigin;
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

	readonly sendRequest = async (
		target: string,
		targetKey?: string,
	): Promise<boolean> => {
		const actionKey = `send:${targetKey ?? target}`;
		this.store.setState({
			activeActionKey: actionKey,
			activeNetworkLabel: "Sending peer request…",
		});

		try {
			const result = await this.gateway.sendRequest(target);
			const nextRelationship = result.autoAccepted ? "accepted" : "pending_out";
			this.updateSearchResultById(result.peer.id, {
				relationship: nextRelationship,
				connectionId: result.connection.id,
			});
			await this.refreshSilent();
			this.showToast(
				"ok",
				result.autoAccepted
					? `Connected with ${result.peer.name} (@${result.peer.handle})!`
					: `Peer request sent to ${result.peer.name} (@${result.peer.handle}).`,
			);
			await this.notifyPeersChanged();
			return true;
		} catch (err) {
			this.showToast(
				"error",
				getErrorMessage(err, "Could not send peer request."),
			);
			return false;
		} finally {
			this.clearActionBusy();
		}
	};

	readonly acceptRequest = async (connectionId: string): Promise<boolean> => {
		this.store.setState({
			activeActionKey: `accept:${connectionId}`,
			activeNetworkLabel: "Accepting peer request…",
		});

		try {
			await this.gateway.acceptRequest(connectionId);
			this.updateSearchResultByConnectionId(connectionId, {
				relationship: "accepted",
			});
			await this.refreshSilent();
			this.showToast("ok", "Peer request accepted — you're now connected.");
			await this.notifyPeersChanged();
			return true;
		} catch (err) {
			this.showToast(
				"error",
				getErrorMessage(err, "Could not accept peer request."),
			);
			return false;
		} finally {
			this.clearActionBusy();
		}
	};

	readonly declineRequest = async (connectionId: string): Promise<boolean> => {
		this.store.setState({
			activeActionKey: `decline:${connectionId}`,
			activeNetworkLabel: "Declining peer request…",
		});

		try {
			await this.gateway.declineRequest(connectionId);
			this.updateSearchResultByConnectionId(connectionId, {
				relationship: "none",
				connectionId: null,
			});
			await this.refreshSilent();
			this.showToast("ok", "Peer request declined.");
			await this.notifyPeersChanged();
			return true;
		} catch (err) {
			this.showToast(
				"error",
				getErrorMessage(err, "Could not decline peer request."),
			);
			return false;
		} finally {
			this.clearActionBusy();
		}
	};

	readonly cancelRequest = async (connectionId: string): Promise<boolean> => {
		this.store.setState({
			activeActionKey: `cancel:${connectionId}`,
			activeNetworkLabel: "Cancelling peer request…",
		});

		try {
			await this.gateway.cancelRequest(connectionId);
			this.updateSearchResultByConnectionId(connectionId, {
				relationship: "none",
				connectionId: null,
			});
			await this.refreshSilent();
			this.showToast("ok", "Outgoing peer request cancelled.");
			await this.notifyPeersChanged();
			return true;
		} catch (err) {
			this.showToast(
				"error",
				getErrorMessage(err, "Could not cancel peer request."),
			);
			return false;
		} finally {
			this.clearActionBusy();
		}
	};

	readonly removePeer = async (peerUserId: string): Promise<boolean> => {
		this.store.setState({
			activeActionKey: `remove:${peerUserId}`,
			activeNetworkLabel: "Removing peer…",
		});

		try {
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
			await this.refreshSilent();
			this.showToast(
				"ok",
				"Peer removed. Historical ledger entries stay in your notebook.",
			);
			await this.notifyPeersChanged();
			return true;
		} catch (err) {
			this.showToast("error", getErrorMessage(err, "Could not remove peer."));
			return false;
		} finally {
			this.clearActionBusy();
		}
	};

	readonly blockPeer = async (peerUserId: string): Promise<boolean> => {
		this.store.setState({
			activeActionKey: `block:${peerUserId}`,
			activeNetworkLabel: "Blocking peer…",
		});

		try {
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
			await this.refreshSilent();
			const suffix =
				res.cancelledTransactionCount > 0
					? ` (${res.cancelledTransactionCount} pending slip${res.cancelledTransactionCount === 1 ? "" : "s"} cancelled.)`
					: "";
			this.showToast("ok", `Peer blocked.${suffix}`);
			await this.notifyPeersChanged();
			return true;
		} catch (err) {
			this.showToast("error", getErrorMessage(err, "Could not block peer."));
			return false;
		} finally {
			this.clearActionBusy();
		}
	};

	readonly unblockPeer = async (peerUserId: string): Promise<boolean> => {
		this.store.setState({
			activeActionKey: `unblock:${peerUserId}`,
			activeNetworkLabel: "Unblocking peer…",
		});

		try {
			await this.gateway.unblockPeer(peerUserId);
			await this.refreshSilent();
			this.showToast("ok", "Peer unblocked.");
			await this.notifyPeersChanged();
			return true;
		} catch (err) {
			this.showToast("error", getErrorMessage(err, "Could not unblock peer."));
			return false;
		} finally {
			this.clearActionBusy();
		}
	};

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

	readonly saveNickname = async (
		peerUserId: string,
		explicitNickname?: string | null,
	): Promise<boolean> => {
		const raw =
			explicitNickname !== undefined
				? explicitNickname
				: this.state.nicknameDraft;
		const cleaned = raw && raw.trim().length > 0 ? raw.trim() : null;

		this.store.setState({
			activeActionKey: `nickname:${peerUserId}`,
			activeNetworkLabel: "Saving nickname…",
		});

		try {
			await this.gateway.updateNickname(peerUserId, cleaned);
			this.store.setState({
				editingNicknameUserId: null,
				nicknameDraft: "",
			});
			await this.refreshSilent();
			this.showToast(
				"ok",
				cleaned ? `Nickname updated to "${cleaned}".` : "Nickname cleared.",
			);
			return true;
		} catch (err) {
			this.showToast(
				"error",
				getErrorMessage(err, "Could not update nickname."),
			);
			return false;
		} finally {
			this.clearActionBusy();
		}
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
			const url = buildInviteUrl(this.getOrigin(), res.token);
			const generated: GeneratedPeerInvite = {
				invite: res.invite,
				token: res.token,
				url,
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

	readonly revokeInvite = async (inviteId: string): Promise<boolean> => {
		this.store.setState({
			activeActionKey: `invite:revoke:${inviteId}`,
			activeNetworkLabel: "Revoking invite link…",
		});

		try {
			await this.gateway.revokeInvite(inviteId);
			this.store.setState((prev) => ({
				latestInvite:
					prev.latestInvite?.invite.id === inviteId ? null : prev.latestInvite,
			}));
			await this.refreshSilent();
			this.showToast("ok", "Invite link revoked.");
			return true;
		} catch (err) {
			this.showToast(
				"error",
				getErrorMessage(err, "Could not revoke invite link."),
			);
			return false;
		} finally {
			this.clearActionBusy();
		}
	};

	// ---- Internals ----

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
