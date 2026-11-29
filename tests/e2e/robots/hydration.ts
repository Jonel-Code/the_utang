import { expect, type Page } from "@playwright/test";

/**
 * Waits until React has finished client-side hydration on the current document
 * (`RootDocument` sets `document.documentElement.dataset.hydrated = "true"` on mount).
 */
export async function waitForHydration(page: Page): Promise<void> {
	await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true", {
		timeout: 30_000,
	});
}

export async function gotoHydrated(page: Page, url: string): Promise<void> {
	await page.goto(url);
	await waitForHydration(page);
}

export async function reloadHydrated(page: Page): Promise<void> {
	await page.reload();
	await waitForHydration(page);
}
