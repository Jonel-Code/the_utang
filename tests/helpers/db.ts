import "dotenv/config";
import path from "node:path";
import { neon, neonConfig } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";
import { type Database, setDb } from "#/db.ts";
import { PeerConnection, Session, User } from "#/models/index.ts";
import * as schema from "#/orm/schema.ts";
import { SESSION_TTL_MS } from "#/server/auth/cookies.ts";
import {
	generateSecureToken,
	hashPassword,
	sha256Hex,
} from "#/server/auth/crypto.ts";
import { canonicalPair } from "#/server/services/peer.helpers.ts";

let cachedTestDb: Database | undefined;
let cachedUrl: string | undefined;
let migrationPromise: Promise<void> | undefined;
let userSequence = 0;

/**
 * Resolves the database URL strictly for automated tests.
 * Refuses to use `DATABASE_URL` unless `ALLOW_DEFAULT_DB_FOR_TESTS=1` is set explicitly.
 */
export function resolveTestDatabaseUrl(): string {
	const testUrl = process.env.TEST_DATABASE_URL?.trim();
	if (testUrl) {
		return testUrl;
	}

	if (
		process.env.ALLOW_DEFAULT_DB_FOR_TESTS === "1" &&
		process.env.DATABASE_URL?.trim()
	) {
		return process.env.DATABASE_URL.trim();
	}

	throw new Error(
		[
			"TEST_DATABASE_URL is not configured.",
			"Refusing to run destructive test resets against the default DATABASE_URL.",
			"Either:",
			"  1. Set TEST_DATABASE_URL to a dedicated Neon test branch or test Postgres instance,",
			"  2. Start local test Postgres with `docker compose -f docker-compose.test.yml up -d`, or",
			"  3. Explicitly opt in with `ALLOW_DEFAULT_DB_FOR_TESTS=1` when using an isolated dev DB.",
		].join("\n"),
	);
}

/**
 * Returns the active Drizzle database bound to the isolated test DB and wires `setDb()`.
 */
export function getTestDb(): Database {
	const url = resolveTestDatabaseUrl();

	if (cachedTestDb && cachedUrl === url) {
		setDb(cachedTestDb);
		return cachedTestDb;
	}

	if (process.env.NEON_FETCH_ENDPOINT?.trim()) {
		neonConfig.fetchEndpoint = process.env.NEON_FETCH_ENDPOINT.trim();
	}

	// Ensure `src/db.ts` also sees the test database URL if anything calls `getClient()` directly.
	process.env.DATABASE_URL = url;

	const client = neon(url);
	const db = drizzle({ client, schema });
	setDb(db);
	cachedTestDb = db;
	cachedUrl = url;
	return db;
}

/**
 * Runs Drizzle SQL migrations from `db/migrations` once per test process.
 */
export async function migrateTestDb(): Promise<void> {
	const db = getTestDb();
	if (!migrationPromise) {
		const migrationsFolder = path.resolve(process.cwd(), "db/migrations");
		migrationPromise = migrate(db, { migrationsFolder }).catch((error) => {
			migrationPromise = undefined;
			throw error;
		});
	}
	await migrationPromise;
}

/**
 * Truncates all application tables in dependency-safe order so each test starts clean.
 */
export async function resetTestDb(): Promise<void> {
	const db = getTestDb();
	const candidateTables = [
		"transactions",
		"contracts",
		"peer_invites",
		"peer_connections",
		"sessions",
		"users",
	] as const;

	const existingResult = await db.execute(
		sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('transactions', 'contracts', 'peer_invites', 'peer_connections', 'sessions', 'users')`,
	);
	const existingSet = new Set(
		(existingResult.rows as Array<{ table_name?: string }>)
			.map((row) => row.table_name)
			.filter((name): name is string => typeof name === "string"),
	);

	const tablesToTruncate = candidateTables.filter((name) =>
		existingSet.has(name),
	);
	if (tablesToTruncate.length === 0) {
		return;
	}

	const quotedList = tablesToTruncate.map((name) => `"${name}"`).join(", ");
	await db.execute(
		sql.raw(`TRUNCATE TABLE ${quotedList} RESTART IDENTITY CASCADE`),
	);
}

/**
 * Resets cached test DB handle (optional cleanup in `afterAll`).
 */
export function teardownTestDb(): void {
	cachedTestDb = undefined;
	cachedUrl = undefined;
	setDb(undefined);
}

export interface CreateTestUserOptions {
	name?: string;
	handle?: string;
	email?: string;
	password?: string;
	emailVerified?: boolean;
	avatarUrl?: string | null;
}

export interface CreatedTestUser {
	id: string;
	name: string;
	handle: string;
	email: string;
	password: string;
	avatarUrl: string | null;
	emailVerified: boolean;
}

/**
 * Inserts a real user with a valid PBKDF2 password hash into the test database.
 */
export async function createTestUser(
	options: CreateTestUserOptions = {},
): Promise<CreatedTestUser> {
	getTestDb();
	userSequence += 1;
	const suffix = `${Date.now().toString(36)}${userSequence}`;
	const handle = (options.handle ?? `user_${suffix}`)
		.trim()
		.replace(/^@+/, "")
		.toLowerCase();
	const name = options.name?.trim() || `Test User ${userSequence}`;
	const email = (options.email ?? `${handle}@example.test`)
		.trim()
		.toLowerCase();
	const password = options.password ?? "TestPass123!";
	const passwordHash = await hashPassword(password);

	const created = await User.create({
		name,
		handle,
		email,
		emailVerified: options.emailVerified ?? false,
		passwordHash,
		avatarUrl: options.avatarUrl ?? null,
	});

	return {
		id: created.id,
		name: created.name,
		handle: created.handle,
		email: created.email,
		password,
		avatarUrl: created.avatarUrl,
		emailVerified: created.emailVerified,
	};
}

/**
 * Creates a real persisted session row for a test user and returns the raw cookie token.
 */
export async function createTestSession(
	userId: string,
	options: { expiresAt?: Date; userAgent?: string | null } = {},
): Promise<{ sessionId: string; sessionToken: string; expiresAt: Date }> {
	getTestDb();
	const sessionToken = generateSecureToken(32);
	const tokenHash = await sha256Hex(sessionToken);
	const expiresAt = options.expiresAt ?? new Date(Date.now() + SESSION_TTL_MS);

	const session = await Session.create({
		userId,
		tokenHash,
		expiresAt,
		userAgent: options.userAgent ?? "peer-borrow-test-harness",
		ipAddress: "127.0.0.1",
	});

	return {
		sessionId: session.id,
		sessionToken,
		expiresAt,
	};
}

/**
 * Creates or updates a canonical `peer_connections` row between two test users.
 * Defaults to `status = "accepted"` so ledger tests can immediately transact between peers.
 */
export async function connectTestPeers(
	userAId: string,
	userBId: string,
	options: {
		status?: "pending" | "accepted" | "declined" | "blocked";
		requestedById?: string;
		blockedById?: string | null;
	} = {},
): Promise<PeerConnection> {
	getTestDb();
	const { userLowId, userHighId } = canonicalPair(userAId, userBId);
	const status = options.status ?? "accepted";
	const requestedById = options.requestedById ?? userAId;
	const blockedById =
		status === "blocked" ? (options.blockedById ?? userAId) : null;

	const existing = await PeerConnection.findForPair(userLowId, userHighId);
	if (existing) {
		return existing.update({
			requestedById,
			status,
			blockedById,
		});
	}

	return PeerConnection.create({
		userLowId,
		userHighId,
		requestedById,
		status,
		blockedById,
	});
}
