import { useState } from "react";
import type { LedgerHistoryFilter } from "../LedgerHistoryList";
import type { SummaryBucket } from "../LedgerSummaryCard";
import type { LedgerHistoryEntry, LedgerUpdateRequest } from "../ledger.types";
import {
	createLedgerHistoryController,
	type LedgerHistoryController,
	type LedgerHistoryHooks,
} from "./ledgerHistory.controller.ts";
import {
	createLedgerSummaryController,
	type LedgerSummaryController,
	type LedgerSummaryHooks,
} from "./ledgerSummary.controller.ts";
import {
	createLedgerUpdateRequestController,
	type LedgerUpdateRequestController,
	type LedgerUpdateRequestHooks,
} from "./ledgerUpdateRequest.controller.ts";

export interface LedgerDeskData {
	totalCredits: number;
	totalBorrowed: number;
	pendingRequests: LedgerUpdateRequest[];
	history: LedgerHistoryEntry[];
	currency?: string;
	locale?: string;
}

export interface LedgerDeskHooks {
	summary?: Partial<LedgerSummaryHooks>;
	requests?: Partial<LedgerUpdateRequestHooks>;
	history?: Partial<LedgerHistoryHooks>;
	/** Invoked whenever `jumpToPendingRequest` runs (from history, dialogs, or scripts) */
	onJumpToPendingRequest?: (requestId: string) => void;
}

export interface LedgerDeskControllerOptions {
	initialData?: Partial<LedgerDeskData>;
	hooks?: LedgerDeskHooks;
}

function toSummaryBucket(filter: LedgerHistoryFilter): SummaryBucket {
	return filter === "credit" || filter === "borrow" ? filter : "all";
}

/**
 * Composite controller coordinating `LedgerSummaryCard`, `LedgerUpdateRequestCard`,
 * and `LedgerHistoryList` as a single scriptable unit.
 *
 * Built-in coordination:
 * - Summary bucket selection mirrors history filter (and vice versa)
 * - Clicking a pending amount in history automatically jumps to & scrolls the request slip
 * - Hooks for all 3 widgets can be configured centrally outside JSX
 */
export class LedgerDeskController {
	readonly summary: LedgerSummaryController;
	readonly requests: LedgerUpdateRequestController;
	readonly history: LedgerHistoryController;

	private userSummaryHooks: LedgerSummaryHooks = {};
	private userHistoryHooks: LedgerHistoryHooks = {};
	private onJumpHook?: (requestId: string) => void;

	constructor(options: LedgerDeskControllerOptions = {}) {
		const initial = options.initialData;

		this.summary = createLedgerSummaryController({
			initialState: {
				totalCredits: initial?.totalCredits ?? 0,
				totalBorrowed: initial?.totalBorrowed ?? 0,
				currency: initial?.currency ?? "USD",
				locale: initial?.locale ?? "en-US",
			},
		});

		this.requests = createLedgerUpdateRequestController({
			initialState: {
				requests: initial?.pendingRequests ?? [],
				currency: initial?.currency ?? "USD",
				locale: initial?.locale ?? "en-US",
			},
		});

		this.history = createLedgerHistoryController({
			initialState: {
				entries: initial?.history ?? [],
				currency: initial?.currency ?? "USD",
				locale: initial?.locale ?? "en-US",
			},
		});

		this.wireCrossWidgetDefaults();

		if (options.hooks) {
			this.configure(options.hooks);
		}
	}

	private wireCrossWidgetDefaults(): void {
		this.summary.configure({
			onSelectBucket: (bucket) => {
				this.history.setFilter(bucket, { silent: true });
				this.userSummaryHooks.onSelectBucket?.(bucket);
				this.userHistoryHooks.onFilterChange?.(bucket);
			},
			onQuickAdd: this.userSummaryHooks.onQuickAdd,
		});

		this.history.configure({
			onFilterChange: (filter) => {
				this.summary.setBucket(toSummaryBucket(filter), { silent: true });
				this.userHistoryHooks.onFilterChange?.(filter);
			},
			onSelectEntry: this.userHistoryHooks.onSelectEntry,
			onRecordPayment: this.userHistoryHooks.onRecordPayment,
			onSelectPendingRequest: (requestId) => {
				this.jumpToPendingRequest(requestId);
				this.userHistoryHooks.onSelectPendingRequest?.(requestId);
			},
			onViewAll: this.userHistoryHooks.onViewAll,
		});
	}

	/** Configure hooks for any/all shared widgets from outside the JSX template */
	configure(hooks: LedgerDeskHooks): this {
		if (hooks.summary) {
			this.userSummaryHooks = { ...this.userSummaryHooks, ...hooks.summary };
			this.summary.configure({
				onQuickAdd: this.userSummaryHooks.onQuickAdd,
			});
		}
		if (hooks.requests) {
			this.requests.configure(hooks.requests);
		}
		if (hooks.history) {
			this.userHistoryHooks = { ...this.userHistoryHooks, ...hooks.history };
			this.history.configure({
				onSelectEntry: this.userHistoryHooks.onSelectEntry,
				onRecordPayment: this.userHistoryHooks.onRecordPayment,
				onViewAll: this.userHistoryHooks.onViewAll,
			});
		}
		if (hooks.onJumpToPendingRequest !== undefined) {
			this.onJumpHook = hooks.onJumpToPendingRequest;
		}
		return this;
	}

	/** Sync fresh balances, pending slips, and history entries across all 3 widgets */
	syncData(data: LedgerDeskData): this {
		const formatting = {
			...(data.currency ? { currency: data.currency } : {}),
			...(data.locale ? { locale: data.locale } : {}),
		};
		this.summary.sync({
			totalCredits: data.totalCredits,
			totalBorrowed: data.totalBorrowed,
			...formatting,
		});
		this.requests.sync({
			requests: data.pendingRequests,
			...formatting,
		});
		this.history.sync({
			entries: data.history,
			...formatting,
		});
		return this;
	}

	setSubmitting(isSubmitting: boolean): this {
		this.requests.setSubmitting(isSubmitting);
		return this;
	}

	setFilter(filter: LedgerHistoryFilter): this {
		this.history.setFilter(filter);
		return this;
	}

	/** Focus a pending update slip, scroll it into view, and notify jump listeners */
	readonly jumpToPendingRequest = (requestId: string): void => {
		this.onJumpHook?.(requestId);
		this.requests.focus(requestId, { scroll: true });
	};

	/** Reset transient filters, highlights, and expansion (e.g. when switching active user) */
	reset(): this {
		this.summary.reset();
		this.requests.reset();
		this.history.reset();
		return this;
	}
}

export function createLedgerDeskController(
	options?: LedgerDeskControllerOptions,
): LedgerDeskController {
	return new LedgerDeskController(options);
}

export function useLedgerDeskController(
	options?: LedgerDeskControllerOptions,
): LedgerDeskController {
	const [controller] = useState(() => createLedgerDeskController(options));
	return controller;
}
