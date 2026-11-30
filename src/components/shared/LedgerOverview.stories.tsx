import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useMemo, useState } from "react";
import {
	type LedgerHistoryFilter,
	LedgerHistoryList,
} from "./LedgerHistoryList";
import {
	LedgerPeersCard,
	type LedgerPeersPresentation,
} from "./LedgerPeersCard";
import { LedgerSummaryCard, type SummaryBucket } from "./LedgerSummaryCard";
import { LedgerUpdateRequestCard } from "./LedgerUpdateRequestCard";
import type {
	LedgerBlockedPeer,
	LedgerGeneratedInvite,
	LedgerHistoryEntry,
	LedgerPeer,
	LedgerPeerInvite,
	LedgerPeerRequest,
	LedgerPeerSearchResult,
	LedgerUpdateRequest,
} from "./ledger.types";

interface LedgerOverviewProps {
	currency?: string;
	locale?: string;
	peersPresentation?: LedgerPeersPresentation;
}

const INITIAL_PEERS: LedgerPeer[] = [
	{
		id: "peer-maya",
		connectionId: "conn-maya",
		name: "Maya Lin",
		handle: "maya",
		displayName: "Maya Lin",
		nickname: null,
		netBalance: 25,
		totalCredits: 100,
		totalBorrowed: 75,
		openTabCount: 2,
	},
	{
		id: "peer-elena",
		connectionId: "conn-elena",
		name: "Elena Cruz",
		handle: "elena",
		displayName: "Elena Cruz",
		nickname: null,
		netBalance: 65,
		totalCredits: 65,
		totalBorrowed: 0,
		openTabCount: 1,
	},
	{
		id: "peer-samir",
		connectionId: "conn-samir",
		name: "Samir Patel",
		handle: "samir",
		displayName: "Samir Patel",
		nickname: null,
		netBalance: -38.5,
		totalCredits: 0,
		totalBorrowed: 38.5,
		openTabCount: 1,
	},
	{
		id: "peer-devon",
		connectionId: "conn-devon",
		name: "Devon Brooks",
		handle: "devon",
		displayName: "Devon Brooks",
		nickname: null,
		netBalance: 0,
		totalCredits: 60,
		totalBorrowed: 60,
		openTabCount: 0,
	},
	{
		id: "peer-noah",
		connectionId: "conn-noah",
		name: "Noah Kim",
		handle: "noah",
		displayName: "Noah Kim",
		nickname: null,
		netBalance: -22,
		totalCredits: 0,
		totalBorrowed: 22,
		openTabCount: 1,
	},
	{
		id: "peer-chloe",
		connectionId: "conn-chloe",
		name: "Chloe Park",
		handle: "chloe",
		displayName: "Chloe Park",
		nickname: null,
		netBalance: 0,
		totalCredits: 45,
		totalBorrowed: 45,
		openTabCount: 0,
	},
];

const INITIAL_INCOMING_PEER_REQUESTS: LedgerPeerRequest[] = [
	{
		connectionId: "peer-req-1",
		peerId: "peer-kai",
		name: "Kai Watanabe",
		handle: "kaiw",
		direction: "incoming",
		createdAt: "2026-11-29T09:30:00Z",
	},
];

const INITIAL_OUTGOING_PEER_REQUESTS: LedgerPeerRequest[] = [
	{
		connectionId: "peer-req-2",
		peerId: "peer-jules",
		name: "Jules Moreau",
		handle: "julesm",
		direction: "outgoing",
		createdAt: "2026-11-28T18:10:00Z",
	},
];

const INITIAL_PEER_INVITES: LedgerPeerInvite[] = [
	{
		id: "inv-1",
		inviteeLabel: "Roommate Alex",
		expiresAt: "2026-12-06T23:59:00Z",
		status: "pending",
		expired: false,
	},
];

const DIRECTORY_USERS = [
	{ id: "peer-alex", name: "Alex Rivera", handle: "alexr" },
	{ id: "peer-jordan", name: "Jordan Blake", handle: "jordanb" },
	{ id: "peer-kai", name: "Kai Watanabe", handle: "kaiw" },
	{ id: "peer-jules", name: "Jules Moreau", handle: "julesm" },
];

const INITIAL_REQUESTS: LedgerUpdateRequest[] = [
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
	{
		id: "hist-6",
		counterpartyName: "Chloe Park",
		type: "repayment",
		amount: 45,
		note: "Board game night snacks",
		occurredAt: "2026-11-15T21:00:00Z",
		status: "settled",
	},
];

