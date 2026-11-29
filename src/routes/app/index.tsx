import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
	type LedgerHistoryEntry,
	type LedgerHistoryFilter,
	LedgerHistoryList,
	LedgerSummaryCard,
	type LedgerUpdateRequest,
	LedgerUpdateRequestCard,
	type SummaryBucket,
} from "#/components/shared";

export const Route = createFileRoute("/app/")({
	component: RouteComponent,
});

const INITIAL_PENDING_REQUESTS: LedgerUpdateRequest[] = [
	{
		id: "req-101",
		counterpartyName: "Maya Lin",
		direction: "incoming",
		type: "borrow",
		amount: 45,
		note: "Ramen & boba night",
		createdAt: "2026-11-29T10:15:00Z",
		status: "pending",
	},
	{
		id: "req-102",
		counterpartyName: "Devon Brooks",
		direction: "incoming",
		type: "repayment",
		amount: 60,
		note: "Concert tickets",
		createdAt: "2026-11-29T08:40:00Z",
		status: "pending",
	},
	{
		id: "req-103",
		counterpartyName: "Elena Cruz",
		direction: "outgoing",
		type: "credit",
		amount: 32.5,
		note: "Road trip gas split",
		createdAt: "2026-11-28T21:10:00Z",
		status: "pending",
	},
];

const INITIAL_HISTORY: LedgerHistoryEntry[] = [
	{
		id: "hist-1",
		counterpartyName: "Devon Brooks",
		type: "repayment",
		amount: 60,
		note: "Concert tickets",
		occurredAt: "2026-11-28T16:40:00Z",
		status: "settled",
	},
	{
		id: "hist-2",
		counterpartyName: "Maya Lin",
		type: "credit",
		amount: 100,
		note: "Weekend cabin split",
		occurredAt: "2026-11-26T11:20:00Z",
		status: "confirmed",
		payments: [
			{
				id: "pay-1",
				amount: 25,
				paidAt: "2026-11-27T14:00:00Z",
				note: "Coffee & pastries",
			},
			{
				id: "pay-2",
				amount: 50,
				paidAt: "2026-11-28T19:00:00Z",
				note: "Sent via transfer",
			},
		],
	},
	{
		id: "hist-3",
		counterpartyName: "Samir Patel",
		type: "borrow",
		amount: 38.5,
		note: "Pizza & drinks",
		occurredAt: "2026-11-24T19:05:00Z",
		status: "confirmed",
	},
	{
		id: "hist-4",
		counterpartyName: "Elena Cruz",
		type: "credit",
		amount: 65,
		note: "Road trip gas & snacks",
		occurredAt: "2026-11-19T08:45:00Z",
		status: "confirmed",
	},
	{
		id: "hist-5",
		counterpartyName: "Noah Kim",
		type: "borrow",
		amount: 22,
		note: "Matcha & croissants",
		occurredAt: "2026-11-17T10:15:00Z",
		status: "confirmed",
	},
];

function RouteComponent() {
	const [totalCredits, setTotalCredits] = useState(245);
	const [totalBorrowed, setTotalBorrowed] = useState(90);
	const [activeFilter, setActiveFilter] = useState<LedgerHistoryFilter>("all");
	const [pendingRequests, setPendingRequests] = useState<LedgerUpdateRequest[]>(
		INITIAL_PENDING_REQUESTS,
	);
	const [history, setHistory] = useState<LedgerHistoryEntry[]>(INITIAL_HISTORY);
	const [newlyAddedEntryId, setNewlyAddedEntryId] = useState<string | null>(
		null,
	);

	const summaryBucket: SummaryBucket =
		activeFilter === "credit" || activeFilter === "borrow"
			? activeFilter
			: "all";

	const handleApproveRequest = (requestId: string) => {
		const target = pendingRequests.find((item) => item.id === requestId);
		if (!target || target.status !== "pending") return;

		if (target.type === "credit") {
			setTotalCredits((prev) => prev + target.amount);
		} else if (target.type === "borrow") {
			setTotalBorrowed((prev) => prev + target.amount);
		} else if (target.type === "repayment") {
			setTotalBorrowed((prev) => Math.max(0, prev - target.amount));
		}

		const newEntryId = `hist-${Date.now()}`;
		setHistory((prev) => [
			{
				id: newEntryId,
				counterpartyName: target.counterpartyName,
				type: target.type,
				amount: target.amount,
				note: target.note,
				occurredAt: new Date().toISOString(),
				status: target.type === "repayment" ? "settled" : "confirmed",
			},
			...prev,
		]);
		setNewlyAddedEntryId(newEntryId);
		setActiveFilter("all");
		setPendingRequests((prev) => prev.filter((item) => item.id !== requestId));
	};

	const handleRemoveRequest = (requestId: string) => {
		setPendingRequests((prev) => prev.filter((item) => item.id !== requestId));
	};

	return (
		<div className="min-h-screen bg-[var(--desk-bg)]">
			<main className="mx-auto max-w-xl space-y-5 px-4 py-8 sm:py-10">
				<h1 className="hand-display px-1 text-4xl font-bold tracking-tight text-[var(--paper-ink)]">
					With friends
				</h1>

				{/* Current total ledger for borrow and credits */}
				<LedgerSummaryCard
					totalCredits={totalCredits}
					totalBorrowed={totalBorrowed}
					activeBucket={summaryBucket}
					onSelectBucket={(bucket) => setActiveFilter(bucket)}
				/>

				{/* Current ledger update request stack if there are any */}
				<LedgerUpdateRequestCard
					requests={pendingRequests}
					onApprove={handleApproveRequest}
					onDecline={handleRemoveRequest}
					onCancel={handleRemoveRequest}
				/>

				{/* Ledger history notebook */}
				<LedgerHistoryList
					entries={history}
					activeFilter={activeFilter}
					newlyAddedEntryId={newlyAddedEntryId}
					onFilterChange={setActiveFilter}
				/>
			</main>
		</div>
	);
}
