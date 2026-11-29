import { useState } from "react";
import type { SummaryBucket } from "../LedgerSummaryCard";
import { type ControllerStore, createControllerStore } from "./createStore.ts";

export interface LedgerSummaryState {
	totalCredits: number;
	totalBorrowed: number;
	activeBucket: SummaryBucket;
	currency: string;
	locale: string;
	isLoading: boolean;
	hooksVersion: number;
}

export interface LedgerSummaryHooks {
	/** Called when the user or a script selects/toggles a balance bucket */
	onSelectBucket?: (bucket: SummaryBucket) => void;
	/** Called when the user clicks the quick-add button or a script triggers quick-add */
	onQuickAdd?: () => void;
}

export interface LedgerSummaryControllerOptions {
	initialState?: Partial<LedgerSummaryState>;
	hooks?: LedgerSummaryHooks;
}

/**
 * Imperative controller for `LedgerSummaryCard`.
 * Can be created, configured with hooks, and scripted outside JSX templates.
 */
export class LedgerSummaryController {
	readonly store: ControllerStore<LedgerSummaryState>;
	private hooks: LedgerSummaryHooks;

	constructor(options: LedgerSummaryControllerOptions = {}) {
		this.store = createControllerStore<LedgerSummaryState>({
			totalCredits: options.initialState?.totalCredits ?? 0,
			totalBorrowed: options.initialState?.totalBorrowed ?? 0,
			activeBucket: options.initialState?.activeBucket ?? "all",
			currency: options.initialState?.currency ?? "USD",
			locale: options.initialState?.locale ?? "en-US",
			isLoading: options.initialState?.isLoading ?? false,
			hooksVersion: 0,
		});
		this.hooks = { ...options.hooks };
	}

	get state(): LedgerSummaryState {
		return this.store.getState();
	}

	getHooks(): Readonly<LedgerSummaryHooks> {
		return this.hooks;
	}

	/** Merge hook handlers without re-creating the controller or defining callbacks in JSX */
	configure(hooks: Partial<LedgerSummaryHooks>): this {
		this.hooks = { ...this.hooks, ...hooks };
		this.store.setState((prev) => ({ hooksVersion: prev.hooksVersion + 1 }));
		return this;
	}

	subscribe(listener: () => void): () => void {
		return this.store.subscribe(listener);
	}

	sync(patch: Partial<Omit<LedgerSummaryState, "hooksVersion">>): this {
		this.store.setState(patch);
		return this;
	}

	setBalances(totalCredits: number, totalBorrowed: number): this {
		this.store.setState({ totalCredits, totalBorrowed });
		return this;
	}

	setBucket(bucket: SummaryBucket, options?: { silent?: boolean }): this {
		this.store.setState({ activeBucket: bucket });
		if (!options?.silent) {
			this.hooks.onSelectBucket?.(bucket);
		}
		return this;
	}

	toggleBucket(
		bucket: "credit" | "borrow",
		options?: { silent?: boolean },
	): this {
		const next: SummaryBucket =
			this.state.activeBucket === bucket ? "all" : bucket;
		return this.setBucket(next, options);
	}

	resetBucket(options?: { silent?: boolean }): this {
		return this.setBucket("all", options);
	}

	setLoading(isLoading: boolean): this {
		this.store.setState({ isLoading });
		return this;
	}

	triggerQuickAdd(): void {
		this.hooks.onQuickAdd?.();
	}

	reset(): this {
		this.store.setState({ activeBucket: "all" });
		return this;
	}
}

export function createLedgerSummaryController(
	options?: LedgerSummaryControllerOptions,
): LedgerSummaryController {
	return new LedgerSummaryController(options);
}

export function useLedgerSummaryController(
	options?: LedgerSummaryControllerOptions,
): LedgerSummaryController {
	const [controller] = useState(() => createLedgerSummaryController(options));
	return controller;
}
