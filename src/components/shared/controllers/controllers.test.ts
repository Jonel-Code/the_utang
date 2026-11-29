import assert from "node:assert/strict";
import { test } from "vitest";
import type { LedgerHistoryEntry, LedgerUpdateRequest } from "../ledger.types";
import { createLedgerDeskController } from "./ledgerDesk.controller.ts";
import { createLedgerHistoryController } from "./ledgerHistory.controller.ts";
import { createLedgerSummaryController } from "./ledgerSummary.controller.ts";
import { createLedgerUpdateRequestController } from "./ledgerUpdateRequest.controller.ts";

const SAMPLE_REQUESTS: LedgerUpdateRequest[] = [
	{
		id: "req-1",
		counterpartyName: "Maya Lin",
		direction: "incoming",
		type: "borrow",
		amount: 45,
		note: "Ramen",
		createdAt: "2026-11-29T10:00:00Z",
		status: "pending",
	},
	{
		id: "req-2",
		counterpartyName: "Devon Brooks",
		direction: "outgoing",
		type: "repayment",
		amount: 20,
		note: "Tickets",
		createdAt: "2026-11-29T11:00:00Z",
		status: "pending",
	},
];

const SAMPLE_HISTORY: LedgerHistoryEntry[] = [
	{
		id: "hist-1",
		counterpartyName: "Maya Lin",
		type: "credit",
		amount: 100,
		note: "Cabin split",
		occurredAt: "2026-11-28T10:00:00Z",
		status: "confirmed",
	},
];

test("LedgerSummaryController scripts balances, bucket toggles, and configured hooks", () => {
	const buckets: string[] = [];
	let quickAdds = 0;

	const summary = createLedgerSummaryController({
		initialState: { totalCredits: 120, totalBorrowed: 40 },
		hooks: {
			onSelectBucket: (bucket) => buckets.push(bucket),
			onQuickAdd: () => {
				quickAdds += 1;
			},
		},
	});

	let notifications = 0;
	const unsubscribe = summary.subscribe(() => {
		notifications += 1;
	});

	summary.setBalances(200, 50);
	assert.equal(summary.state.totalCredits, 200);
	assert.equal(summary.state.totalBorrowed, 50);

	summary.toggleBucket("credit");
	assert.equal(summary.state.activeBucket, "credit");
	summary.toggleBucket("credit");
	assert.equal(summary.state.activeBucket, "all");
	assert.deepEqual(buckets, ["credit", "all"]);

	summary.triggerQuickAdd();
	assert.equal(quickAdds, 1);

	summary.configure({
		onQuickAdd: () => {
			quickAdds += 10;
		},
	});
	summary.triggerQuickAdd();
	assert.equal(quickAdds, 11);
	assert.ok(notifications >= 3);

	unsubscribe();
});

test("LedgerUpdateRequestController focuses slips, defers scroll until attached, and scripts commands", () => {
	const requests = createLedgerUpdateRequestController({
		initialState: { requests: SAMPLE_REQUESTS },
	});

	requests.focus("req-2", { scroll: true });
	assert.deepEqual(requests.state.highlightedRequest, {
		id: "req-2",
		nonce: 1,
	});

	// Deferred scroll fires as soon as the component attaches its root element
	let scrolledCalls = 0;
	const fakeEl = {
		scrollIntoView: () => {
			scrolledCalls += 1;
		},
	} as unknown as HTMLElement;

	requests.attachContainer(fakeEl);
	assert.equal(scrolledCalls, 1);

	// Subsequent focus scrolls immediately and increments monotonic nonce
	requests.focus("req-1", { scroll: true });
	assert.equal(scrolledCalls, 2);
	assert.deepEqual(requests.state.highlightedRequest, {
		id: "req-1",
		nonce: 2,
	});

	requests.next();
	const nextCmd = requests.state.command;
	assert.equal(nextCmd?.type, "next");
	requests.triggerAction("approve");
	const actionCmd = requests.state.command;
	assert.equal(actionCmd?.type, "action");
	if (actionCmd?.type === "action") {
		assert.equal(actionCmd.action, "approve");
	}
});

test("LedgerHistoryController manages filters, expansion, highlights, and page commands", () => {
	const filterEvents: string[] = [];
	const history = createLedgerHistoryController({
		initialState: { entries: SAMPLE_HISTORY },
		hooks: {
			onFilterChange: (f) => filterEvents.push(f),
		},
	});

	history.setFilter("borrow");
	assert.equal(history.state.activeFilter, "borrow");

	history.highlight("hist-1", { resetFilter: true });
	assert.equal(history.state.activeFilter, "all");
	assert.deepEqual(history.state.highlightedEntry, { id: "hist-1", nonce: 1 });
	assert.deepEqual(filterEvents, ["borrow", "all"]);

	history.toggleExpand("hist-1");
	assert.equal(history.state.expandedId, "hist-1");
	history.toggleExpand("hist-1");
	assert.equal(history.state.expandedId, null);

	history.goToPage(2);
	assert.equal(history.state.pageCommand?.page, 2);
});

test("LedgerDeskController coordinates summary, requests, and history outside JSX", () => {
	const jumpedIds: string[] = [];
	const desk = createLedgerDeskController({
		initialData: {
			totalCredits: 100,
			totalBorrowed: 25,
			pendingRequests: SAMPLE_REQUESTS,
			history: SAMPLE_HISTORY,
		},
		hooks: {
			onJumpToPendingRequest: (id) => jumpedIds.push(id),
		},
	});

	// Summary bucket mirrors history filter
	desk.summary.setBucket("credit");
	assert.equal(desk.history.state.activeFilter, "credit");

	// History filter mirrors summary bucket (repayment maps to "all" bucket)
	desk.history.setFilter("repayment");
	assert.equal(desk.summary.state.activeBucket, "all");

	// History pending-request hook jumps to & focuses the request slip
	desk.history.getHooks().onSelectPendingRequest?.("req-2");
	assert.deepEqual(jumpedIds, ["req-2"]);
	assert.equal(desk.requests.state.highlightedRequest?.id, "req-2");

	// Reset clears transient state across all three controllers
	desk.history.expand("hist-1");
	desk.reset();
	assert.equal(desk.summary.state.activeBucket, "all");
	assert.equal(desk.history.state.activeFilter, "all");
	assert.equal(desk.history.state.expandedId, null);
	assert.equal(desk.history.state.highlightedEntry, null);
	assert.equal(desk.requests.state.highlightedRequest, null);
});
