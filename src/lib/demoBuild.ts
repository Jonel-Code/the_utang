import { redirect } from "@tanstack/react-router";

/**
 * True in the static, frontend-only build made by `pnpm build:demo`
 * (`vite build --mode demo`). That build ships no backend: only the landing
 * page and the in-browser `/try` sandbox work, and every server-backed route
 * redirects into the sandbox.
 */
export const IS_DEMO_BUILD = import.meta.env.VITE_DEMO_ONLY === "true";

/**
 * Call first in the `beforeLoad` of any route that needs the real backend.
 * No-op in the normal build; in the demo build it redirects to the sandbox
 * before any server function can be called.
 */
export function redirectToSandboxInDemoBuild(
	target: "/try" | "/try/peers" = "/try",
): void {
	if (IS_DEMO_BUILD) {
		throw redirect({ to: target, replace: true });
	}
}
