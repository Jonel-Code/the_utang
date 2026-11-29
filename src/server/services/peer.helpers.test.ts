import { describe, expect, it } from "vitest";
import { ServiceError } from "../errors.ts";
import {
	assertInviteAcceptable,
	canonicalPair,
	computeEffectiveInviteStatus,
	escapeLikePattern,
	getPeerNicknameForViewer,
	otherUserIdInPair,
	resolvePeerSearchRelationship,
	resolveSendRequestTransition,
} from "./peer.helpers.ts";

const USER_A = "00000000-0000-4000-8000-000000000001";
const USER_B = "00000000-0000-4000-8000-000000000002";

function expectServiceError(
	fn: () => unknown,
	code: ServiceError["code"],
	status: number,
) {
	try {
		fn();
		expect.unreachable(`Expected ServiceError(${code})`);
	} catch (err) {
		expect(err).toBeInstanceOf(ServiceError);
		const serviceErr = err as ServiceError;
		expect(serviceErr.code).toBe(code);
		expect(serviceErr.status).toBe(status);
	}
}

describe("canonicalPair", () => {
	it("orders any two distinct IDs deterministically regardless of argument order", () => {
		expect(canonicalPair(USER_A, USER_B)).toEqual({
			userLowId: USER_A,
			userHighId: USER_B,
		});
		expect(canonicalPair(USER_B, USER_A)).toEqual({
			userLowId: USER_A,
			userHighId: USER_B,
		});
	});

	it("rejects self-pairs and empty IDs with VALIDATION (400)", () => {
		expectServiceError(() => canonicalPair(USER_A, USER_A), "VALIDATION", 400);
		expectServiceError(() => canonicalPair("", USER_B), "VALIDATION", 400);
	});
});

describe("pair viewer helpers", () => {
	const pair = {
		userLowId: USER_A,
		userHighId: USER_B,
		nicknameByLow: "Bob from work",
		nicknameByHigh: "Ally",
	};

	it("resolves the other user ID and viewer-specific nickname", () => {
		expect(otherUserIdInPair(pair, USER_A)).toBe(USER_B);
		expect(otherUserIdInPair(pair, USER_B)).toBe(USER_A);
		expect(getPeerNicknameForViewer(pair, USER_A)).toBe("Bob from work");
		expect(getPeerNicknameForViewer(pair, USER_B)).toBe("Ally");
	});
});

describe("resolveSendRequestTransition", () => {
	it("creates pending when no connection exists", () => {
		expect(resolveSendRequestTransition(null, USER_A)).toBe("create_pending");
	});

	it("auto-accepts when a reverse pending request exists from the target", () => {
		expect(
			resolveSendRequestTransition(
				{ status: "pending", requestedById: USER_B },
				USER_A,
			),
		).toBe("auto_accept");
	});

	it("re-opens a previously declined connection as pending", () => {
		expect(
			resolveSendRequestTransition(
				{ status: "declined", requestedById: USER_B },
				USER_A,
			),
		).toBe("reopen_pending");
	});

	it("rejects duplicate outgoing pending requests with CONFLICT (409)", () => {
		expectServiceError(
			() =>
				resolveSendRequestTransition(
					{ status: "pending", requestedById: USER_A },
					USER_A,
				),
			"CONFLICT",
			409,
		);
	});

	it("rejects already accepted connections with CONFLICT (409)", () => {
		expectServiceError(
			() =>
				resolveSendRequestTransition(
					{ status: "accepted", requestedById: USER_B },
					USER_A,
				),
			"CONFLICT",
			409,
		);
	});

	it("rejects blocked connections with FORBIDDEN (403)", () => {
		expectServiceError(
			() =>
				resolveSendRequestTransition(
					{ status: "blocked", requestedById: USER_B },
					USER_A,
				),
			"FORBIDDEN",
			403,
		);
	});
});

describe("resolvePeerSearchRelationship", () => {
	it("maps connection states to search annotations and hides blocked pairs", () => {
		expect(resolvePeerSearchRelationship(null, USER_A)).toBe("none");
		expect(
			resolvePeerSearchRelationship(
				{ status: "declined", requestedById: USER_A },
				USER_A,
			),
		).toBe("none");
		expect(
			resolvePeerSearchRelationship(
				{ status: "pending", requestedById: USER_A },
				USER_A,
			),
		).toBe("pending_out");
		expect(
			resolvePeerSearchRelationship(
				{ status: "pending", requestedById: USER_B },
				USER_A,
			),
		).toBe("pending_in");
		expect(
			resolvePeerSearchRelationship(
				{ status: "accepted", requestedById: USER_B },
				USER_A,
			),
		).toBe("accepted");
		expect(
			resolvePeerSearchRelationship(
				{ status: "blocked", requestedById: USER_B },
				USER_A,
			),
		).toBeNull();
	});
});

describe("invite lifecycle helpers", () => {
	const NOW = Date.parse("2026-11-29T12:00:00.000Z");
	const FUTURE = new Date(NOW + 60_000);
	const PAST = new Date(NOW - 60_000);

	it("computes effective status and expiry accurately", () => {
		expect(computeEffectiveInviteStatus("pending", FUTURE, NOW)).toEqual({
			status: "pending",
			expired: false,
			canAccept: true,
		});
		expect(computeEffectiveInviteStatus("pending", PAST, NOW)).toEqual({
			status: "expired",
			expired: true,
			canAccept: false,
		});
		expect(computeEffectiveInviteStatus("accepted", FUTURE, NOW)).toEqual({
			status: "accepted",
			expired: false,
			canAccept: false,
		});
		expect(computeEffectiveInviteStatus("revoked", FUTURE, NOW)).toEqual({
			status: "revoked",
			expired: false,
			canAccept: false,
		});
	});

	it("allows another user to accept a valid pending invite and rejects invalid cases", () => {
		expect(() =>
			assertInviteAcceptable(
				{ inviterId: USER_A, status: "pending", expiresAt: FUTURE },
				USER_B,
				NOW,
			),
		).not.toThrow();

		expectServiceError(
			() =>
				assertInviteAcceptable(
					{ inviterId: USER_A, status: "pending", expiresAt: FUTURE },
					USER_A,
					NOW,
				),
			"VALIDATION",
			400,
		);

		expectServiceError(
			() =>
				assertInviteAcceptable(
					{ inviterId: USER_A, status: "revoked", expiresAt: FUTURE },
					USER_B,
					NOW,
				),
			"GONE",
			410,
		);

		expectServiceError(
			() =>
				assertInviteAcceptable(
					{ inviterId: USER_A, status: "accepted", expiresAt: FUTURE },
					USER_B,
					NOW,
				),
			"GONE",
			410,
		);

		expectServiceError(
			() =>
				assertInviteAcceptable(
					{ inviterId: USER_A, status: "pending", expiresAt: PAST },
					USER_B,
					NOW,
				),
			"GONE",
			410,
		);
	});
});

describe("escapeLikePattern", () => {
	it("escapes SQL LIKE wildcards and backslashes", () => {
		expect(escapeLikePattern("al_ex%\\")).toBe("al\\_ex\\%\\\\");
	});
});
