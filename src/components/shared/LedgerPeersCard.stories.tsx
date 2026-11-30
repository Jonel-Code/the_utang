import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useMemo, useState } from "react";
import { fn } from "storybook/test";
import {
	LedgerPeersCard,
	type LedgerPeersCardProps,
	type LedgerPeersPresentation,
	type LedgerPeersTab,
} from "./LedgerPeersCard";
import type {
	LedgerBlockedPeer,
	LedgerGeneratedInvite,
	LedgerPeer,
	LedgerPeerInvite,
	LedgerPeerRequest,
	LedgerPeerSearchResult,
} from "./ledger.types";

const SAMPLE_PEERS: LedgerPeer[] = [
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
		connectedAt: "2026-10-12T10:00:00Z",
	},
	{
		id: "peer-elena",
		connectionId: "conn-elena",
		name: "Elena Cruz",
		handle: "elena",
		displayName: "El",
		nickname: "El",
		netBalance: 65,
		totalCredits: 65,
		totalBorrowed: 0,
		openTabCount: 1,
		connectedAt: "2026-10-18T14:30:00Z",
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
		connectedAt: "2026-11-01T19:00:00Z",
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
		connectedAt: "2026-09-20T09:15:00Z",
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

const SAMPLE_INCOMING: LedgerPeerRequest[] = [
	{
		connectionId: "req-peer-1",
		peerId: "peer-kai",
		name: "Kai Watanabe",
		handle: "kaiw",
		direction: "incoming",
		createdAt: "2026-11-29T09:30:00Z",
	},
];

const SAMPLE_OUTGOING: LedgerPeerRequest[] = [
	{
		connectionId: "req-peer-2",
		peerId: "peer-jules",
		name: "Jules Moreau",
		handle: "julesm",
		direction: "outgoing",
		createdAt: "2026-11-28T18:10:00Z",
	},
];

const SAMPLE_INVITES: LedgerPeerInvite[] = [
	{
		id: "inv-1",
		inviteeLabel: "Roommate Alex",
		expiresAt: "2026-12-06T23:59:00Z",
		status: "pending",
		expired: false,
	},
];

const SAMPLE_BLOCKED: LedgerBlockedPeer[] = [
	{
		connectionId: "blk-1",
		peerId: "peer-spam",
		name: "Riley Mercer",
		handle: "riley_m",
		blockedAt: "2026-11-10T12:00:00Z",
	},
];

const DIRECTORY_POOL: Omit<
	LedgerPeerSearchResult,
	"relationship" | "connectionId"
>[] = [
	{ id: "peer-alex", name: "Alex Rivera", handle: "alexr" },
	{ id: "peer-jordan", name: "Jordan Blake", handle: "jordanb" },
	{ id: "peer-kai", name: "Kai Watanabe", handle: "kaiw" },
	{ id: "peer-jules", name: "Jules Moreau", handle: "julesm" },
	{ id: "peer-maya", name: "Maya Lin", handle: "maya" },
];

interface PeersPlaygroundArgs {
	currency?: string;
	locale?: string;
	title?: string;
	presentation?: LedgerPeersPresentation;
	defaultOpen?: boolean;
	defaultTab?: LedgerPeersTab;
	initialSelectedPeerId?: string | null;
	initialSearchQuery?: string;
	initialShowInviteSlip?: boolean;
	isLoading?: boolean;
	peers?: LedgerPeer[];
	incomingRequests?: LedgerPeerRequest[];
	outgoingRequests?: LedgerPeerRequest[];
	activeInvites?: LedgerPeerInvite[];
	blockedPeers?: LedgerBlockedPeer[];
	onNewEntryForPeer?: LedgerPeersCardProps["onNewEntryForPeer"];
}

function InteractivePeersPlayground({
	currency = "USD",
	locale = "en-US",
	title = "Friends",
	presentation = "sheet",
	defaultOpen = false,
	defaultTab = "friends",
	initialSelectedPeerId = null,
	initialSearchQuery = "",
	initialShowInviteSlip = false,
	isLoading = false,
	peers: initialPeers = SAMPLE_PEERS,
	incomingRequests: initialIncoming = SAMPLE_INCOMING,
	outgoingRequests: initialOutgoing = SAMPLE_OUTGOING,
	activeInvites: initialInvites = SAMPLE_INVITES,
	blockedPeers: initialBlocked = SAMPLE_BLOCKED,
	onNewEntryForPeer,
}: PeersPlaygroundArgs) {
	const [peers, setPeers] = useState<LedgerPeer[]>(initialPeers);
	const [incoming, setIncoming] =
		useState<LedgerPeerRequest[]>(initialIncoming);
	const [outgoing, setOutgoing] =
		useState<LedgerPeerRequest[]>(initialOutgoing);
	const [invites, setInvites] = useState<LedgerPeerInvite[]>(initialInvites);
	const [blocked, setBlocked] = useState<LedgerBlockedPeer[]>(initialBlocked);
	const [selectedPeerId, setSelectedPeerId] = useState<string | null>(
		initialSelectedPeerId,
	);
	const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
	const [latestInvite, setLatestInvite] =
		useState<LedgerGeneratedInvite | null>(
			initialShowInviteSlip
				? {
						id: "inv-preview",
						url: "https://peerborrow.app/invite/9f3c7e21a8d44b0c",
						inviteeLabel: "Weekend trip group",
					}
				: null,
		);
	const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
	const [statusNote, setStatusNote] = useState<string | null>(null);

	const searchResults = useMemo<LedgerPeerSearchResult[]>(() => {
		const cleaned = searchQuery.trim().replace(/^@+/, "").toLowerCase();
		if (cleaned.length < 2) return [];
		return DIRECTORY_POOL.filter(
			(item) =>
				item.handle.toLowerCase().includes(cleaned) ||
				item.name.toLowerCase().includes(cleaned),
		).map((item) => {
			if (peers.some((p) => p.id === item.id)) {
				return { ...item, relationship: "accepted", connectionId: null };
			}
			const inReq = incoming.find((r) => r.peerId === item.id);
			if (inReq) {
				return {
					...item,
					relationship: "pending_in",
					connectionId: inReq.connectionId,
				};
			}
			const outReq = outgoing.find((r) => r.peerId === item.id);
			if (outReq) {
				return {
					...item,
					relationship: "pending_out",
					connectionId: outReq.connectionId,
				};
			}
			return { ...item, relationship: "none", connectionId: null };
		});
	}, [searchQuery, peers, incoming, outgoing]);

	const handleAccept = (connectionId: string) => {
		const req = incoming.find((item) => item.connectionId === connectionId);
		if (!req) return;
		setIncoming((prev) =>
			prev.filter((item) => item.connectionId !== connectionId),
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
		setStatusNote(`Accepted ${req.name} (@${req.handle}) into your circle.`);
	};

	const handleDecline = (connectionId: string) => {
		setIncoming((prev) =>
			prev.filter((item) => item.connectionId !== connectionId),
		);
		setStatusNote("Declined peer request.");
	};

	const handleCancel = (connectionId: string) => {
		setOutgoing((prev) =>
			prev.filter((item) => item.connectionId !== connectionId),
		);
		setStatusNote("Cancelled outgoing request.");
	};

	const handleSaveNickname = (peerId: string, nickname: string | null) => {
		setPeers((prev) =>
			prev.map((peer) =>
				peer.id === peerId
					? {
							...peer,
							nickname,
							displayName: nickname ?? peer.name,
						}
					: peer,
			),
		);
		setStatusNote(
			nickname ? `Saved nickname "${nickname}".` : "Cleared nickname.",
		);
		return true;
	};

	const handleRemove = (peerId: string) => {
		setPeers((prev) => prev.filter((peer) => peer.id !== peerId));
		if (selectedPeerId === peerId) setSelectedPeerId(null);
		setStatusNote("Removed peer from circle.");
	};

	const handleBlock = (peerId: string) => {
		const target = peers.find((peer) => peer.id === peerId);
		if (!target) return;
		setPeers((prev) => prev.filter((peer) => peer.id !== peerId));
		setBlocked((prev) => [
			{
				connectionId: target.connectionId,
				peerId: target.id,
				name: target.name,
				handle: target.handle,
			},
			...prev,
		]);
		if (selectedPeerId === peerId) setSelectedPeerId(null);
		setStatusNote(`Blocked ${target.name}.`);
	};

	const handleUnblock = (peerId: string) => {
		setBlocked((prev) => prev.filter((item) => item.peerId !== peerId));
		setStatusNote("Unblocked peer.");
	};

	const handleSendRequest = (
		_handle: string,
		result?: LedgerPeerSearchResult,
	) => {
		if (!result) return;
		setOutgoing((prev) => [
			{
				connectionId: `req-out-${Date.now()}`,
				peerId: result.id,
				name: result.name,
				handle: result.handle,
				direction: "outgoing",
				createdAt: new Date().toISOString(),
			},
			...prev,
		]);
		setStatusNote(`Sent peer request to @${result.handle}.`);
	};

	const handleCreateInvite = (label: string | null) => {
		const id = `inv-${Date.now()}`;
		const expiresAt = new Date(
			Date.now() + 7 * 24 * 60 * 60 * 1000,
		).toISOString();
		const created: LedgerGeneratedInvite = {
			id,
			url: `https://peerborrow.app/invite/${Math.random().toString(36).slice(2, 12)}`,
			inviteeLabel: label,
			expiresAt,
		};
		setLatestInvite(created);
		setInvites((prev) => [
			{
				id,
				inviteeLabel: label,
				expiresAt,
				status: "pending",
				expired: false,
			},
			...prev,
		]);
		setStatusNote("Created single-use invite slip.");
	};

	const handleCopyInvite = (invite: LedgerGeneratedInvite) => {
		setCopiedInviteId(invite.id);
		setStatusNote("Invite link copied.");
		window.setTimeout(() => {
			setCopiedInviteId((curr) => (curr === invite.id ? null : curr));
		}, 1800);
	};

	const handleRevokeInvite = (inviteId: string) => {
		setInvites((prev) => prev.filter((item) => item.id !== inviteId));
		setLatestInvite((prev) => (prev?.id === inviteId ? null : prev));
		setStatusNote("Revoked invite slip.");
	};

	return (
		<div className="space-y-3">
			<LedgerPeersCard
				peers={peers}
				incomingRequests={incoming}
				outgoingRequests={outgoing}
				activeInvites={invites}
				blockedPeers={blocked}
				currency={currency}
				locale={locale}
				title={title}
				presentation={presentation}
				defaultOpen={defaultOpen}
				defaultTab={defaultTab}
				selectedPeerId={selectedPeerId}
				isLoading={isLoading}
				searchQuery={searchQuery}
				searchResults={searchResults}
				latestInvite={latestInvite}
				copiedInviteId={copiedInviteId}
				onSelectPeer={(peer) => setSelectedPeerId(peer?.id ?? null)}
				onNewEntryForPeer={(peer) => {
					onNewEntryForPeer?.(peer);
					setStatusNote(`Opening new note for ${peer.displayName}…`);
				}}
				onAcceptRequest={handleAccept}
				onDeclineRequest={handleDecline}
				onCancelRequest={handleCancel}
				onSaveNickname={handleSaveNickname}
				onRemovePeer={handleRemove}
				onBlockPeer={handleBlock}
				onUnblockPeer={handleUnblock}
				onSearchQueryChange={setSearchQuery}
				onSendRequest={handleSendRequest}
				onCreateInvite={handleCreateInvite}
				onCopyInvite={handleCopyInvite}
				onRevokeInvite={handleRevokeInvite}
			/>

			{statusNote ? (
				<p className="hand-note px-1 text-sm text-[var(--paper-muted)]">
					{statusNote}
				</p>
			) : null}
		</div>
	);
}

const meta = {
	title: "Shared/Ledger/LedgerPeersCard",
	component: InteractivePeersPlayground,
	tags: ["autodocs"],
	parameters: {
		layout: "padded",
	},
	decorators: [
		(Story) => (
			<div className="mx-auto max-w-xl py-4">
				<Story />
			</div>
		),
	],
	argTypes: {
		presentation: {
			control: "inline-radio",
			options: ["sheet", "inline"],
			description:
				"Mobile-first slide-up bottom sheet (default) vs inline paper fold-out",
		},
		currency: {
			control: "select",
			options: ["USD", "EUR", "GBP", "PHP"],
		},
		locale: {
			control: "select",
			options: ["en-US", "de-DE", "en-GB", "en-PH"],
		},
		defaultOpen: {
			control: "boolean",
		},
		defaultTab: {
			control: "inline-radio",
			options: ["friends", "requests", "add"],
		},
		isLoading: {
			control: "boolean",
		},
	},
	args: {
		presentation: "sheet",
		currency: "USD",
		locale: "en-US",
		title: "Friends",
		defaultOpen: false,
		defaultTab: "friends",
		isLoading: false,
		onNewEntryForPeer: fn(),
	},
} satisfies Meta<typeof InteractivePeersPlayground>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Torn-out Yellow Pages phonebook strip — tap to open the engraved Calling Cards sheet on demand. */
export const YellowPagesStrip: Story = {};

/** Torn Yellow Pages strip while a friend's calling card is actively filtering the notebook. */
export const ActiveFriendFilter: Story = {
	args: {
		initialSelectedPeerId: "peer-maya",
		incomingRequests: [],
	},
};

/** Calling Cards sheet opened on demand (tap a card to filter notebook, or tap ••• to manage). */
export const CallingCardsSheet: Story = {
	args: {
		presentation: "sheet",
		defaultOpen: true,
		defaultTab: "friends",
		initialSelectedPeerId: "peer-maya",
	},
	parameters: {
		docs: {
			story: {
				inline: false,
				iframeHeight: 620,
			},
		},
	},
};

/** Mobile-first bottom sheet opened to Requests (incoming, outgoing, invites, blocked). */
export const BottomSheetRequests: Story = {
	args: {
		presentation: "sheet",
		defaultOpen: true,
		defaultTab: "requests",
		incomingRequests: [
			...SAMPLE_INCOMING,
			{
				connectionId: "req-peer-3",
				peerId: "peer-tessa",
				name: "Tessa Alvarez",
				handle: "tessa",
				direction: "incoming",
				createdAt: "2026-11-27T15:20:00Z",
			},
		],
	},
	parameters: {
		docs: {
			story: {
				inline: false,
				iframeHeight: 620,
			},
		},
	},
};

/** Mobile-first bottom sheet opened to Add peer (@handle search & single-use invite slip). */
export const BottomSheetAddPeer: Story = {
	args: {
		presentation: "sheet",
		defaultOpen: true,
		defaultTab: "add",
		initialSearchQuery: "al",
		initialShowInviteSlip: true,
	},
	parameters: {
		docs: {
			story: {
				inline: false,
				iframeHeight: 620,
			},
		},
	},
};

/** Alternative inline fold-out presentation (no modal backdrop — unfolds right beneath the strip). */
export const InlineFoldOut: Story = {
	args: {
		presentation: "inline",
		defaultOpen: true,
		defaultTab: "friends",
	},
};

/** Brand-new user with no connected friends yet — compact onboarding strip. */
export const EmptyCircle: Story = {
	args: {
		peers: [],
		incomingRequests: [],
		outgoingRequests: [],
		activeInvites: [],
		blockedPeers: [],
	},
};

/** Slim single-row loading skeleton matching the resting trigger bar. */
export const Loading: Story = {
	args: {
		isLoading: true,
	},
};
