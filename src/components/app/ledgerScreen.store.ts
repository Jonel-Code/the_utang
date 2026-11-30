import type { LedgerOverviewData } from "../../server/services/ledger.service.ts";
import {
	type ControllerStore,
	createControllerStore,
} from "../shared/controllers/createStore.ts";
import {
	createLedgerDeskController,
	type LedgerDeskController,
} from "../shared/controllers/ledgerDesk.controller.ts";
import type { LedgerUpdateRequestAction } from "../shared/LedgerUpdateRequestCard.tsx";
import {
	formatLedgerCurrency,
	type LedgerEntryType,
	type LedgerHistoryEntry,
} from "../shared/ledger.types.ts";
import type { LedgerScreenGateway } from "./ledgerScreen.gateway.ts";

const THEME_STORAGE_KEY = "peer-borrow-theme";
const TOAST_DURATION_MS = 4500;

export interface AppToast {
	kind: "ok" | "error";
	message: string;
}

/**
 * Discriminated union for screen modals — makes impossible states (two dialogs open)
 * unrepresentable at the type level.
 */
export type ActiveDialog =
	| { kind: "none" }
	| { kind: "new-entry"; defaultPeerId?: string }
	| { kind: "connect-peer" }
	| { kind: "entry-detail"; entry: LedgerHistoryEntry };

export interface CreateEntryPayload {
	toUserId: string;
	type: LedgerEntryType;
	amount: number;
	note: string;
	contractId?: string | null;
}

export interface RecordPaymentPayload {
	transactionId: string;
	amount: number;
	note: string;
}

export interface LedgerScreenState {
	overview: LedgerOverviewData;
	selectedPeerId: string | null;
	activeDialog: ActiveDialog;
	isDialogSubmitting: boolean;
	isRouteLoading: boolean;
	activeNetworkLabel: string | null;
	toast: AppToast | null;
	isDark: boolean;
}

interface BufferedActionResult {
	action: LedgerUpdateRequestAction;
	actorUserId: string;
	overview: LedgerOverviewData;
	highlightEntryId?: string;
	consolidatedAmount?: number;
}

export interface LedgerScreenStoreOptions {
	initialOverview: LedgerOverviewData;
	isRouteLoading?: boolean;
	gateway: LedgerScreenGateway;
	onSignedOut?: () => void;
}

function getActionSuccessToast(
	action: LedgerUpdateRequestAction,
	consolidatedAmount?: number,
): string {
	if (action === "approve") {
		if (consolidatedAmount && consolidatedAmount > 0.001) {
			const formatted = formatLedgerCurrency(
				consolidatedAmount,
				"USD",
				"en-US",
				{ compactDecimals: true },
			);
			return `Stamped okay — ${formatted} consolidated against existing tabs.`;
		}
		return "Stamped okay and added to your notebook.";
	}
	if (action === "decline") {
		return "Request turned down.";
	}
	return "Outgoing slip cancelled.";
}

function getActionLoadingLabel(action: LedgerUpdateRequestAction): string {
	if (action === "approve") return "Confirming & consolidating ledger…";
	if (action === "decline") return "Turning down request…";
	return "Cancelling outgoing slip…";
}

/**
 * Pure, framework-agnostic ViewModel / Screen Store for the `/app/` ledger screen.
 *
 * Replaces mega-hook state/ref/effect soup with a single subscribable store:
 * - Owns `desk: LedgerDeskController` and wires all widget hooks in one place
 * - Enforces impossible-state-free `ActiveDialog` transitions
 * - Coordinates the 3-phase confirmed animation/commit pipeline cleanly
 * - Consumed via fine-grained selectors inside `LedgerScreenProvider` (zero prop drilling)
 */
export class LedgerScreenStore {
	readonly store: ControllerStore<LedgerScreenState>;
	readonly desk: LedgerDeskController;

	private readonly gateway: LedgerScreenGateway;
	private onSignedOut?: () => void;
	private onOverviewCommitted?: () => void | Promise<void>;
	/**
	 * Holds server mutation results between Phase 1 (`handleRequestActionSubmit`)
	 * and Phase 3 (`handleRequestActionComplete`) so the receipt exit animation
	 * finishes before the fresh overview commits to the notebook.
	 */
	private readonly bufferedActions = new Map<string, BufferedActionResult>();
	private toastTimer: ReturnType<typeof setTimeout> | null = null;
	/** Guards `syncFromLoader` against overwriting local mutations on unrelated re-renders. */
	private lastSyncedOverview: LedgerOverviewData;

