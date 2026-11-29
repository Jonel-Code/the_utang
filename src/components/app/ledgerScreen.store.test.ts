import assert from "node:assert/strict";
import { test } from "vitest";
import type { LedgerOverviewData } from "../../server/services/ledger.service.ts";
import { shallowEqual } from "../shared/controllers/createStore.ts";
import type { LedgerScreenGateway } from "./ledgerScreen.gateway.ts";
import { createLedgerScreenStore } from "./ledgerScreen.store.ts";

const USER_ALEX = {
	id: "u-alex",
	name: "Alex",
	handle: "alex",
	email: "alex@peerborrow.local",
	avatarUrl: null,
};

const USER_MAYA = {
	id: "u-maya",
	name: "Maya",
	handle: "maya",
	email: "maya@peerborrow.local",
	avatarUrl: null,
};

function makeOverview(
	overrides: Partial<LedgerOverviewData> = {},
): LedgerOverviewData {
	return {
		activeUser: USER_ALEX,
		users: [USER_ALEX, USER_MAYA],
		totalCredits: 200,
		totalBorrowed: 0,
		netBalance: 200,
		pendingRequests: [
			{
				id: "req-1",
				counterpartyName: "Maya",
				direction: "incoming",
				type: "borrow",
				amount: 100,
				note: "Dinner",
				createdAt: "2026-11-29T10:00:00Z",
				status: "pending",
			},
		],
		history: [
			{
				id: "tx-1",
				counterpartyName: "Maya",
				type: "credit",
				amount: 200,
				note: "Rent split",
				occurredAt: "2026-11-28T10:00:00Z",
				status: "confirmed",
			},
		],
		openLoans: [],
		...overrides,
	};
}

function createFakeGateway(
	overrides: Partial<LedgerScreenGateway> = {},
): LedgerScreenGateway {
	const base = makeOverview();
	return {
		getOverview: async () => base,
		approveRequest: async () => ({ overview: base }),
		declineRequest: async () => ({ overview: base }),
		cancelRequest: async () => ({ overview: base }),
		createRequest: async () => ({
			overview: base,
			transaction: { id: "req-new" },
		}),
		createUser: async (input) => ({ name: input.name, handle: input.handle }),
		recordPartialPayment: async () => ({
			overview: base,
			mode: "settled",
			highlightEntryId: "tx-1",
		}),
		...overrides,
	};
}

test("shallowEqual compares primitives, shallow objects, and arrays accurately", () => {
	assert.equal(shallowEqual({ a: 1, b: "x" }, { a: 1, b: "x" }), true);
	assert.equal(shallowEqual({ a: 1, b: "x" }, { a: 1, b: "y" }), false);
	assert.equal(shallowEqual([1, 2], [1, 2]), true);
	assert.equal(shallowEqual([1, 2], [1, 3]), false);
});

test("LedgerScreenStore coordinates two-phase approve, consolidation toast, and desk sync", async () => {
	const initial = makeOverview();
	const consolidated = makeOverview({
		totalCredits: 100,
		pendingRequests: [],
	});

	const screen = createLedgerScreenStore({
		initialOverview: initial,
		gateway: createFakeGateway({
			approveRequest: async () => ({
				overview: consolidated,
				highlightEntryId: "tx-1",
				consolidatedAmount: 100,
			}),
		}),
	});

	const hooks = screen.desk.requests.getHooks();
	const ok = await hooks.onActionSubmit?.("approve", "req-1");
	assert.equal(ok, true);
	// Overview stays buffered until animation completes (phase 3)
	assert.equal(screen.state.overview.totalCredits, 200);
	assert.equal(screen.state.activeNetworkLabel, null);

	hooks.onApprove?.("req-1");
	assert.equal(screen.state.overview.totalCredits, 100);
	assert.equal(screen.desk.summary.state.totalCredits, 100);
	assert.equal(screen.desk.history.state.highlightedEntry?.id, "tx-1");
	assert.equal(screen.state.toast?.kind, "ok");
	assert.match(screen.state.toast?.message ?? "", /\$100 consolidated/);

	screen.dispose();
});

test("LedgerScreenStore surfaces errors cleanly without mutating overview", async () => {
	const screen = createLedgerScreenStore({
		initialOverview: makeOverview(),
		gateway: createFakeGateway({
			declineRequest: async () => {
				throw new Error("Server unreachable");
			},
		}),
	});

	const ok = await screen.desk.requests
		.getHooks()
		.onActionSubmit?.("decline", "req-1");
	assert.equal(ok, false);
	assert.equal(screen.state.activeNetworkLabel, null);
	assert.deepEqual(screen.state.toast, {
		kind: "error",
		message: "Server unreachable",
	});

	screen.dispose();
});

test("LedgerScreenStore enforces mutually exclusive dialogs and closes modal on pending jump", () => {
	const initial = makeOverview();
	const screen = createLedgerScreenStore({
		initialOverview: initial,
		gateway: createFakeGateway(),
	});

	const getDialogKind = () => screen.state.activeDialog.kind;

	screen.desk.summary.triggerQuickAdd();
	assert.equal(getDialogKind(), "new-entry");

	screen.openAddFriend();
	assert.equal(getDialogKind(), "add-friend");

	screen.desk.history.getHooks().onRecordPayment?.(initial.history[0]);
	assert.equal(getDialogKind(), "entry-detail");

	// Clicking a pending payment jumps to request slip and automatically closes the modal
	screen.desk.jumpToPendingRequest("req-1");
	assert.equal(getDialogKind(), "none");
	assert.equal(screen.desk.requests.state.highlightedRequest?.id, "req-1");

	screen.dispose();
});

test("LedgerScreenStore switches users and syncs fresh loader payloads cleanly", () => {
	const navigated: string[] = [];
	const initial = makeOverview();
	const mayaOverview = makeOverview({
		activeUser: USER_MAYA,
		totalCredits: 0,
		totalBorrowed: 200,
	});

	const screen = createLedgerScreenStore({
		initialOverview: initial,
		gateway: createFakeGateway(),
		onNavigateUser: (id) => navigated.push(id),
	});

	screen.openNewEntry();
	screen.desk.setFilter("credit");
	screen.switchUser("u-maya");
	assert.deepEqual(navigated, ["u-maya"]);
	assert.equal(screen.state.activeDialog.kind, "none");
	assert.equal(screen.desk.history.state.activeFilter, "all");

	screen.syncFromLoader(mayaOverview);
	assert.equal(screen.state.overview.activeUser.id, "u-maya");
	assert.equal(screen.desk.summary.state.totalBorrowed, 200);

	screen.dispose();
});
