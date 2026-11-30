import { useEffect } from "react";
import { normalizeHandleInput } from "#/components/shared/utils/formatters";
import type { PeerManagerStore } from "./peerManager.store";

/**
 * Triggers debounced `@handle` searches against `PeerManagerStore` when `enabled`
 * and the query has at least 2 characters, cancelling stale in-flight callbacks
 * when the query or tab changes.
 */
export function useDebouncedPeerSearch(
	manager: PeerManagerStore,
	searchQuery: string,
	enabled: boolean,
	options?: {
		delayMs?: number;
		onTooShort?: () => void;
		onComplete?: () => void;
	},
): void {
	const delayMs = options?.delayMs ?? 180;
	const onTooShort = options?.onTooShort;
	const onComplete = options?.onComplete;

	useEffect(() => {
		if (!enabled) return;
		const cleaned = normalizeHandleInput(searchQuery);
		if (cleaned.length < 2) {
			onTooShort?.();
			return;
		}
		let cancelled = false;
		const timer = setTimeout(() => {
			void manager.search(searchQuery).then(() => {
				if (!cancelled) {
					onComplete?.();
				}
			});
		}, delayMs);

		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [enabled, searchQuery, manager, delayMs, onTooShort, onComplete]);
}
