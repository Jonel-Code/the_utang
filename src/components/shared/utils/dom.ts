import { useEffect, useLayoutEffect } from "react";

/**
 * SSR-safe `useLayoutEffect`: runs synchronously after DOM mutations in the browser
 * and falls back to `useEffect` during SSR to avoid React hydration warnings.
 */
export const useIsomorphicLayoutEffect =
	typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Safe reduced-motion media-query check (guards SSR and JSDOM environments where
 * `window.matchMedia` may be undefined).
 */
export function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

/**
 * Deterministic positive seed derived from an element/entity ID for procedural
 * paper tear edges and stamp angles.
 */
export function hashStringToSeed(id: string): number {
	let hash = 0;
	for (let i = 0; i < id.length; i += 1) {
		hash = (hash * 31 + id.charCodeAt(i)) % 1000;
	}
	return (Math.abs(hash) + 1) * 0.37;
}