function InteractiveLedgerOverview({
	currency = "USD",
	locale = "en-US",
	peersPresentation = "sheet",
}: LedgerOverviewProps) {
	const [totalCredits, setTotalCredits] = useState(245);
	const [totalBorrowed, setTotalBorrowed] = useState(90);
	const [activeFilter, setActiveFilter] = useState<LedgerHistoryFilter>("all");
	const [requests, setRequests] =
		useState<LedgerUpdateRequest[]>(INITIAL_REQUESTS);
	const [history, setHistory] = useState<LedgerHistoryEntry[]>(INITIAL_HISTORY);
	const [newlyAddedEntryId, setNewlyAddedEntryId] = useState<string | null>(
		null,
	);

	// Peer state all living on the same main desk screen
	const [peers, setPeers] = useState<LedgerPeer[]>(INITIAL_PEERS);
	const [incomingPeers, setIncomingPeers] = useState<LedgerPeerRequest[]>(
		INITIAL_INCOMING_PEER_REQUESTS,
	);
	const [outgoingPeers, setOutgoingPeers] = useState<LedgerPeerRequest[]>(
		INITIAL_OUTGOING_PEER_REQUESTS,
	);
	const [peerInvites, setPeerInvites] =
		useState<LedgerPeerInvite[]>(INITIAL_PEER_INVITES);
	const [blockedPeers, setBlockedPeers] = useState<LedgerBlockedPeer[]>([]);
	const [selectedPeerId, setSelectedPeerId] = useState<string | null>(null);
	const [peerSearch, setPeerSearch] = useState("");
	const [latestInvite, setLatestInvite] =
		useState<LedgerGeneratedInvite | null>(null);
	const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

	const selectedPeer = useMemo(
		() => peers.find((peer) => peer.id === selectedPeerId) ?? null,
		[peers, selectedPeerId],
	);

	const visibleHistory = useMemo(() => {
		if (!selectedPeer) return history;
		return history.filter(
			(entry) =>
				entry.counterpartyName.toLowerCase() ===
					selectedPeer.name.toLowerCase() ||
				entry.counterpartyName.toLowerCase() ===
					selectedPeer.displayName.toLowerCase(),
		);
	}, [history, selectedPeer]);

	const peerSearchResults = useMemo<LedgerPeerSearchResult[]>(() => {
		const cleaned = peerSearch.trim().replace(/^@+/, "").toLowerCase();
		if (cleaned.length < 2) return [];
		return DIRECTORY_USERS.filter(
			(u) =>
				u.handle.toLowerCase().includes(cleaned) ||
				u.name.toLowerCase().includes(cleaned),
		).map((u) => {
			if (peers.some((p) => p.id === u.id)) {
				return { ...u, relationship: "accepted", connectionId: null };
			}
			const inReq = incomingPeers.find((r) => r.peerId === u.id);
			if (inReq) {
				return {
					...u,
					relationship: "pending_in",
					connectionId: inReq.connectionId,
				};
			}
			const outReq = outgoingPeers.find((r) => r.peerId === u.id);
			if (outReq) {
				return {
					...u,
					relationship: "pending_out",
					connectionId: outReq.connectionId,
				};
			}
			return { ...u, relationship: "none", connectionId: null };
		});
	}, [peerSearch, peers, incomingPeers, outgoingPeers]);

	const summaryBucket: SummaryBucket =
		activeFilter === "credit" || activeFilter === "borrow"
			? activeFilter
			: "all";

	const handleApprove = (requestId: string) => {
		const target = requests.find((item) => item.id === requestId);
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
		setSelectedPeerId(null);
		setRequests((prev) => prev.filter((item) => item.id !== requestId));
	};

	const handleRemoveRequest = (requestId: string) => {
		setRequests((prev) => prev.filter((item) => item.id !== requestId));
	};

	const handleAcceptPeer = (connectionId: string) => {
		const req = incomingPeers.find((r) => r.connectionId === connectionId);
		if (!req) return;
		setIncomingPeers((prev) =>
			prev.filter((r) => r.connectionId !== connectionId),
		);
		setPeers((prev) => [
			{
				id: req.peerId,
				connectionId: req.connectionId,
				name: req.name,
				handle: req.handle,
				displayName: req.name,
				nickname: null,
				netBalance: 0,
				totalCredits: 0,
				totalBorrowed: 0,
				openTabCount: 0,
			},
			...prev,
		]);
	};

	return (
		<div className="mx-auto max-w-xl space-y-5 px-4 py-6">
			<LedgerSummaryCard
				totalCredits={totalCredits}
				totalBorrowed={totalBorrowed}
				currency={currency}
				locale={locale}
				activeBucket={summaryBucket}
				onSelectBucket={(bucket) => setActiveFilter(bucket)}
			/>

			<LedgerUpdateRequestCard
				requests={requests}
				currency={currency}
				locale={locale}
				onApprove={handleApprove}
				onDecline={handleRemoveRequest}
				onCancel={handleRemoveRequest}
			/>

			<div className="space-y-3">
				<LedgerPeersCard
					peers={peers}
					incomingRequests={incomingPeers}
					outgoingRequests={outgoingPeers}
					activeInvites={peerInvites}
					blockedPeers={blockedPeers}
					currency={currency}
					locale={locale}
					presentation={peersPresentation}
					selectedPeerId={selectedPeerId}
					searchQuery={peerSearch}
					searchResults={peerSearchResults}
					latestInvite={latestInvite}
					copiedInviteId={copiedInviteId}
					onSelectPeer={(peer) => setSelectedPeerId(peer?.id ?? null)}
					onNewEntryForPeer={() => {
						// Story hook placeholder for quick-adding a note with this friend
					}}
					onAcceptRequest={handleAcceptPeer}
					onDeclineRequest={(id) =>
						setIncomingPeers((prev) =>
							prev.filter((r) => r.connectionId !== id),
						)
					}
					onCancelRequest={(id) =>
						setOutgoingPeers((prev) =>
							prev.filter((r) => r.connectionId !== id),
						)
					}
					onSaveNickname={(peerId, nickname) => {
						setPeers((prev) =>
							prev.map((peer) =>
								peer.id === peerId
									? { ...peer, nickname, displayName: nickname ?? peer.name }
									: peer,
							),
						);
						return true;
					}}
					onRemovePeer={(peerId) => {
						setPeers((prev) => prev.filter((p) => p.id !== peerId));
						if (selectedPeerId === peerId) setSelectedPeerId(null);
					}}
					onBlockPeer={(peerId) => {
						const target = peers.find((p) => p.id === peerId);
						if (!target) return;
						setPeers((prev) => prev.filter((p) => p.id !== peerId));
						setBlockedPeers((prev) => [
							{
								connectionId: target.connectionId,
								peerId: target.id,
								name: target.name,
								handle: target.handle,
							},
							...prev,
						]);
						if (selectedPeerId === peerId) setSelectedPeerId(null);
					}}
					onUnblockPeer={(peerId) =>
						setBlockedPeers((prev) => prev.filter((p) => p.peerId !== peerId))
					}
					onSearchQueryChange={setPeerSearch}
					onSendRequest={(_handle, result) => {
						if (!result) return;
						setOutgoingPeers((prev) => [
							{
								connectionId: `peer-out-${Date.now()}`,
								peerId: result.id,
								name: result.name,
								handle: result.handle,
								direction: "outgoing",
								createdAt: new Date().toISOString(),
							},
							...prev,
						]);
					}}
					onCreateInvite={(label) => {
						const id = `inv-${Date.now()}`;
						const expiresAt = new Date(
							Date.now() + 7 * 24 * 60 * 60 * 1000,
						).toISOString();
						setLatestInvite({
							id,
							url: `https://peerborrow.app/invite/${Math.random().toString(36).slice(2, 12)}`,
							inviteeLabel: label,
							expiresAt,
						});
						setPeerInvites((prev) => [
							{
								id,
								inviteeLabel: label,
								expiresAt,
								status: "pending",
								expired: false,
							},
							...prev,
						]);
					}}
					onCopyInvite={(invite) => {
						setCopiedInviteId(invite.id);
						window.setTimeout(() => setCopiedInviteId(null), 1800);
					}}
					onRevokeInvite={(id) => {
						setPeerInvites((prev) => prev.filter((i) => i.id !== id));
						setLatestInvite((prev) => (prev?.id === id ? null : prev));
					}}
				/>

				<LedgerHistoryList
					title={selectedPeer ? `${selectedPeer.displayName}'s tab` : "Recent"}
					entries={visibleHistory}
					currency={currency}
					locale={locale}
					activeFilter={activeFilter}
					newlyAddedEntryId={newlyAddedEntryId}
					onFilterChange={setActiveFilter}
				/>
			</div>
		</div>
	);
}

const meta = {
	title: "Shared/Ledger/HomeOverview",
	component: InteractiveLedgerOverview,
	tags: ["autodocs"],
	parameters: {
		layout: "fullscreen",
	},
	argTypes: {
		currency: {
			control: "select",
			options: ["USD", "EUR", "GBP", "PHP"],
		},
		locale: {
			control: "select",
			options: ["en-US", "de-DE", "en-GB", "en-PH"],
		},
		peersPresentation: {
			control: "inline-radio",
			options: ["sheet", "inline"],
		},
	},
	args: {
		currency: "USD",
		locale: "en-US",
		peersPresentation: "sheet",
	},
} satisfies Meta<typeof InteractiveLedgerOverview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InteractiveHomeScreen: Story = {};

export const InteractiveHomeScreenInlinePeers: Story = {
	args: {
		peersPresentation: "inline",
	},
};
