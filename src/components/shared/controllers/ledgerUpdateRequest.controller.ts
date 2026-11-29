import { useState } from "react";
import type { LedgerUpdateRequestAction } from "../LedgerUpdateRequestCard";
import type { LedgerUpdateRequest } from "../ledger.types";
import { type ControllerStore, createControllerStore } from "./createStore.ts";

export interface LedgerRequestHighlight {
	id: string;
	nonce: number;
}

export type LedgerRequestScriptCommand =
	| { type: "next"; nonce: number }
	| { type: "prev"; nonce: number }
	| { type: "goTo"; index: number; nonce: number }
	| { type: "action"; action: LedgerUpdateRequestAction; nonce: number };

export interface LedgerUpdateRequestState {
	requests: LedgerUpdateRequest[];
	isSubmitting: boolean;
	highlightedRequest: LedgerRequestHighlight | null;
	command: LedgerRequestScriptCommand | null;
	currency: string;
	locale: string;
	hooksVersion: number;
}

export interface LedgerUpdateRequestHooks {
	/** Async gate executed before exit animations play; return `true` to confirm & animate */
	onActionSubmit?: (
		action: LedgerUpdateRequestAction,
		requestId: string,
	) => Promise<boolean>;
	/** Called on the exact frame the approve animation completes */
	onApprove?: (requestId: string) => void;
	/** Called on the exact frame the decline animation completes */
	onDecline?: (requestId: string) => void;
	/** Called on the exact frame the cancel animation completes */
	onCancel?: (requestId: string) => void;
}

export interface LedgerUpdateRequestControllerOptions {
	initialState?: Partial<
		Pick<
			LedgerUpdateRequestState,
			"requests" | "isSubmitting" | "currency" | "locale"
		>
	>;
	hooks?: LedgerUpdateRequestHooks;
}

function scrollElementIntoView(el: HTMLElement): void {
	if (typeof el.scrollIntoView !== "function") return;
	const prefersReduced =
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches;

	el.scrollIntoView({
		behavior: prefersReduced ? "auto" : "smooth",
		block: "center",
	});
}

/**
 * Imperative controller for `LedgerUpdateRequestCard`.
 * Supports focusing slips, scrolling the stack into view, scripting stack navigation
 * or actions, and configuring lifecycle hooks outside React JSX.
 */
export class LedgerUpdateRequestController {
	readonly store: ControllerStore<LedgerUpdateRequestState>;
	private hooks: LedgerUpdateRequestHooks;
	private nonce = 0;
	private containerEl: HTMLElement | null = null;
	private pendingScroll = false;

	constructor(options: LedgerUpdateRequestControllerOptions = {}) {
		this.store = createControllerStore<LedgerUpdateRequestState>({
			requests: options.initialState?.requests ?? [],
			isSubmitting: options.initialState?.isSubmitting ?? false,
			highlightedRequest: null,
			command: null,
			currency: options.initialState?.currency ?? "USD",
			locale: options.initialState?.locale ?? "en-US",
			hooksVersion: 0,
		});
		this.hooks = { ...options.hooks };
	}

	get state(): LedgerUpdateRequestState {
		return this.store.getState();
	}

	getHooks(): Readonly<LedgerUpdateRequestHooks> {
		return this.hooks;
	}

	configure(hooks: Partial<LedgerUpdateRequestHooks>): this {
		this.hooks = { ...this.hooks, ...hooks };
		this.store.setState((prev) => ({ hooksVersion: prev.hooksVersion + 1 }));
		return this;
	}

	subscribe(listener: () => void): () => void {
		return this.store.subscribe(listener);
	}

	/** Automatically bound by `LedgerUpdateRequestCard` so `focus(..., { scroll: true })` works anywhere */
	readonly attachContainer = (el: HTMLElement | null): void => {
		this.containerEl = el;
		if (el && this.pendingScroll) {
			this.pendingScroll = false;
			scrollElementIntoView(el);
		}
	};

	scrollIntoView(): this {
		if (this.containerEl) {
			this.pendingScroll = false;
			scrollElementIntoView(this.containerEl);
		} else {
			this.pendingScroll = true;
		}
		return this;
	}

	setRequests(requests: LedgerUpdateRequest[]): this {
		this.store.setState({ requests });
		return this;
	}

	setSubmitting(isSubmitting: boolean): this {
		this.store.setState({ isSubmitting });
		return this;
	}

	sync(
		patch: Partial<
			Pick<
				LedgerUpdateRequestState,
				"requests" | "isSubmitting" | "currency" | "locale"
			>
		>,
	): this {
		this.store.setState(patch);
		return this;
	}

	/** Jump to a specific slip in the stack with drop-in emphasis and optional smooth scroll */
	focus(requestId: string, options?: { scroll?: boolean }): this {
		this.nonce += 1;
		this.store.setState({
			highlightedRequest: { id: requestId, nonce: this.nonce },
		});
		if (options?.scroll) {
			this.scrollIntoView();
		}
		return this;
	}

	clearHighlight(): this {
		this.pendingScroll = false;
		this.store.setState({ highlightedRequest: null });
		return this;
	}

	next(): this {
		this.nonce += 1;
		this.store.setState({ command: { type: "next", nonce: this.nonce } });
		return this;
	}

	prev(): this {
		this.nonce += 1;
		this.store.setState({ command: { type: "prev", nonce: this.nonce } });
		return this;
	}

	goTo(index: number): this {
		this.nonce += 1;
		this.store.setState({
			command: { type: "goTo", index, nonce: this.nonce },
		});
		return this;
	}

	triggerAction(action: LedgerUpdateRequestAction): this {
		this.nonce += 1;
		this.store.setState({
			command: { type: "action", action, nonce: this.nonce },
		});
		return this;
	}

	reset(): this {
		this.pendingScroll = false;
		this.store.setState({
			highlightedRequest: null,
			command: null,
		});
		return this;
	}
}

export function createLedgerUpdateRequestController(
	options?: LedgerUpdateRequestControllerOptions,
): LedgerUpdateRequestController {
	return new LedgerUpdateRequestController(options);
}

export function useLedgerUpdateRequestController(
	options?: LedgerUpdateRequestControllerOptions,
): LedgerUpdateRequestController {
	const [controller] = useState(() =>
		createLedgerUpdateRequestController(options),
	);
	return controller;
}
