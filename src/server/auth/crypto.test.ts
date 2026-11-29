import { describe, expect, it } from "vitest";
import {
	generateSecureToken,
	hashPassword,
	sha256Hex,
	verifyPassword,
} from "./crypto.ts";

describe("WebCrypto auth primitives", () => {
	it("hashes and verifies passwords with unique random salts", async () => {
		const hashA = await hashPassword("correct horse battery staple");
		const hashB = await hashPassword("correct horse battery staple");

		expect(hashA).toMatch(/^pbkdf2_sha256\$100000\$/);
		expect(hashA).not.toBe(hashB);
		expect(await verifyPassword("correct horse battery staple", hashA)).toBe(
			true,
		);
		expect(await verifyPassword("wrong password", hashA)).toBe(false);
	});

	it("rejects malformed or tampered hashes cleanly", async () => {
		expect(await verifyPassword("secret", "")).toBe(false);
		expect(await verifyPassword("secret", "bcrypt$10$abc$def")).toBe(false);
		expect(await verifyPassword("secret", "pbkdf2_sha256$5$abc$def")).toBe(
			false,
		);
	});

	it("generates high-entropy URL-safe tokens and deterministic SHA-256 hex digests", async () => {
		const t1 = generateSecureToken();
		const t2 = generateSecureToken();
		expect(t1).not.toBe(t2);
		expect(t1).toMatch(/^[A-Za-z0-9_-]{43}$/);

		const d1 = await sha256Hex(t1);
		const d2 = await sha256Hex(t1);
		expect(d1).toBe(d2);
		expect(d1).toMatch(/^[0-9a-f]{64}$/);
	});
});
