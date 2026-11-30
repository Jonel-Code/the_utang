import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ServiceError } from "../errors.ts";
import {
	acceptPeerInviteArgsSchema,
	changePasswordArgsSchema,
	createContractServiceSchema,
	createLedgerRequestServiceSchema,
	createPeerInviteArgsSchema,
	createRequestValidator,
	createTransactionServiceSchema,
	createUserServiceSchema,
	findUserByEmailSchema,
	findUserByHandleSchema,
	listContractsFilterSchema,
	loginServiceSchema,
	logoutTokenSchema,
	parseInput,
	peerPairArgsSchema,
	recordPartialPaymentServiceSchema,
	searchUsersArgsSchema,
	sendPeerRequestArgsSchema,
	sessionTokenSchema,
	signupServiceSchema,
	updateContractArgsSchema,
	updatePeerNicknameArgsSchema,
	updateProfileArgsSchema,
	updateTransactionArgsSchema,
	updateUserArgsSchema,
	withArgsValidation,
	withValidation,
} from "./index.ts";

const USER_A = "00000000-0000-4000-8000-000000000001";
const USER_B = "00000000-0000-4000-8000-000000000002";
const TX_ID = "00000000-0000-4000-8000-000000000010";
const SESSION_ID = "00000000-0000-4000-8000-000000000020";

function expectValidationError(
	fn: () => unknown,
	expectedMessage?: RegExp | string,
): ServiceError {
	try {
		fn();
		expect.unreachable("Expected ServiceError(VALIDATION) to be thrown.");
	} catch (err) {
		expect(err).toBeInstanceOf(ServiceError);
		const serviceErr = err as ServiceError;
		expect(serviceErr.code).toBe("VALIDATION");
		expect(serviceErr.status).toBe(400);
		if (expectedMessage instanceof RegExp) {
			expect(serviceErr.message).toMatch(expectedMessage);
		} else if (typeof expectedMessage === "string") {
			expect(serviceErr.message).toBe(expectedMessage);
		}
		return serviceErr;
	}
}

describe("validation layer primitives", () => {
	it("parses valid input and throws typed ServiceError(VALIDATION, 400) on failure", () => {
		const schema = z.object({
			label: z.string().trim().min(1, "Label is required."),
		});

		expect(parseInput(schema, { label: "  Coffee  " })).toEqual({
			label: "Coffee",
		});

		expectValidationError(
			() => parseInput(schema, { label: "   " }),
			"Label is required.",
		);
	});

	it("withValidation normalizes input and blocks handler execution on invalid input", () => {
		const handler = vi.fn((input: { name: string }) => input.name);
		const wrapped = withValidation(
			z.object({ name: z.string().trim().min(1, "Name is required.") }),
			handler,
		);

		expect(wrapped({ name: "  Alice  " })).toBe("Alice");
		expect(handler).toHaveBeenCalledTimes(1);
		expect(handler).toHaveBeenCalledWith({ name: "Alice" });

		expectValidationError(() => wrapped({ name: "  " }), "Name is required.");
		expect(handler).toHaveBeenCalledTimes(1);
	});

	it("withValidation supports optional input schemas with defaults", () => {
		const handler = vi.fn((filter: { userId?: string; status?: string }) => {
			return filter;
		});
		const wrapped = withValidation(listContractsFilterSchema, handler);

		expect(wrapped()).toEqual({});
		expect(wrapped({ status: "active" })).toEqual({ status: "active" });
		expect(handler).toHaveBeenCalledTimes(2);
	});

	it("withArgsValidation validates multi-arg tuples, optional trailing args, and refinements", () => {
		const handler = vi.fn(
			(actorId: string, input: { expiresInDays: number }) => ({
				actorId,
				days: input.expiresInDays,
			}),
		);
		const wrapped = withArgsValidation(createPeerInviteArgsSchema, handler);

		expect(wrapped(USER_A)).toEqual({ actorId: USER_A, days: 7 });
		expect(wrapped(USER_A, { expiresInDays: 14 })).toEqual({
			actorId: USER_A,
			days: 14,
		});

		expectValidationError(() => wrapped("not-a-uuid"), "Invalid identifier.");
		expectValidationError(
			() => wrapped(USER_A, { expiresInDays: 99 }),
			/between 1 and 30 days/i,
		);
		expect(handler).toHaveBeenCalledTimes(2);
	});

	it("createRequestValidator reuses schemas with ServiceError formatting", () => {
		const validator = createRequestValidator(
			z.object({ target: z.string().trim().min(1, "Target required.") }),
		);

		expect(validator({ target: "  @bob  " })).toEqual({ target: "@bob" });
		expectValidationError(() => validator({ target: "" }), "Target required.");
	});
});

