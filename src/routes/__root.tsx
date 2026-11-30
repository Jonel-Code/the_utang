import { TanStackDevtools } from "@tanstack/react-devtools";
import {
	createRootRoute,
	HeadContent,
	Scripts,
	useRouterState,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { useEffect } from "react";
import { warmPaperShaderEngine } from "#/components/shared";
import { getLocale } from "#/paraglide/runtime";
import PostHogProvider from "../integrations/posthog/provider";

import appCss from "../styles.css?url";

// Keep storage key in sync with `THEME_STORAGE_KEY` in `src/components/app/ledgerScreen.store.ts`.
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('peer-borrow-theme');if(t==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`;

export const Route = createRootRoute({
	beforeLoad: async () => {
		if (typeof document !== "undefined") {
			document.documentElement.setAttribute("lang", getLocale());
		}
	},

	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				title: "Peer Borrow — With friends",
			},
		],
		links: [
			{
				rel: "stylesheet",
				href: appCss,
			},
			{
				rel: "icon",
				type: "image/svg+xml",
				href: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23faf6ed' stroke='%233c342b' stroke-width='2'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-family='Georgia,serif' font-size='18' font-weight='bold' fill='%23387a57'%3EP%3C/text%3E%3C/svg%3E",
			},
		],
		scripts: [
			{
				children: THEME_INIT_SCRIPT,
			},
		],
	}),
	shellComponent: RootDocument,
});

function GlobalNavigationProgress() {
	const isNavigating = useRouterState({
		select: (s) => s.status === "pending" || s.isLoading,
	});

	if (!isNavigating) return null;

	return (
		<div
			role="progressbar"
			aria-label="Navigating"
			className="ink-loader-bar pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2.5px]"
		/>
	);
}

function RootDocument({ children }: { children: React.ReactNode }) {
	useEffect(() => {
		warmPaperShaderEngine();
		// Marker waited on by Playwright E2E robots (`tests/e2e/robots/hydration.ts`) before clicking.
		document.documentElement.dataset.hydrated = "true";
	}, []);

	return (
		<html lang={getLocale()} suppressHydrationWarning>
			<head>
				<HeadContent />
			</head>
			<body className="bg-[var(--desk-bg)] text-[var(--paper-ink)] antialiased">
				<PostHogProvider>
					<GlobalNavigationProgress />
					{children}
					<TanStackDevtools
						config={{
							position: "bottom-right",
						}}
						plugins={[
							{
								name: "Tanstack Router",
								render: <TanStackRouterDevtoolsPanel />,
							},
						]}
					/>
				</PostHogProvider>
				<Scripts />
			</body>
		</html>
	);
}
