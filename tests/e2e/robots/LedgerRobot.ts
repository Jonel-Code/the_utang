import { expect, type Locator, type Page } from "@playwright/test";
import { gotoHydrated, reloadHydrated } from "./hydration.ts";

export type SlipType = "credit" | "borrow" | "repayment";

export interface CreateSlipInput {
	type: SlipType;
	/** Friend display name or @handle substring to match in the Friend picker */
	friend: string;
	amount: number | string;
	note: string;
	/** Optional open tab text substring when type === "repayment" */
	openTab?: string;
}

const SLIP_TYPE_LABELS: Record<SlipType, string> = {
	credit: "I lent",
	borrow: "I borrowed",
	repayment: "I paid back",
};

function formatCurrencyCompact(value: number): string {
	const rounded = Math.round(Math.abs(value) * 100) / 100;
	const hasCents = Math.abs(rounded - Math.round(rounded)) > 0.001;
	return new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: "USD",
		minimumFractionDigits: hasCents ? 2 : 0,
		maximumFractionDigits: 2,
	}).format(rounded);
}

export class LedgerRobot {
	constructor(readonly page: Page) {}

	async gotoApp() {
		await gotoHydrated(this.page, "/app");
		await expect(
			this.page.getByRole("heading", { name: "With friends" }),
		).toBeVisible();
	}

	async reloadApp() {
		await reloadHydrated(this.page);
		await expect(
			this.page.getByRole("heading", { name: "With friends" }),
		).toBeVisible();
	}

	summaryCard(): Locator {
		return this.page.getByLabel("Balance with friends");
	}

	newSlipDialog(): Locator {
		return this.page.getByRole("dialog", { name: "New ledger slip" });
	}

	entryDetailDialog(): Locator {
		return this.page.getByRole("dialog", { name: "Ledger entry details" });
	}

	async openNewSlipDialog() {
		await this.summaryCard()
			.getByRole("button", { name: /new note/i })
			.click();
		await expect(this.newSlipDialog()).toBeVisible();
	}

	async createSlip(input: CreateSlipInput) {
		await this.openNewSlipDialog();
		const dialog = this.newSlipDialog();

		await dialog
			.getByRole("button", {
				name: new RegExp(SLIP_TYPE_LABELS[input.type], "i"),
			})
			.click();

		const friendSelect = dialog.getByLabel("Friend");
		const options = await friendSelect.locator("option").all();
		let matchedValue: string | null = null;
		const needle = input.friend.toLowerCase();
		for (const option of options) {
			const text = ((await option.textContent()) ?? "").toLowerCase();
			if (text.includes(needle)) {
				matchedValue = await option.getAttribute("value");
				break;
			}
		}
		if (!matchedValue) {
			throw new Error(
				`Friend option matching "${input.friend}" was not found in NewEntryDialog.`,
			);
		}
		await friendSelect.selectOption(matchedValue);

		if (input.type === "repayment" && input.openTab) {
			const contractSelect = dialog.getByLabel(/apply toward open tab/i);
			if (await contractSelect.isVisible()) {
				const tabOptions = await contractSelect.locator("option").all();
				for (const option of tabOptions) {
					const text = ((await option.textContent()) ?? "").toLowerCase();
					if (text.includes(input.openTab.toLowerCase())) {
						const val = await option.getAttribute("value");
						if (val) {
							await contractSelect.selectOption(val);
							break;
						}
					}
				}
			}
		}

		await dialog.getByLabel("Amount (USD)").fill(String(input.amount));
		await dialog.getByLabel("What was it for?").fill(input.note);
		await dialog.getByRole("button", { name: /send for okay/i }).click();
		await expect(dialog).toBeHidden();
	}

	/**
	 * Ensures the pending request matching `note` is currently on top of the receipt stack.
	 */
	async focusPendingRequest(note: string) {
		const nextBtn = this.page.getByRole("button", { name: "Next note" });
		for (let i = 0; i < 10; i += 1) {
			const matchingNote = this.page
				.locator("p.hand-note")
				.filter({ hasText: note })
				.first();
			if (await matchingNote.isVisible().catch(() => false)) {
				// Confirm it's within the pending request card (near action buttons or Waiting badge)
				const approveOrWait = this.page
					.getByRole("button", { name: /sounds right|never mind/i })
					.first();
				if (await approveOrWait.isVisible().catch(() => false)) {
					return;
				}
			}
			if (await nextBtn.isVisible().catch(() => false)) {
				await nextBtn.click();
			} else {
				break;
			}
		}
		await expect(this.page.getByText(note).first()).toBeVisible();
	}