	constructor(options: LedgerScreenStoreOptions) {
		this.gateway = options.gateway;
		this.onSignedOut = options.onSignedOut;
		this.lastSyncedOverview = options.initialOverview;

		this.store = createControllerStore<LedgerScreenState>({
			overview: options.initialOverview,
			selectedPeerId: null,
			activeDialog: { kind: "none" },
			isDialogSubmitting: false,
			isRouteLoading: options.isRouteLoading ?? false,
			activeNetworkLabel: null,
			toast: null,
			isDark: false,
		});

		this.desk = createLedgerDeskController({
			initialData: {
				totalCredits: options.initialOverview.totalCredits,
				totalBorrowed: options.initialOverview.totalBorrowed,
				pendingRequests: options.initialOverview.pendingRequests,
				history: options.initialOverview.history,
			},
			hooks: {
				summary: {
					onQuickAdd: () => this.openNewEntry(),
				},
				requests: {
					onActionSubmit: (action, requestId) =>
						this.handleRequestActionSubmit(action, requestId),
					onApprove: (requestId) =>
						this.handleRequestActionComplete("approve", requestId),
					onDecline: (requestId) =>
						this.handleRequestActionComplete("decline", requestId),
					onCancel: (requestId) =>
						this.handleRequestActionComplete("cancel", requestId),
				},
				history: {
					onRecordPayment: (entry) => this.openEntryDetail(entry),
				},
				onJumpToPendingRequest: () => {
					this.closeDialog();
				},
			},
		});
	}

	get state(): LedgerScreenState {
		return this.store.getState();
	}

	setSignedOutHandler(handler: (() => void) | undefined): void {
		this.onSignedOut = handler;
	}

	setOverviewCommittedHandler(
		handler: (() => void | Promise<void>) | undefined,
	): void {
		this.onOverviewCommitted = handler;
	}

	setRouteLoading(isRouteLoading: boolean): void {
		this.store.setState({ isRouteLoading });
	}

	/** Syncs fresh route loader payload (e.g. after route revalidation) */
	syncFromLoader(nextOverview: LedgerOverviewData): void {
		if (Object.is(this.lastSyncedOverview, nextOverview)) return;
		this.lastSyncedOverview = nextOverview;
		this.bufferedActions.clear();
		this.commitOverview(nextOverview, { notifyPeers: false });
		this.store.setState({
			selectedPeerId: null,
			activeNetworkLabel: null,
			activeDialog: { kind: "none" },
		});
		this.desk.reset();
	}

	// ---- Theme commands ----

	initTheme(): void {
		if (typeof document === "undefined") return;
		this.store.setState({
			isDark: document.documentElement.classList.contains("dark"),
		});
	}

	readonly toggleTheme = (): void => {
		const next = !this.state.isDark;
		this.store.setState({ isDark: next });
		if (typeof document !== "undefined") {
			document.documentElement.classList.toggle("dark", next);
		}
		try {
			localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
		} catch {
			// Ignore storage errors in restricted contexts
		}
	};

	// ---- Peer focus & dialog state-machine commands ----

	readonly selectPeer = (peerId: string | null): void => {
		this.store.setState({ selectedPeerId: peerId });
	};

	readonly openNewEntry = (defaultPeerId?: string): void => {
		this.store.setState({
			activeDialog: { kind: "new-entry", defaultPeerId },
		});
	};

	readonly openConnectPeer = (): void => {
		this.store.setState({ activeDialog: { kind: "connect-peer" } });
	};

	readonly openEntryDetail = (entry: LedgerHistoryEntry): void => {
		this.store.setState({ activeDialog: { kind: "entry-detail", entry } });
	};

	readonly closeDialog = (): void => {
		this.store.setState({ activeDialog: { kind: "none" } });
	};

	// ---- Toast notifications ----

