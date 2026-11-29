import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

const testDatabaseUrl =
	process.env.TEST_DATABASE_URL?.trim() ||
	(process.env.ALLOW_DEFAULT_DB_FOR_TESTS === "1"
		? process.env.DATABASE_URL?.trim()
		: undefined);

const webServerEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) {
	if (typeof value === "string") {
		webServerEnv[key] = value;
	}
}
if (testDatabaseUrl) {
	webServerEnv.DATABASE_URL = testDatabaseUrl;
}
webServerEnv.APP_TEST_MODE = "1";
webServerEnv.VITE_ENABLE_DEV_DEMO_LOGIN = "false";

export default defineConfig({
	testDir: "./tests/e2e",
	fullyParallel: false,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 2 : 0,
	workers: 1,
	timeout: 60_000,
	expect: {
		timeout: 15_000,
	},
	outputDir: ".temp/playwright-results",
	reporter: [
		["list"],
		[
			"html",
			{
				outputFolder: ".temp/playwright-report",
				open: "never",
			},
		],
	],
	use: {
		baseURL: "http://127.0.0.1:3100",
		trace: "on-first-retry",
		screenshot: "only-on-failure",
		video: "retain-on-failure",
		reducedMotion: "reduce",
		actionTimeout: 15_000,
		navigationTimeout: 30_000,
	},
	webServer: {
		command: "pnpm vite dev --host 127.0.0.1 --port 3100 --strictPort",
		url: "http://127.0.0.1:3100",
		reuseExistingServer: !process.env.CI,
		timeout: 120_000,
		env: webServerEnv,
	},
	projects: [
		{
			name: "desktop-chromium",
			use: {
				...devices["Desktop Chrome"],
				viewport: { width: 1280, height: 800 },
				reducedMotion: "reduce",
			},
		},
		{
			name: "mobile-chromium",
			use: {
				...devices["Pixel 7"],
				viewport: { width: 390, height: 844 },
				hasTouch: true,
				isMobile: true,
				reducedMotion: "reduce",
			},
		},
	],
});
