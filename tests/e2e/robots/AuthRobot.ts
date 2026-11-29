import { expect, type Page } from "@playwright/test";
import { gotoHydrated } from "./hydration.ts";

export interface SignupFormInput {
	name: string;
	handle: string;
	email: string;
	password: string;
}

export interface LoginFormInput {
	identifier: string;
	password: string;
}

export class AuthRobot {
	constructor(readonly page: Page) {}

	async gotoLogin(search?: { redirect?: string; invite?: string }) {
		const params = new URLSearchParams();
		if (search?.redirect) params.set("redirect", search.redirect);
		if (search?.invite) params.set("invite", search.invite);
		const qs = params.toString();
		await gotoHydrated(this.page, qs ? `/login?${qs}` : "/login");
		await expect(
			this.page.getByRole("heading", { name: "Sign in to your book" }),
		).toBeVisible();
	}

	async gotoSignup(search?: { redirect?: string; invite?: string }) {
		const params = new URLSearchParams();
		if (search?.redirect) params.set("redirect", search.redirect);
		if (search?.invite) params.set("invite", search.invite);
		const qs = params.toString();
		await gotoHydrated(this.page, qs ? `/signup?${qs}` : "/signup");
		await expect(
			this.page.getByRole("heading", { name: "Create your account" }),
		).toBeVisible();
	}

	async fillSignupForm(input: SignupFormInput) {
		await this.page.getByLabel("Full name").fill(input.name);
		await this.page.getByLabel("Handle").fill(input.handle);
		await this.page.getByLabel("Email").fill(input.email);
		await this.page.getByLabel("Password").fill(input.password);
	}

	async signup(
		input: SignupFormInput,
		options: { expectDestination?: RegExp | string; navigate?: boolean } = {},
	) {
		if (options.navigate !== false) {
			await this.gotoSignup();
		}
		await this.fillSignupForm(input);
		const submitBtn = this.page.getByRole("button", { name: "Create account" });
		await expect(submitBtn).toBeEnabled();
		await submitBtn.click();

		if (options.expectDestination !== undefined) {
			await expect(this.page).toHaveURL(options.expectDestination);
		} else {
			await expect(this.page).toHaveURL(/\/app\/?$/);
			await expect(
				this.page.getByRole("heading", { name: "With friends" }),
			).toBeVisible();
		}
	}

	async login(
		input: LoginFormInput,
		options: { expectDestination?: RegExp | string; navigate?: boolean } = {},
	) {
		if (options.navigate !== false) {
			await this.gotoLogin();
		}
		await this.page.getByLabel("Email or @handle").fill(input.identifier);
		await this.page.getByLabel("Password").fill(input.password);
		await this.page.getByRole("button", { name: "Sign in" }).click();

		if (options.expectDestination !== undefined) {
			await expect(this.page).toHaveURL(options.expectDestination);
		} else {
			await expect(this.page).toHaveURL(/\/app\/?$/);
			await expect(
				this.page.getByRole("heading", { name: "With friends" }),
			).toBeVisible();
		}
	}

	async logout() {
		await this.page.getByRole("button", { name: "Sign out" }).click();
		await expect(this.page).toHaveURL(/\/login/);
		await expect(
			this.page.getByRole("heading", { name: "Sign in to your book" }),
		).toBeVisible();
	}

	async expectRedirectToLogin(targetPath: string) {
		await gotoHydrated(this.page, targetPath);
		await expect(this.page).toHaveURL(/\/login\?redirect=/);
		await expect(
			this.page.getByRole("heading", { name: "Sign in to your book" }),
		).toBeVisible();
	}

	async expectSignedInAs(handle: string) {
		const normalized = handle.replace(/^@+/, "");
		await expect(
			this.page.locator("header").getByText(`@${normalized}`),
		).toBeVisible();
	}

	getAlert() {
		return this.page.getByRole("alert");
	}
}