	showToast(kind: AppToast["kind"], message: string): void {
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

	// ---- Auth & server commands ----

	readonly signOut = async (): Promise<void> => {
		this.store.setState({ activeNetworkLabel: "Signing out…" });
		try {
			await this.gateway.logout();
			this.bufferedActions.clear();
			this.desk.reset();
			this.store.setState({
				selectedPeerId: null,
				activeDialog: { kind: "none" },
			});
			this.onSignedOut?.();
		} catch (err) {
			this.showToast(
				"error",
				err instanceof Error ? err.message : "Could not sign out.",
			);
		} finally {
			this.store.setState({ activeNetworkLabel: null });
		}
	};

	readonly refreshOverview = async (): Promise<void> => {
		this.store.setState({ activeNetworkLabel: "Refreshing ledger…" });
		try {
			const freshOverview = await this.gateway.getOverview();
			this.commitOverview(freshOverview, { notifyPeers: false });
		} catch (err) {
			this.showToast(
				"error",
				err instanceof Error ? err.message : "Could not refresh ledger.",
			);
		} finally {
			this.store.setState({ activeNetworkLabel: null });
		}
	};

	/**
	 * Creates a new pending ledger slip. Intentionally rethrows errors so
	 * `NewEntryDialog` can render inline validation/server alerts inside the modal.
	 */
	readonly createEntry = async (payload: CreateEntryPayload): Promise<void> => {
		this.setDialogSubmitting(true, "Sending slip…");
		try {
			const res = await this.gateway.createRequest(payload);
			this.commitOverview(res.overview);
			this.desk.requests.focus(res.transaction.id);
			const friend = this.state.overview.users.find(
				(u) => u.id === payload.toUserId,
			);
			this.showToast(
				"ok",
				friend
					? `Sent slip to ${friend.name} (@${friend.handle}) for confirmation.`
					: "Slip sent for confirmation.",
			);
		} finally {
			this.setDialogSubmitting(false, null);
		}
	};

	/**
	 * Records a partial or full repayment. Intentionally rethrows errors so
	 * `EntryDetailDialog` can display inline alerts inside the modal.
	 */
	readonly recordPayment = async (
		payload: RecordPaymentPayload,
	): Promise<void> => {
		this.setDialogSubmitting(true, "Updating payment…");
		try {
			const res = await this.gateway.recordPartialPayment({
				transactionId: payload.transactionId,
				amount: payload.amount,
				note: payload.note,
			});
			this.commitOverview(res.overview);
			if (res.mode === "settled" && res.highlightEntryId) {
				this.desk.history.highlight(res.highlightEntryId, {
					resetFilter: true,
				});
			} else if (res.transaction) {
				this.desk.requests.focus(res.transaction.id);
			}
			this.showToast(
				"ok",
				res.mode === "settled"
					? "Payment recorded and balance updated."
					: "Repayment slip sent for confirmation.",
			);
		} finally {
			this.setDialogSubmitting(false, null);
		}
	};

	/**
	 * Phase 1 (Loader): Runs authoritative Postgres mutation & pairwise consolidation
	 * while the receipt shows its inline loader; buffers fresh overview until exit finishes.
	 */
	private async handleRequestActionSubmit(
		action: LedgerUpdateRequestAction,
		requestId: string,
	): Promise<boolean> {
		const actorUserId = this.state.overview.activeUser.id;
		this.store.setState({
			activeNetworkLabel: getActionLoadingLabel(action),
		});

		try {
			if (action === "approve") {
				const res = await this.gateway.approveRequest({
					transactionId: requestId,
				});
				if (this.state.overview.activeUser.id !== actorUserId) return false;
				this.bufferedActions.set(requestId, {
					action,
					actorUserId,
					overview: res.overview,
					highlightEntryId: res.highlightEntryId,
					consolidatedAmount: res.consolidatedAmount,
				});
				return true;
			}

			if (action === "decline") {
				const res = await this.gateway.declineRequest({
					transactionId: requestId,
				});
				if (this.state.overview.activeUser.id !== actorUserId) return false;
				this.bufferedActions.set(requestId, {
					action,
					actorUserId,
					overview: res.overview,
				});
				return true;
			}

			const res = await this.gateway.cancelRequest({
				transactionId: requestId,
			});
			if (this.state.overview.activeUser.id !== actorUserId) return false;
			this.bufferedActions.set(requestId, {
				action,
				actorUserId,
				overview: res.overview,
			});
			return true;
		} catch (err) {
			this.showToast(
				"error",
				err instanceof Error ? err.message : `Could not ${action} request.`,
			);
			return false;
		} finally {
			this.store.setState({ activeNetworkLabel: null });
		}
	}

	/**
	 * Phase 3 (Atomic Commit): Fires on the exact frame the receipt exit animation ends.
	 */
	private handleRequestActionComplete(
		action: LedgerUpdateRequestAction,
		requestId: string,
	): void {
		const buffered = this.bufferedActions.get(requestId);
		this.bufferedActions.delete(requestId);
		if (
			!buffered ||
			this.state.overview.activeUser.id !== buffered.actorUserId
		) {
			return;
		}

		this.commitOverview(buffered.overview);
		if (action === "approve" && buffered.highlightEntryId) {
			this.desk.history.highlight(buffered.highlightEntryId, {
				resetFilter: true,
			});
		}
		this.showToast(
			"ok",
			getActionSuccessToast(action, buffered.consolidatedAmount),
		);
	}

	private commitOverview(
		next: LedgerOverviewData,
		options?: { notifyPeers?: boolean },
	): void {
		const currentSelectedPeerId = this.state.selectedPeerId;
		const stillExists =
			currentSelectedPeerId !== null &&
			next.users.some((u) => u.id === currentSelectedPeerId);
		this.store.setState({
			overview: next,
			...(currentSelectedPeerId !== null && !stillExists
				? { selectedPeerId: null }
				: {}),
		});
		this.desk.syncData({
			totalCredits: next.totalCredits,
			totalBorrowed: next.totalBorrowed,
			pendingRequests: next.pendingRequests,
			history: next.history,
		});
		if (options?.notifyPeers !== false && this.onOverviewCommitted) {
			void Promise.resolve(this.onOverviewCommitted()).catch(() => {
				// Ignore background peer balance refresh errors after primary commit
			});
		}
	}

	private setDialogSubmitting(
		isSubmitting: boolean,
		networkLabel: string | null,
	): void {
		this.store.setState({
			isDialogSubmitting: isSubmitting,
			activeNetworkLabel: networkLabel,
		});
		this.desk.setSubmitting(isSubmitting);
	}

	private clearToastTimer(): void {
		if (this.toastTimer !== null) {
			clearTimeout(this.toastTimer);
			this.toastTimer = null;
		}
	}

	dispose(): void {
		this.clearToastTimer();
		this.bufferedActions.clear();
	}
}

export function createLedgerScreenStore(
	options: LedgerScreenStoreOptions,
): LedgerScreenStore {
	return new LedgerScreenStore(options);
}
