import { describe, expect, test, vi } from "vitest";
import type {
	PeerInviteItem,
	PeerOverviewData,
	PeerSearchResult,
	PeerUserProfile,
} from "../../server/services/peer.service.ts";
import type { PeerManagerGateway } from "./peerManager.gateway.ts";
import {
	buildInviteUrl,
	createPeerManagerStore,
	EMPTY_PEER_OVERVIEW,
} from "./peerManager.store.ts";

const BOB: PeerUserProfile = {
	id: "u-bob",
	name: "Bob Chen",
	handle: "bob",
	avatarUrl: null,
};

const MAYA: PeerUserProfile = {
	id: "u-maya",
	name: "Maya Lin",
	handle: "maya",
	avatarUrl: null,
};

const INVITE_1: PeerInviteItem = {
	id: "inv-1",
	inviteeEmail: null,
	inviteeLabel: "Cabin trip",
	status: "pending",
	expired: false,
	acceptedByUserId: null,
	expiresAt: "2026-12-06T00:00:00.000Z",
	createdAt: "2026-11-29T00:00:00.000Z",
};

function makeOverview(
	overrides: Partial<PeerOverviewData> = {},
): PeerOverviewData {
	return {
		...EMPTY_PEER_OVERVIEW,
		...overrides,
	};
}

function createFakeGateway(
	overrides: Partial<PeerManagerGateway> = {},
): PeerManagerGateway {
	const baseOverview = makeOverview();
	return {
		listPeers: vi.fn(async () => baseOverview),
		searchPeers: vi.fn(async () => []),
		sendRequest: vi.fn(async () => ({
			connection: {
				id: "conn-1",
				userLowId: "u-alice",
				userHighId: "u-bob",
				requestedById: "u-alice",
				status: "pending" as const,
				blockedById: null,
				nicknameByLow: null,
				nicknameByHigh: null,
				createdAt: new Date("2026-11-29T00:00:00.000Z"),
				updatedAt: new Date("2026-11-29T00:00:00.000Z"),
			},
			autoAccepted: false,
			peer: BOB,
		})),
		acceptRequest: vi.fn(async () => ({ id: "conn-1", status: "accepted" })),
		declineRequest: vi.fn(async () => ({ id: "conn-1", status: "declined" })),
		cancelRequest: vi.fn(async () => ({ ok: true, connectionId: "conn-1" })),
		removePeer: vi.fn(async () => ({ ok: true, peerUserId: BOB.id })),
		blockPeer: vi.fn(async () => ({
			connection: {
				id: "conn-1",
				userLowId: "u-alice",
				userHighId: "u-bob",
				requestedById: "u-alice",
				status: "blocked" as const,
				blockedById: "u-alice",
				nicknameByLow: null,
				nicknameByHigh: null,
				createdAt: new Date("2026-11-29T00:00:00.000Z"),
				updatedAt: new Date("2026-11-29T00:00:00.000Z"),
			},
			cancelledTransactionCount: 2,
		})),
		unblockPeer: vi.fn(async () => ({ ok: true, peerUserId: BOB.id })),
		updateNickname: vi.fn(async (peerUserId, nickname) => ({
			connectionId: "conn-1",
			peerUserId,
			nickname,
		})),
		createInvite: vi.fn(async () => ({
			invite: INVITE_1,
			token: "tok_0123456789abcdef0123456789abcdef",
		})),
		revokeInvite: vi.fn(async () => ({
			...INVITE_1,
			status: "revoked" as const,
		})),
		...overrides,
	};
}

