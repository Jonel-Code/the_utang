import { expect, test } from "./fixtures.ts";

test.describe("Authentication E2E", () => {
	test("signup -> lands on /app -> reload persists -> logout -> protected redirect -> login by email & @handle", async ({
		alice,
	}) => {
		const creds = {
			name: "Alice Rivera",
			handle: "alicerivera",
			email: "alice.rivera@example.test",
			password: "Password123!",
		};

		// 1. Signup with unique handle -> lands on /app
		await alice.auth.signup(creds);
		await alice.auth.expectSignedInAs(creds.handle);
		await alice.ledger.expectTotals({ credits: 0, borrowed: 0, net: 0 });

		// 2. Reload preserves session
		await alice.ledger.reloadApp();
		await alice.auth.expectSignedInAs(creds.handle);

		// 3. Logout clears session cookie and navigates to /login
		await alice.auth.logout();

		// 4. Visiting protected /app redirects to /login?redirect=...
		await alice.auth.expectRedirectToLogin("/app");
		expect(alice.page.url()).toContain("redirect=");

		// 5. Invalid password shows generic alert
		await alice.page.getByLabel("Email or @handle").fill(creds.email);
		await alice.page.getByLabel("Password").fill("WrongPassword999!");
		await alice.page.getByRole("button", { name: "Sign in" }).click();
		await expect(alice.auth.getAlert()).toContainText(
			/invalid email\/handle or password/i,
		);

		// 6. Login by email restores /app
		await alice.auth.login(
			{ identifier: creds.email, password: creds.password },
			{ navigate: false },
		);
		await alice.auth.expectSignedInAs(creds.handle);

		// 7. Logout and login by @handle
		await alice.auth.logout();
		await alice.auth.login({
			identifier: `@${creds.handle}`,
			password: creds.password,
		});
		await alice.auth.expectSignedInAs(creds.handle);
	});

	test("duplicate email and duplicate handle show inline errors", async ({
		alice,
		seedUser,
	}) => {
		await seedUser({
			name: "Existing User",
			handle: "takenhandle",
			email: "taken@example.test",
			password: "Password123!",
		});

		// Duplicate handle triggers debounced inline availability warning
		await alice.auth.gotoSignup();
		await alice.auth.fillSignupForm({
			name: "New Person",
			handle: "takenhandle",
			email: "fresh@example.test",
			password: "Password123!",
		});
		await expect(alice.page.getByText(/already taken/i)).toBeVisible();

		// Duplicate email (with unique handle) returns server CONFLICT alert
		await alice.auth.gotoSignup();
		await alice.auth.fillSignupForm({
			name: "Another Person",
			handle: "uniquehandle99",
			email: "taken@example.test",
			password: "Password123!",
		});
		await alice.page.getByRole("button", { name: "Create account" }).click();
		await expect(alice.auth.getAlert()).toContainText(/already exists/i);
	});
});
