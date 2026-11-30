/// <reference types="vitest/config" />

import path from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vite";
import neon from "./neon-vite-plugin.ts";

const dirname =
	typeof __dirname !== "undefined"
		? __dirname
		: path.dirname(fileURLToPath(import.meta.url));

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
const config = defineConfig(({ mode }) => {
	// `vite build --mode demo` (pnpm build:demo): a static, frontend-only bundle
	// that runs purely on the in-browser /try sandbox. No Cloudflare worker, no
	// Neon database; the app is prerendered to a single SPA shell (index.html).
	//
	// TanStack Start prerenders the shell by reloading this config in the same
	// process without the mode, so the choice is carried in an env variable.
	const isDemo = mode === "demo" || process.env.PEER_BORROW_DEMO_BUILD === "1";
	if (isDemo) {
		process.env.PEER_BORROW_DEMO_BUILD = "1";
	}

	// A static host may serve the demo below the site root (a GitHub Pages
	// project site lives at /<repo>/). DEMO_BASE_PATH sets that prefix for the
	// assets and, through TanStack Start, for the router.
	const demoBasePath = (process.env.DEMO_BASE_PATH ?? "").replace(
		/^\/+|\/+$/g,
		"",
	);
	const demoBase = demoBasePath ? `/${demoBasePath}/` : "/";

	return {
		base: isDemo ? demoBase : undefined,
		resolve: {
			tsconfigPaths: true,
		},
		// Keep the demo bundle out of dist/, which belongs to the real build.
		environments: isDemo
			? {
					client: { build: { outDir: "dist-demo" } },
					ssr: { build: { outDir: ".temp/demo-build/server" } },
				}
			: undefined,
		define: {
			"import.meta.env.VITE_DEMO_ONLY": JSON.stringify(isDemo ? "true" : ""),
		},
		plugins: [
			devtools(),
			paraglideVitePlugin({
				project: "./project.inlang",
				outdir: "./src/paraglide",
				strategy: ["url", "baseLocale"],
			}),
			...(isDemo
				? []
				: [
						cloudflare({
							viteEnvironment: {
								name: "ssr",
							},
						}),
						neon,
					]),
			tailwindcss(),
			tanstackStart(
				isDemo
					? {
							// The prerender step reads the base path from here.
							router: { basepath: demoBase },
							spa: {
								enabled: true,
								prerender: { outputPath: "/index.html" },
							},
						}
					: undefined,
			),
			viteReact(),
		],
		test: {
			projects: [
				{
					extends: true,
					plugins: [
						// The plugin will run tests for the stories defined in your Storybook config
						// See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
						storybookTest({
							configDir: path.join(dirname, ".storybook"),
						}),
					],
					test: {
						name: "storybook",
						browser: {
							enabled: true,
							headless: true,
							provider: playwright({}),
							instances: [
								{
									browser: "chromium",
								},
							],
						},
					},
				},
			],
		},
	};
});
export default config;