describe("PeerManagerStore", () => {
	test("search enforces 2-char minimum, strips leading @, and ignores stale responses", async () => {
		let resolveFirst: ((results: PeerSearchResult[]) => void) | undefined;
		const firstPromise = new Promise<PeerSearchResult[]>((resolve) => {
			resolveFirst = resolve;
		});

		const searchPeers = vi
			.fn<PeerManagerGateway["searchPeers"]>()
			.mockImplementationOnce(() => firstPromise)
			.mockResolvedValueOnce([
				{
					...MAYA,
					relationship: "none",
					connectionId: null,
				},
			]);

		const manager = createPeerManagerStore({
			initialOverview: makeOverview(),
			gateway: createFakeGateway({ searchPeers }),
		});

		// Short query does not hit gateway
		const shortRes = await manager.search("@a");
		expect(shortRes).toEqual([]);
		expect(searchPeers).not.toHaveBeenCalled();

		// Start first search ("bo"), then supersede with second search ("@ma")
		const pendingFirst = manager.search("bo");
		const secondRes = await manager.search("@ma");
		expect(searchPeers).toHaveBeenNthCalledWith(1, "bo");
		expect(searchPeers).toHaveBeenNthCalledWith(2, "ma");
		expect(secondRes).toHaveLength(1);
		expect(manager.state.searchResults[0]?.handle).toBe("maya");

		// Late first response must NOT overwrite newer results
		resolveFirst?.([
			{
				...BOB,
				relationship: "none",
				connectionId: null,
			},
		]);
		await pendingFirst;
		expect(manager.state.searchResults[0]?.handle).toBe("maya");
		expect(manager.state.isSearching).toBe(false);

		manager.dispose();
	});

	test("sendRequest updates search result state for pending and reverse auto-accept", async () => {
		const onPeersChanged = vi.fn();
		const searchResults: PeerSearchResult[] = [
			{ ...BOB, relationship: "none", connectionId: null },
		];

		const gateway = createFakeGateway({
			searchPeers: vi.fn(async () => searchResults),
			listPeers: vi.fn(async () =>
				makeOverview({
					outgoingRequests: [
						{
							connectionId: "conn-1",
							peer: BOB,
							direction: "outgoing",
							requestedById: "u-alice",
							createdAt: "2026-11-29T00:00:00.000Z",
							updatedAt: "2026-11-29T00:00:00.000Z",
						},
					],
				}),
			),
		});

		const manager = createPeerManagerStore({
			initialOverview: makeOverview(),
			gateway,
			onPeersChanged,
		});

		await manager.search("bob");
		const ok = await manager.sendRequest("bob", BOB.id);
		expect(ok).toBe(true);
		expect(manager.state.searchResults[0]?.relationship).toBe("pending_out");
		expect(manager.state.overview.outgoingRequests).toHaveLength(1);
		expect(manager.state.toast?.kind).toBe("ok");
		expect(manager.state.toast?.message).toContain("@bob");
		expect(onPeersChanged).toHaveBeenCalledTimes(1);

		// Reverse auto-accept case
		const autoGateway = createFakeGateway({
			searchPeers: vi.fn(async () => searchResults),
			sendRequest: vi.fn(async () => ({
				connection: {
					id: "conn-2",
					userLowId: "u-alice",
					userHighId: "u-bob",
					requestedById: "u-bob",
					status: "accepted" as const,
					blockedById: null,
					nicknameByLow: null,
					nicknameByHigh: null,
					createdAt: new Date("2026-11-29T00:00:00.000Z"),
					updatedAt: new Date("2026-11-29T00:00:00.000Z"),
				},
				autoAccepted: true,
				peer: BOB,
			})),
		});
		const autoManager = createPeerManagerStore({
			initialOverview: makeOverview(),
			gateway: autoGateway,
		});
		await autoManager.search("bob");
		await autoManager.sendRequest("bob", BOB.id);
		expect(autoManager.state.searchResults[0]?.relationship).toBe("accepted");
		expect(autoManager.state.toast?.message).toContain("Connected with");

		manager.dispose();
		autoManager.dispose();
	});

	test("accept, decline, and cancel update search results and refresh overview", async () => {
		const onPeersChanged = vi.fn();
		const gateway = createFakeGateway({
			searchPeers: vi.fn(async () => [
				{
					...BOB,
					relationship: "pending_in" as const,
					connectionId: "conn-in",
				},
			]),
		});

		const manager = createPeerManagerStore({
			initialOverview: makeOverview(),
			gateway,
			onPeersChanged,
		});

		await manager.search("bob");
		expect(await manager.acceptRequest("conn-in")).toBe(true);
		expect(manager.state.searchResults[0]?.relationship).toBe("accepted");

		expect(await manager.declineRequest("conn-in")).toBe(true);
		expect(manager.state.searchResults[0]?.relationship).toBe("none");

		expect(await manager.cancelRequest("conn-out")).toBe(true);
		expect(gateway.cancelRequest).toHaveBeenCalledWith("conn-out");
		expect(onPeersChanged).toHaveBeenCalledTimes(3);

		manager.dispose();
	});

	test("removePeer, blockPeer, unblockPeer, and nickname editing work end-to-end", async () => {
		const gateway = createFakeGateway({
			searchPeers: vi.fn(async () => [
				{
					...BOB,
					relationship: "accepted" as const,
					connectionId: "conn-1",
				},
			]),
		});

		const manager = createPeerManagerStore({
			initialOverview: makeOverview(),
			gateway,
		});

		// Nickname edit flow
		manager.startEditingNickname(BOB.id, "Bobby");
		expect(manager.state.editingNicknameUserId).toBe(BOB.id);
		expect(manager.state.nicknameDraft).toBe("Bobby");
		manager.setNicknameDraft("  Roommate Bob  ");
		expect(await manager.saveNickname(BOB.id)).toBe(true);
		expect(gateway.updateNickname).toHaveBeenCalledWith(BOB.id, "Roommate Bob");
		expect(manager.state.editingNicknameUserId).toBeNull();

		// Empty nickname saves as null
		manager.startEditingNickname(BOB.id, "Roommate Bob");
		manager.setNicknameDraft("   ");
		await manager.saveNickname(BOB.id);
		expect(gateway.updateNickname).toHaveBeenLastCalledWith(BOB.id, null);

		// Remove peer
		await manager.search("bob");
		expect(await manager.removePeer(BOB.id)).toBe(true);
		expect(manager.state.searchResults[0]?.relationship).toBe("none");

		// Block peer removes from search results and mentions cancelled slips
		expect(await manager.blockPeer(BOB.id)).toBe(true);
		expect(manager.state.searchResults).toHaveLength(0);
		expect(manager.state.toast?.message).toContain("2 pending slips cancelled");

		// Unblock peer
		expect(await manager.unblockPeer(BOB.id)).toBe(true);
		expect(gateway.unblockPeer).toHaveBeenCalledWith(BOB.id);
		expect(manager.state.toast?.message).toBe("Peer unblocked.");

		manager.dispose();
	});

	test("createInvite builds full URL, copies to clipboard, and revoke clears matching latestInvite", async () => {
		const copied: string[] = [];
		const manager = createPeerManagerStore({
			initialOverview: makeOverview(),
			gateway: createFakeGateway(),
			getOrigin: () => "https://peerborrow.app/",
			copyText: async (text) => {
				copied.push(text);
			},
		});

		expect(buildInviteUrl("https://peerborrow.app/", "abc 123")).toBe(
			"https://peerborrow.app/invite/abc%20123",
		);

		const created = await manager.createInvite({ inviteeLabel: "Cabin trip" });
		expect(created).not.toBeNull();
		expect(created?.url).toBe(
			"https://peerborrow.app/invite/tok_0123456789abcdef0123456789abcdef",
		);
		expect(manager.state.latestInvite?.invite.id).toBe(INVITE_1.id);

		const didCopy = await manager.copyLatestInvite();
		expect(didCopy).toBe(true);
		expect(copied).toEqual([created?.url]);
		expect(manager.state.copiedInviteToken).toBe(created?.token);

		const revoked = await manager.revokeInvite(INVITE_1.id);
		expect(revoked).toBe(true);
		expect(manager.state.latestInvite).toBeNull();

		manager.dispose();
	});

	test("surfaces gateway errors cleanly and clears busy state", async () => {
		const manager = createPeerManagerStore({
			initialOverview: makeOverview(),
			gateway: createFakeGateway({
				searchPeers: vi.fn(async () => {
					throw new Error("Search unavailable");
				}),
				sendRequest: vi.fn(async () => {
					throw new Error("You cannot connect with this user.");
				}),
				blockPeer: vi.fn(async () => {
					throw new Error("Block failed");
				}),
			}),
		});

		const results = await manager.search("bob");
		expect(results).toEqual([]);
		expect(manager.state.searchError).toBe("Search unavailable");
		expect(manager.state.isSearching).toBe(false);

		const sent = await manager.sendRequest("bob");
		expect(sent).toBe(false);
		expect(manager.state.activeActionKey).toBeNull();
		expect(manager.state.toast).toEqual({
			kind: "error",
			message: "You cannot connect with this user.",
		});

		const blocked = await manager.blockPeer(BOB.id);
		expect(blocked).toBe(false);
		expect(manager.state.activeNetworkLabel).toBeNull();
		expect(manager.state.toast).toEqual({
			kind: "error",
			message: "Block failed",
		});

		manager.dispose();
	});
});
