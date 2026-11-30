const PBKDF2_SCHEME = "pbkdf2_sha256";
/** Cloudflare Workers WebCrypto caps PBKDF2 iterations at 100,000. */
const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTE_LENGTH = 16;
const DERIVED_KEY_BYTES = 32;

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (let i = 0; i < bytes.length; i += 1) {
		binary += String.fromCharCode(bytes[i]);
	}
	return btoa(binary)
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
	const normalized = str.replace(/-/g, "+").replace(/_/g, "/");
	const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
	const binary = atob(padded);
	const out = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i += 1) {
		out[i] = binary.charCodeAt(i);
	}
	return out;
}

function toHex(bytes: Uint8Array): string {
	let hex = "";
	for (let i = 0; i < bytes.length; i += 1) {
		hex += bytes[i].toString(16).padStart(2, "0");
	}
	return hex;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i += 1) {
		diff |= a[i] ^ b[i];
	}
	return diff === 0;
}

async function derivePbkdf2(
	password: string,
	salt: Uint8Array,
	iterations: number,
): Promise<Uint8Array> {
	const keyMaterial = await crypto.subtle.importKey(
		"raw",
		encoder.encode(password),
		"PBKDF2",
		false,
		["deriveBits"],
	);
	const bits = await crypto.subtle.deriveBits(
		{
			name: "PBKDF2",
			hash: "SHA-256",
			salt: salt as BufferSource,
			iterations,
		},
		keyMaterial,
		DERIVED_KEY_BYTES * 8,
	);
	return new Uint8Array(bits);
}

/**
 * Hashes a password with WebCrypto PBKDF2-SHA256 + 16-byte CSPRNG salt.
 * Compatible with Cloudflare Workers and Node 22+ without native addons.
 */
export async function hashPassword(password: string): Promise<string> {
	const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTE_LENGTH));
	const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS);
	return `${PBKDF2_SCHEME}$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(derived)}`;
}

/**
 * Verifies a password against a stored PBKDF2 hash in constant time.
 */
export async function verifyPassword(
	password: string,
	storedHash: string,
): Promise<boolean> {
	const parts = storedHash.split("$");
	if (parts.length !== 4) return false;
	const [scheme, iterText, saltB64, hashB64] = parts;
	if (scheme !== PBKDF2_SCHEME) return false;

	const iterations = Number.parseInt(iterText, 10);
	if (
		!Number.isFinite(iterations) ||
		iterations < 10_000 ||
		iterations > 500_000
	) {
		return false;
	}

	try {
		const salt = fromBase64Url(saltB64);
		const expected = fromBase64Url(hashB64);
		const actual = await derivePbkdf2(password, salt, iterations);
		return constantTimeEqual(actual, expected);
	} catch {
		return false;
	}
}

/** Generates a URL-safe cryptographically random token (default 256 bits). */
export function generateSecureToken(byteLength = 32): string {
	const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
	return toBase64Url(bytes);
}

/** Computes a lowercase hex SHA-256 digest (64 chars) for safe DB token storage. */
export async function sha256Hex(value: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
	return toHex(new Uint8Array(digest));
}

/** Computes a base64url SHA-256 digest (used for OAuth 2.0 PKCE S256 challenges). */
export async function sha256Base64Url(value: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
	return toBase64Url(new Uint8Array(digest));
}

/** Compares two UTF-8 strings in constant time (when lengths match). */
export function constantTimeEqualStrings(a: string, b: string): boolean {
	return constantTimeEqual(encoder.encode(a), encoder.encode(b));
}