	async approveRequest(note: string) {
		await this.focusPendingRequest(note);
		const approveBtn = this.page.getByRole("button", { name: "Sounds right" });
		await expect(approveBtn).toBeVisible();
		await approveBtn.click();
		await expect(this.page.getByText(/stamped okay/i)).toBeVisible();
	}

	async declineRequest(note: string) {
		await this.focusPendingRequest(note);
		const declineBtn = this.page.getByRole("button", { name: "Not right" });
		await expect(declineBtn).toBeVisible();
		await declineBtn.click();
		await expect(this.page.getByText(/request turned down/i)).toBeVisible();
	}

	async cancelRequest(note: string) {
		await this.focusPendingRequest(note);
		const cancelBtn = this.page.getByRole("button", { name: "Never mind" });
		await expect(cancelBtn).toBeVisible();
		await cancelBtn.click();
		await expect(this.page.getByText(/outgoing slip cancelled/i)).toBeVisible();
	}

	historyRowButton(note: string): Locator {
		return this.page
			.locator("ul li button[aria-expanded]")
			.filter({ hasText: note })
			.first();
	}

	async expandHistoryEntry(note: string) {
		const rowBtn = this.historyRowButton(note);
		await expect(rowBtn).toBeVisible();
		const expanded = await rowBtn.getAttribute("aria-expanded");
		if (expanded !== "true") {
			await rowBtn.click();
			await expect(rowBtn).toHaveAttribute("aria-expanded", "true");
		}
	}

	async openEntryDetail(note: string) {
		await this.expandHistoryEntry(note);
		const actionBtn = this.page
			.getByRole("button", { name: /record payment received|log repayment/i })
			.first();
		await expect(actionBtn).toBeVisible();
		await actionBtn.click();
		await expect(this.entryDetailDialog()).toBeVisible();
	}

	async recordPartialPayment(
		entryNote: string,
		amount: number | string,
		paymentNote = "Partial payment",
	) {
		await this.openEntryDetail(entryNote);
		const dialog = this.entryDetailDialog();
		await dialog.getByLabel("Payment amount").fill(String(amount));
		await dialog.getByLabel("Payment note").fill(paymentNote);
		await dialog
			.getByRole("button", { name: /mark received|send repayment/i })
			.click();
		await expect(dialog).toBeHidden();
	}

	async expectTotals(expected: {
		credits: number;
		borrowed: number;
		net: number;
	}) {
		const card = this.summaryCard();
		await expect(card).toBeVisible();

		const expectedHeadline =
			expected.net > 0
				? "Your friends owe you"
				: expected.net < 0
					? "You owe your friends"
					: "Everyone's all even";
		await expect(card.getByText(expectedHeadline)).toBeVisible();

		const netFormatted = formatCurrencyCompact(expected.net);
		await expect(card.locator("p.hand-display").first()).toContainText(
			netFormatted,
		);

		const lentBtn = card.getByRole("button", { name: /lent out/i });
		await expect(lentBtn).toContainText(
			formatCurrencyCompact(expected.credits),
		);

		const borrowedBtn = card.getByRole("button", { name: /borrowed/i });
		await expect(borrowedBtn).toContainText(
			formatCurrencyCompact(expected.borrowed),
		);
	}

	async expectHistoryStatus(note: string, statusText: string | RegExp) {
		await this.expandHistoryEntry(note);
		const listItem = this.page
			.locator("ul li")
			.filter({
				has: this.page.locator("button[aria-expanded]", { hasText: note }),
			})
			.first();
		await expect(listItem).toContainText(statusText);
	}

	async toggleTheme(target: "dark" | "light") {
		const btnName =
			target === "dark" ? "Switch to dark desk" : "Switch to light desk";
		await this.page.getByRole("button", { name: btnName }).click();
		if (target === "dark") {
			await expect(this.page.locator("html")).toHaveClass(/\bdark\b/);
		} else {
			await expect(this.page.locator("html")).not.toHaveClass(/\bdark\b/);
		}
	}
}
