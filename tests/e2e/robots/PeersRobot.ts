import { expect, type Locator, type Page } from "@playwright/test";
import { gotoHydrated } from "./hydration.ts";

export class PeersRobot {
	constructor(readonly page: Page) {}

	async gotoPeers() {
		await gotoHydrated(this.page, "/app/peers");
		await expect(this.page).toHaveURL(/\/app\/peers/);
		await expect(
			this.page.getByRole("heading", { name: "Peers", exact: true }),
		).toBeVisible();
	}

	async navigateToPeersFromHeader() {
		await this.page.getByRole("link", { name: /^Peers/i }).click();
		await expect(this.page).toHaveURL(/\/app\/peers/);
		await expect(
			this.page.getByRole("heading", { name: "Peers", exact: true }),
		).toBeVisible();
	}

	connectDialog(): Locator {
		return this.page.getByRole("dialog", { name: "Connect a peer" });
	}

	async openConnectDialog() {
		// The dialog's only trigger lives in the peers directory header.
		if (!/\/app\/peers/.test(this.page.url())) {
			await this.gotoPeers();
		}
		const trigger = this.page.getByRole("button", { name: "Connect peer" });
		await expect(trigger).toBeVisible();
		await trigger.click();
		await expect(this.connectDialog()).toBeVisible();
	}

	async closeConnectDialog() {
		const dialog = this.connectDialog();
		if (await dialog.isVisible()) {
			await dialog.getByRole("button", { name: "Close dialog" }).click();
			await expect(dialog).toBeHidden();
		}
	}

	async searchHandleInDialog(handle: string): Promise<Locator> {
		const dialog = this.connectDialog();
		await dialog.getByRole("tab", { name: "Find by @handle" }).click();

		const normalized = handle.replace(/^@+/, "");
		const searchInput = dialog.getByLabel("Search by @handle");
		await searchInput.fill(normalized);
		await searchInput.press("Enter");

		const resultsList = dialog.getByRole("list", {
			name: "Peer search results",
		});
		return resultsList
			.locator("li")
			.filter({ hasText: `@${normalized}` })
			.first();
	}

	async searchAndRequest(handle: string) {
		await this.openConnectDialog();
		const row = await this.searchHandleInDialog(handle);
		await expect(row).toBeVisible();

		const sendBtn = row.getByRole("button", { name: "Send request" });
		await expect(sendBtn).toBeVisible();
		await sendBtn.click();

		await expect(
			row
				.getByRole("button", { name: "Pending" })
				.or(row.getByText("Connected")),
		).toBeVisible();

		await this.closeConnectDialog();
	}

	async createInviteLink(label?: string): Promise<string> {
		await this.openConnectDialog();
		const dialog = this.connectDialog();

		await dialog.getByRole("tab", { name: "Invite link" }).click();

		if (label) {
			await dialog.getByLabel("Label (optional)").fill(label);
		}

		await dialog.getByRole("button", { name: "Create invite link" }).click();

		const urlInput = dialog.getByLabel("Shareable invite link");
		await expect(urlInput).toBeVisible();
		await expect(urlInput).toHaveValue(/\/invite\/[A-Za-z0-9_-]+/);
		const inviteUrl = await urlInput.inputValue();

		await this.closeConnectDialog();
		return inviteUrl;
	}

	async acceptInviteAtUrl(url: string) {
		await gotoHydrated(this.page, url);
		await expect(
			this.page.getByRole("heading", { name: "You're invited" }),
		).toBeVisible();
		await this.page.getByRole("button", { name: "Accept & connect" }).click();
		await expect(this.page).toHaveURL(/\/app\/?$/);
		await expect(
			this.page.getByRole("heading", { name: "With friends" }),
		).toBeVisible();
	}

	async expectInviteUnavailable(
		url: string,
		expectedMessage: RegExp = /already been used|revoked|expired|unavailable/i,
	) {
		await gotoHydrated(this.page, url);
		await expect(
			this.page.getByRole("heading", { name: "Invite link unavailable" }),
		).toBeVisible();
		await expect(this.page.getByRole("alert")).toContainText(expectedMessage);
	}

	incomingRequestsList(): Locator {
		return this.page.getByRole("list", { name: "Incoming peer requests" });
	}

	outgoingRequestsList(): Locator {
		return this.page.getByRole("list", { name: "Outgoing peer requests" });
	}

	connectedPeersList(): Locator {
		return this.page.getByRole("list", { name: "Connected peers list" });
	}

	blockedPeersList(): Locator {
		return this.page.getByRole("list", { name: "Blocked peers list" });
	}

	activeInvitesList(): Locator {
		return this.page.getByRole("list", { name: "Active invite links list" });
	}

	async acceptRequest(nameOrHandle: string) {
		const item = this.incomingRequestsList()
			.locator("li")
			.filter({ hasText: nameOrHandle })
			.first();
		await expect(item).toBeVisible();
		await item.getByRole("button", { name: "Accept" }).click();
		await expect(
			this.connectedPeersList()
				.locator("li")
				.filter({ hasText: nameOrHandle })
				.first(),
		).toBeVisible();
	}

	async declineRequest(nameOrHandle: string) {
		const item = this.incomingRequestsList()
			.locator("li")
			.filter({ hasText: nameOrHandle })
			.first();
		await expect(item).toBeVisible();
		await item.getByRole("button", { name: "Decline" }).click();
		await expect(item).toBeHidden();
	}

	async cancelRequest(nameOrHandle: string) {
		const item = this.outgoingRequestsList()
			.locator("li")
			.filter({ hasText: nameOrHandle })
			.first();
		await expect(item).toBeVisible();
		await item.getByRole("button", { name: "Cancel" }).click();
		await expect(item).toBeHidden();
	}

	async removePeer(nameOrHandle: string) {
		const item = this.connectedPeersList()
			.locator("li")
			.filter({ hasText: nameOrHandle })
			.first();
		await expect(item).toBeVisible();
		await item.getByRole("button", { name: "Remove" }).click();
		await expect(item).toBeHidden();
	}

	async blockPeer(nameOrHandle: string) {
		const item = this.connectedPeersList()
			.locator("li")
			.filter({ hasText: nameOrHandle })
			.first();
		await expect(item).toBeVisible();
		await item.getByRole("button", { name: "Block" }).click();
		await expect(
			this.blockedPeersList()
				.locator("li")
				.filter({ hasText: nameOrHandle })
				.first(),
		).toBeVisible();
	}

	async unblockPeer(nameOrHandle: string) {
		const item = this.blockedPeersList()
			.locator("li")
			.filter({ hasText: nameOrHandle })
			.first();
		await expect(item).toBeVisible();
		await item.getByRole("button", { name: "Unblock" }).click();
		await expect(item).toBeHidden();
	}
}
