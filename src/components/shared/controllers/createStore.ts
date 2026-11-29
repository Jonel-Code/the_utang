import { useRef, useSyncExternalStore } from "react";

type Listener = () => void;

export interface ControllerStore<TState> {
	getState: () => TState;
	setState: (
		updater:
			| Partial<TState>
			| ((prev: TState) => TState | Partial<TState> | null | undefined),
	) => void;
	subscribe: (listener: Listener) => () => void;
}

/**
 * Shallow equality comparator for selector hooks returning derived object/array slices.
 */
export function shallowEqual<T>(a: T, b: T): boolean {
	if (Object.is(a, b)) return true;
	if (
		typeof a !== "object" ||
		a === null ||
		typeof b !== "object" ||
		b === null
	) {
		return false;
	}

	if (Array.isArray(a) || Array.isArray(b)) {
		if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
			return false;
		}
		for (let i = 0; i < a.length; i += 1) {
			if (!Object.is(a[i], b[i])) return false;
		}
		return true;
	}

	const keysA = Object.keys(a) as (keyof T)[];
	const keysB = Object.keys(b) as (keyof T)[];
	if (keysA.length !== keysB.length) return false;
	for (const key of keysA) {
		if (!Object.hasOwn(b, key) || !Object.is(a[key], b[key])) {
			return false;
		}
	}
	return true;
}

/**
 * Lightweight, SSR-safe external store powering shared component controllers
 * and feature-scoped screen stores.
 */
export function createControllerStore<TState extends object>(
	initialState: TState,
): ControllerStore<TState> {
	let state = initialState;
	const listeners = new Set<Listener>();

	const getState = () => state;

	const setState: ControllerStore<TState>["setState"] = (updater) => {
		const patch = typeof updater === "function" ? updater(state) : updater;
		if (!patch) return;

		const next =
			patch === state
				? state
				: ({
						...state,
						...patch,
					} as TState);

		let changed = false;
		for (const key of Object.keys(next) as (keyof TState)[]) {
			if (!Object.is(state[key], next[key])) {
				changed = true;
				break;
			}
		}
		if (!changed) return;

		state = next;
		for (const listener of listeners) {
			listener();
		}
	};

	const subscribe = (listener: Listener) => {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	};

	return { getState, setState, subscribe };
}

/**
 * Fine-grained selector subscription on a `ControllerStore` via `useSyncExternalStore`.
 * Caches the previous selected slice so components only re-render when `isEqual` returns false.
 */
export function useStoreSelector<TState extends object, TSlice>(
	store: ControllerStore<TState>,
	selector: (state: TState) => TSlice,
	isEqual: (a: TSlice, b: TSlice) => boolean = Object.is,
): TSlice {
	const cacheRef = useRef<{
		hasValue: boolean;
		state: TState | undefined;
		slice: TSlice | undefined;
	}>({
		hasValue: false,
		state: undefined,
		slice: undefined,
	});

	const getSelectedSnapshot = () => {
		const state = store.getState();
		if (cacheRef.current.hasValue && Object.is(cacheRef.current.state, state)) {
			return cacheRef.current.slice as TSlice;
		}
		const nextSlice = selector(state);
		if (
			cacheRef.current.hasValue &&
			isEqual(cacheRef.current.slice as TSlice, nextSlice)
		) {
			cacheRef.current.state = state;
			return cacheRef.current.slice as TSlice;
		}
		cacheRef.current = {
			hasValue: true,
			state,
			slice: nextSlice,
		};
		return nextSlice;
	};

	return useSyncExternalStore(
		store.subscribe,
		getSelectedSnapshot,
		getSelectedSnapshot,
	);
}

const NOOP_SUBSCRIBE = () => () => {};
const RETURN_NULL = () => null;

/**
 * Safely subscribes a React component to an optional controller store.
 * Returns `null` when no controller is supplied so standalone prop usage has zero overhead.
 */
export function useOptionalStoreSnapshot<TState extends object>(
	store: ControllerStore<TState> | null | undefined,
): TState | null {
	return useSyncExternalStore(
		store ? store.subscribe : NOOP_SUBSCRIBE,
		store ? store.getState : RETURN_NULL,
		store ? store.getState : RETURN_NULL,
	);
}
