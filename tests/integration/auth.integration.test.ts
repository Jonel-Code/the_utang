import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Session } from "#/models/index.ts";
import { ServiceError } from "#/server/errors.ts";
import { authService } from "#/server/services/auth.service.ts";
import {
	createTestSession,
	migrateTestDb,
	resetTestDb,
	teardownTestDb,
} from "../helpers/db.ts";

async function expectServiceError(
	promise: Promise<unknown>,
	expectedCode: ServiceError["code"],
	expectedStatus?: number,
): Promise<ServiceError> {
	try {
		await promise;
		throw new Error(`Expected ServiceError(${expectedCode}) but resolved.`);
	} catch (err) {
		expect(err).toBeInstanceOf(ServiceError);
		const serviceErr = err as ServiceError;
		expect(serviceErr.code).toBe(expectedCode);
		if (expectedStatus !== undefined) {
			expect(serviceErr.status).toBe(expectedStatus);
		}
		return serviceErr;
	}
}

describe("authService (integration)", () => {
	beforeAll(async () => {
		await migrateTestDb();
	});

	beforeEach(async () => {
		await resetTestDb();
	});

	afterAll(() => {
		teardownTestDb();
	});

	it("signs up a new user, normalizes email/handle, and persists a valid session", async () => {
		const res = await authService.signup({
			name: "  Alice Nguyen  ",
			handle: "@Alice_N",
			email: "  ALICE@Example.com ",
			password: "Password123!",
			userAgent: "vitest-integration",
			ipAddress: "127.0.0.1",
		});

		expect(res.user).toMatchObject({
			name: "Alice Nguyen",
			handle: "alice_n",
			email: "alice@example.com",
			emailVerified: false,
			avatarUrl: null,
		});
		expect(res.sessionToken.length).toBeGreaterThanOrEqual(32);

		const session = await authService.getSessionByToken(res.sessionToken);
		expect(session).not.toBeNull();
		expect(session?.user.id).toBe(res.user.id);
		expect(session?.sessionId).toBe(res.sessionId);

		const handleCheck = await authService.checkHandleAvailability("alice_n");
		expect(handleCheck.available).toBe(false);
	});

	it("rejects duplicate email and duplicate handle with CONFLICT (409)", async () => {
		await authService.signup({
			name: "Alice",
			handle: "alice",
			email: "alice@example.test",
			password: "Password123!",
		});

		await expectServiceError(
			authService.signup({
				name: "Alice Duplicate Email",
				handle: "alice2",
				email: "ALICE@EXAMPLE.TEST",
				password: "Password123!",
			}),
			"CONFLICT",
			409,
		);

		await expectServiceError(
			authService.signup({
				name: "Alice Duplicate Handle",
				handle: "@ALICE",
				email: "other@example.test",
				password: "Password123!",
			}),
			"CONFLICT",
			409,
		);
	});

	it("logs in by email and by @handle, and returns generic UNAUTHORIZED on invalid credentials", async () => {
		const created = await authService.signup({
			name: "Bob Martinez",
			handle: "bobm",
			email: "bob@example.test",
			password: "CorrectPassword99!",
		});

		const byEmail = await authService.login({
			identifier: "BOB@example.test",
			password: "CorrectPassword99!",
		});
		expect(byEmail.user.id).toBe(created.user.id);

		const byHandleWithAt = await authService.login({
			identifier: "@bobm",
			password: "CorrectPassword99!",
		});
		expect(byHandleWithAt.user.id).toBe(created.user.id);

		const byHandlePlain = await authService.login({
			identifier: "bobm",
			password: "CorrectPassword99!",
		});
		expect(byHandlePlain.user.id).toBe(created.user.id);

		const wrongPasswordErr = await expectServiceError(
			authService.login({
				identifier: "bob@example.test",
				password: "WrongPassword99!",
			}),
			"UNAUTHORIZED",
			401,
		);

		const unknownUserErr = await expectServiceError(
			authService.login({
				identifier: "nobody@example.test",
				password: "WrongPassword99!",
			}),
			"UNAUTHORIZED",
			401,
		);

		// Generic error prevents user enumeration
		expect(wrongPasswordErr.message).toBe(unknownUserErr.message);
	});

	it("handles session lookup, expired session cleanup, and logout", async () => {
		const created = await authService.signup({
			name: "Charlie Chen",
			handle: "charlie",
			email: "charlie@example.test",
			password: "Password123!",
		});

		expect(
			await authService.getSessionByToken(created.sessionToken),
		).not.toBeNull();
		expect(await authService.getSessionByToken(undefined)).toBeNull();
		expect(await authService.getSessionByToken("short")).toBeNull();

		// Expired session should return null and self-clean from DB
		const expired = await createTestSession(created.user.id, {
			expiresAt: new Date(Date.now() - 60_000),
		});
		expect(
			await authService.getSessionByToken(expired.sessionToken),
		).toBeNull();
		expect(await Session.find(expired.sessionId)).toBeNull();

		// Logout revokes the active session token
		await authService.logoutByToken(created.sessionToken);
		expect(
			await authService.getSessionByToken(created.sessionToken),
		).toBeNull();
		expect(await Session.find(created.sessionId)).toBeNull();
	});

	it("updates profile name/handle/avatar and rejects handle collision", async () => {
		const alice = await authService.signup({
			name: "Alice",
			handle: "alice",
			email: "alice@example.test",
			password: "Password123!",
		});
		await authService.signup({
			name: "Bob",
			handle: "bob",
			email: "bob@example.test",
			password: "Password123!",
		});

		const updated = await authService.updateProfile(alice.user.id, {
			name: "Alice Rivera",
			handle: "@alice.r",
			avatarUrl: "https://example.test/alice.png",
		});
		expect(updated).toMatchObject({
			id: alice.user.id,
			name: "Alice Rivera",
			handle: "alice.r",
			avatarUrl: "https://example.test/alice.png",
		});

		await expectServiceError(
			authService.updateProfile(alice.user.id, { handle: "bob" }),
			"CONFLICT",
			409,
		);
	});

	it("changes password and revokes all other active sessions while keeping current session", async () => {
		const firstSession = await authService.signup({
			name: "Devon Brooks",
			handle: "devon",
			email: "devon@example.test",
			password: "OldPassword123!",
		});
		const secondSession = await authService.login({
			identifier: "devon@example.test",
			password: "OldPassword123!",
		});
		const thirdSession = await authService.login({
			identifier: "@devon",
			password: "OldPassword123!",
		});

		// Reject wrong current password
		await expectServiceError(
			authService.changePassword(firstSession.user.id, firstSession.sessionId, {
				currentPassword: "NotTheOldPassword!",
				newPassword: "NewPassword456!",
			}),
			"UNAUTHORIZED",
			401,
		);

		// Change password using secondSession as current
		await authService.changePassword(
			secondSession.user.id,
			secondSession.sessionId,
			{
				currentPassword: "OldPassword123!",
				newPassword: "NewPassword456!",
			},
		);

		// Current session stays valid; other sessions are revoked
		expect(
			await authService.getSessionByToken(secondSession.sessionToken),
		).not.toBeNull();
		expect(
			await authService.getSessionByToken(firstSession.sessionToken),
		).toBeNull();
		expect(
			await authService.getSessionByToken(thirdSession.sessionToken),
		).toBeNull();

		// Old password fails; new password succeeds
		await expectServiceError(
			authService.login({
				identifier: "devon@example.test",
				password: "OldPassword123!",
			}),
			"UNAUTHORIZED",
			401,
		);
		const freshLogin = await authService.login({
			identifier: "devon@example.test",
			password: "NewPassword456!",
		});
		expect(freshLogin.user.id).toBe(firstSession.user.id);
	});
});