describe("auth schemas", () => {
	it("normalizes signup fields, truncates metadata, and rejects invalid inputs", () => {
		const parsed = parseInput(signupServiceSchema, {
			name: "  Alice Nguyen  ",
			handle: "  @Alice_N ",
			email: "  ALICE@Example.test ",
			password: "Password123!",
			userAgent: "x".repeat(600),
			ipAddress: "1".repeat(100),
		});

		expect(parsed).toEqual({
			name: "Alice Nguyen",
			handle: "alice_n",
			email: "alice@example.test",
			password: "Password123!",
			userAgent: "x".repeat(512),
			ipAddress: "1".repeat(64),
		});

		expectValidationError(
			() =>
				parseInput(signupServiceSchema, {
					name: "   ",
					handle: "alice",
					email: "alice@example.test",
					password: "Password123!",
				}),
			"Please enter your name.",
		);
		expectValidationError(
			() =>
				parseInput(signupServiceSchema, {
					name: "Alice",
					handle: "@admin",
					email: "alice@example.test",
					password: "Password123!",
				}),
			'Handle "@admin" is reserved.',
		);
		expectValidationError(
			() =>
				parseInput(signupServiceSchema, {
					name: "Alice",
					handle: "alice",
					email: "not-an-email",
					password: "Password123!",
				}),
			"Please enter a valid email.",
		);
		expectValidationError(
			() =>
				parseInput(signupServiceSchema, {
					name: "Alice",
					handle: "alice",
					email: "alice@example.test",
					password: "short",
				}),
			"Password must be at least 8 characters long.",
		);
	});

	it("validates login, profile updates, password changes, and token normalization", () => {
		expect(
			parseInput(loginServiceSchema, {
				identifier: "  @bob  ",
				password: "secret",
			}),
		).toMatchObject({
			identifier: "@bob",
			password: "secret",
			userAgent: null,
			ipAddress: null,
		});

		expectValidationError(
			() => parseInput(loginServiceSchema, { identifier: "  ", password: "x" }),
			"Email/handle and password are required.",
		);

		expect(
			parseInput(updateProfileArgsSchema, [
				USER_A,
				{
					name: "  Alice R. ",
					handle: "@Alice.R",
					avatarUrl: "",
				},
			]),
		).toEqual([
			USER_A,
			{
				name: "Alice R.",
				handle: "alice.r",
				avatarUrl: null,
			},
		]);

		expectValidationError(
			() =>
				parseInput(updateProfileArgsSchema, [
					USER_A,
					{ avatarUrl: "not-a-url" },
				]),
			"Enter a valid avatar URL.",
		);

		expectValidationError(
			() =>
				parseInput(changePasswordArgsSchema, [
					USER_A,
					SESSION_ID,
					{ currentPassword: "old", newPassword: "short" },
				]),
			"New password must be 8-128 characters.",
		);

		expect(parseInput(sessionTokenSchema, undefined)).toBeNull();
		expect(parseInput(sessionTokenSchema, "short")).toBeNull();
		expect(parseInput(sessionTokenSchema, "a".repeat(32))).toBe("a".repeat(32));
		expect(parseInput(logoutTokenSchema, undefined)).toBeNull();
		expect(parseInput(logoutTokenSchema, "")).toBeNull();
		expect(parseInput(logoutTokenSchema, "tok")).toBe("tok");
	});
});

describe("ledger schemas", () => {
	it("rounds currency amounts, normalizes notes, and enforces distinct peers", () => {
		expect(
			parseInput(createLedgerRequestServiceSchema, {
				fromUserId: USER_A,
				toUserId: USER_B,
				type: "credit",
				amount: 25.456,
				note: "  Lunch split  ",
			}),
		).toEqual({
			fromUserId: USER_A,
			toUserId: USER_B,
			type: "credit",
			amount: 25.46,
			note: "Lunch split",
			contractId: null,
		});

		expectValidationError(
			() =>
				parseInput(createLedgerRequestServiceSchema, {
					fromUserId: USER_A,
					toUserId: USER_A,
					type: "credit",
					amount: 20,
					note: "Self",
				}),
			"You cannot create a ledger entry with yourself.",
		);

		expectValidationError(
			() =>
				parseInput(createLedgerRequestServiceSchema, {
					fromUserId: USER_A,
					toUserId: USER_B,
					type: "credit",
					amount: 0.001,
					note: "Sub-cent",
				}),
			"Amount must be greater than zero.",
		);

		expect(
			parseInput(recordPartialPaymentServiceSchema, {
				transactionId: TX_ID,
				actorUserId: USER_A,
				amount: 10.5,
				note: "   ",
			}),
		).toEqual({
			transactionId: TX_ID,
			actorUserId: USER_A,
			amount: 10.5,
			note: "Partial payment",
		});
	});
});

