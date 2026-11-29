import {
	type Browser,
	type BrowserContext,
	type BrowserContextOptions,
	test as base,
	expect,
	type Page,
} from "@playwright/test";
import {
	type CreatedTestUser,
	type CreateTestUserOptions,
	connectTestPeers,
	createTestUser,
	migrateTestDb,
	resetTestDb,
} from "../helpers/db.ts";
import { AuthRobot } from "./robots/AuthRobot.ts";
import { LedgerRobot } from "./robots/LedgerRobot.ts";
import { PeersRobot } from "./robots/PeersRobot.ts";

export interface UserSessionHandle {
	context: BrowserContext;
	page: Page;
	auth: AuthRobot;
	peers: PeersRobot;
	ledger: LedgerRobot;
	close: () => Promise<void>;
}

export interface PeerBorrowFixtures {
	/** Resets the isolated test database cleanly before every test. */
	cleanDb: undefined;
	/** Spawns an isolated BrowserContext + robots (inheriting desktop/mobile viewport). */
	createUserContext: (
		options?: BrowserContextOptions,
	) => Promise<UserSessionHandle>;
	/** Convenience isolated BrowserContext for Alice. */
	alice: UserSessionHandle;
	/** Convenience isolated BrowserContext for Bob. */
	bob: UserSessionHandle;
	/** Inserts a real user with hashed password directly into the test DB. */
	seedUser: (options?: CreateTestUserOptions) => Promise<CreatedTestUser>;
	/** Connects two seeded test users directly in the test DB. */
	connectPeers: typeof connectTestPeers;
}

async function buildUserHandle(
	browser: Browser,
	contextOptions: BrowserContextOptions,
): Promise<UserSessionHandle> {
	const context = await browser.newContext({
		...contextOptions,
		reducedMotion: "reduce",
	});
	const page = await context.newPage();
	return {
		context,
		page,
		auth: new AuthRobot(page),
		peers: new PeersRobot(page),
		ledger: new LedgerRobot(page),
		close: () => context.close(),
	};
}

export const test = base.extend<PeerBorrowFixtures>({
	cleanDb: [
		async ({ browser: _browser }, use) => {
			await migrateTestDb();
			await resetTestDb();
			await use(undefined);
		},
		{ auto: true },
	],

	createUserContext: async ({ browser, contextOptions }, use) => {
		const opened: BrowserContext[] = [];
		const factory = async (
			overrides?: BrowserContextOptions,
		): Promise<UserSessionHandle> => {
			const handle = await buildUserHandle(browser, {
				...contextOptions,
				...overrides,
			});
			opened.push(handle.context);
			return handle;
		};
		await use(factory);
		for (const ctx of opened) {
			await ctx.close().catch(() => {});
		}
	},

	alice: async ({ createUserContext }, use) => {
		const handle = await createUserContext();
		await use(handle);
	},

	bob: async ({ createUserContext }, use) => {
		const handle = await createUserContext();
		await use(handle);
	},

	seedUser: async ({ cleanDb: _cleanDb }, use) => {
		await use(createTestUser);
	},

	connectPeers: async ({ cleanDb: _cleanDb }, use) => {
		await use(connectTestPeers);
	},
});

export { expect };
