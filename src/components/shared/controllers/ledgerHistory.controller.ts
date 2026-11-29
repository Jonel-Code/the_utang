import { useState } from "react";
import type { LedgerHistoryFilter } from "../LedgerHistoryList";
import type { LedgerHistoryEntry } from "../ledger.types";
import { type ControllerStore, createControllerStore } from "./createStore.ts";

export interface LedgerHistoryHighlight {
	id: string;
	nonce: number;
}

export interface LedgerHistoryPageCommand {
	page: number;
	nonce: number;
}

export interface LedgerHistoryState {
	entries: LedgerHistoryEntry[];
	activeFilter: LedgerHistoryFilter;
	expandedId: string | null;
	highlightedEntry: LedgerHistoryHighlight | null;
	pageCommand: LedgerHistoryPageCommand | null;
	currency: string;
	locale: string;
	isLoading: boolean;
	hooksVersion: number;
}

export interface LedgerHistoryHooks {
	onFilterChange?: (filter: LedgerHistoryFilter) => void;
	onSelectEntry?: (entry: LedgerHistoryEntry) => void;
	onRecordPayment?: (entry: LedgerHistoryEntry) => void;
	onSelectPendingRequest?: (requestId: string) => void;
	onViewAll?: () => void;
}

export interface LedgerHistoryControllerOptions {
	initialState?: Partial<
		Pick<
			LedgerHistoryState,
			| "entries"
			| "activeFilter"
			| "expandedId"
			| "currency"
			| "locale"
			| "isLoading"
		>
	>;
	hooks?: LedgerHistoryHooks;
}

/**
 * Imperative controller for `LedgerHistoryList`.
 * Manages filter state, row expansion, scripted page turns, ink-write highlights,
 * and configurable interaction hooks outside React JSX.
 */
export class LedgerHistoryController {
	readonly store: ControllerStore<LedgerHistoryState>;
	private hooks: LedgerHistoryHooks;
	private nonce = 0;

	constructor(options: LedgerHistoryControllerOptions = {}) {
		this.store = createControllerStore<LedgerHistoryState>({
			entries: options.initialState?.entries ?? [],
			activeFilter: options.initialState?.activeFilter ?? "all",
			expandedId: options.initialState?.expandedId ?? null,
			highlightedEntry: null,
			pageCommand: null,
			currency: options.initialState?.currency ?? "USD",
			locale: options.initialState?.locale ?? "en-US",
			isLoading: options.initialState?.isLoading ?? false,
			hooksVersion: 0,
		});
		this.hooks = { ...options.hooks };
	}

	get state(): LedgerHistoryState {
		return this.store.getState();
	}

	getHooks(): Readonly<LedgerHistoryHooks> {
		return this.hooks;
	}

	configure(hooks: Partial<LedgerHistoryHooks>): this {
		this.hooks = { ...this.hooks, ...hooks };
		this.store.setState((prev) => ({ hooksVersion: prev.hooksVersion + 1 }));
		return this;
	}

	subscribe(listener: () => void): () => void {
		return this.store.subscribe(listener);
	}

	setEntries(entries: LedgerHistoryEntry[]): this {
		this.store.setState({ entries });
		return this;
	}

	setFilter(filter: LedgerHistoryFilter, options?: { silent?: boolean }): this {
		this.store.setState({ activeFilter: filter });
		if (!options?.silent) {
			this.hooks.onFilterChange?.(filter);
		}
		return this;
	}

	resetFilter(options?: { silent?: boolean }): this {
		return this.setFilter("all", options);
	}

	expand(entryId: string | null): this {
		this.store.setState({ expandedId: entryId });
		return this;
	}

	toggleExpand(entryId: string): this {
		const next = this.state.expandedId === entryId ? null : entryId;
		this.store.setState({ expandedId: next });
		return this;
	}

	/** Play the notebook ink-write & pen-glide highlight for a specific entry */
	highlight(entryId: string, options?: { resetFilter?: boolean }): this {
		this.nonce += 1;
		const shouldResetFilter = options?.resetFilter ?? false;
		const filterChanged =
			shouldResetFilter && this.state.activeFilter !== "all";
		this.store.setState({
			activeFilter: shouldResetFilter ? "all" : this.state.activeFilter,
			highlightedEntry: { id: entryId, nonce: this.nonce },
		});
		if (filterChanged) {
			this.hooks.onFilterChange?.("all");
		}
		return this;
	}

	clearHighlight(): this {
		this.store.setState({ highlightedEntry: null });
		return this;
	}

	goToPage(page: number): this {
		this.nonce += 1;
		this.store.setState({
			pageCommand: { page, nonce: this.nonce },
		});
		return this;
	}

	setLoading(isLoading: boolean): this {
		this.store.setState({ isLoading });
		return this;
	}

	sync(
		patch: Partial<
			Pick<LedgerHistoryState, "entries" | "currency" | "locale" | "isLoading">
		>,
	): this {
		this.store.setState(patch);
		return this;
	}

	reset(): this {
		this.store.setState({
			activeFilter: "all",
			expandedId: null,
			highlightedEntry: null,
			pageCommand: null,
		});
		return this;
	}
}

export function createLedgerHistoryController(
	options?: LedgerHistoryControllerOptions,
): LedgerHistoryController {
	return new LedgerHistoryController(options);
}

export function useLedgerHistoryController(
	options?: LedgerHistoryControllerOptions,
): LedgerHistoryController {
	const [controller] = useState(() => createLedgerHistoryController(options));
	return controller;
}