describe("peer schemas", () => {
	it("normalizes peer queries, targets, nicknames, invites, and distinct user pairs", () => {
		expect(parseInput(searchUsersArgsSchema, [USER_A, "  @Al_Two "])).toEqual([
			USER_A,
			"al_two",
		]);

		expectValidationError(
			() => parseInput(sendPeerRequestArgsSchema, [USER_A, "   "]),
			"Enter a @handle or user ID.",
		);
		expectValidationError(
			() => parseInput(sendPeerRequestArgsSchema, [USER_A, USER_A]),
			"You cannot connect with yourself.",
		);
		expectValidationError(
			() => parseInput(peerPairArgsSchema, [USER_A, USER_A]),
			"You cannot connect with yourself.",
		);

		expect(
			parseInput(updatePeerNicknameArgsSchema, [USER_A, USER_B, "   "]),
		).toEqual([USER_A, USER_B, null]);
		expectValidationError(
			() =>
				parseInput(updatePeerNicknameArgsSchema, [
					USER_A,
					USER_B,
					"a".repeat(81),
				]),
			"Nickname must be 80 characters or fewer.",
		);

		expect(
			parseInput(createPeerInviteArgsSchema, [
				USER_A,
				{ inviteeEmail: "  FRIEND@Example.test ", inviteeLabel: "  Cabin  " },
			]),
		).toEqual([
			USER_A,
			{
				inviteeEmail: "friend@example.test",
				inviteeLabel: "Cabin",
				expiresInDays: 7,
			},
		]);

		expectValidationError(
			() => parseInput(acceptPeerInviteArgsSchema, [USER_A, "too-short"]),
			"Invalid invite token.",
		);
	});
});

describe("contract, transaction, and user schemas", () => {
	it("applies defaults and rejects self-transfers and non-positive amounts", () => {
		expect(
			parseInput(createContractServiceSchema, {
				lenderId: USER_A,
				borrowerId: USER_B,
				title: "  Weekend cabin  ",
				principalAmount: 100,
			}),
		).toMatchObject({
			lenderId: USER_A,
			borrowerId: USER_B,
			title: "Weekend cabin",
			principalAmount: 100,
			currency: "USD",
			status: "active",
		});

		expectValidationError(
			() =>
				parseInput(createContractServiceSchema, {
					lenderId: USER_A,
					borrowerId: USER_A,
					title: "Self",
					principalAmount: 50,
				}),
			"Lender and borrower cannot be the same user.",
		);

		expectValidationError(
			() =>
				parseInput(updateContractArgsSchema, [TX_ID, { principalAmount: -5 }]),
			"Principal amount must be greater than zero.",
		);

		expect(
			parseInput(createTransactionServiceSchema, {
				fromUserId: USER_A,
				toUserId: USER_B,
				type: "credit",
				amount: 50,
			}),
		).toMatchObject({
			contractId: null,
			currency: "USD",
			note: "",
			status: "pending",
		});

		expectValidationError(
			() => parseInput(updateTransactionArgsSchema, [TX_ID, { amount: 0 }]),
			"Transaction amount must be greater than zero.",
		);

		expect(
			parseInput(createUserServiceSchema, {
				name: "  Alex  ",
				handle: "@Alex_1",
				email: " ALEX@Example.test ",
			}),
		).toEqual({
			name: "Alex",
			handle: "alex_1",
			email: "alex@example.test",
			avatarUrl: null,
		});

		expect(
			parseInput(updateUserArgsSchema, [
				USER_A,
				{ email: " NEW@Example.test ", handle: "@New_Handle" },
			]),
		).toEqual([USER_A, { email: "new@example.test", handle: "new_handle" }]);

		expect(parseInput(findUserByEmailSchema, "  ALICE@Example.test ")).toBe(
			"alice@example.test",
		);
		expect(parseInput(findUserByHandleSchema, "  @Alice ")).toBe("alice");
	});
});
