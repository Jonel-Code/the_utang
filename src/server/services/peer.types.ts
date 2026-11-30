import type { PeerConnectionRecord, PeerInviteStatus } from "#/orm/index.ts";
import type { PeerSearchRelationship } from "./peer.helpers.ts";
import type { UserSummary } from "./shared.ts";

export type PeerUserProfile = UserSummary;

export interface AcceptedPeerItem {
	connectionId: string;
	peer: PeerUserProfile;
	nickname: string | null;
	displayName: string;
	netBalance: number;
	totalCredits: number;
	totalBorrowed: number;
	openTabCount: number;
	connectedAt: string;
}

export interface PeerRequestItem {
	connectionId: string;
	peer: PeerUserProfile;
	direction: "incoming" | "outgoing";
	requestedById: string;
	createdAt: string;
	updatedAt: string;
}

export interface BlockedPeerItem {
	connectionId: string;
	peer: PeerUserProfile;
	blockedAt: string;
}

export interface PeerInviteItem {
	id: string;
	inviteeEmail: string | null;
	inviteeLabel: string | null;
	status: PeerInviteStatus;
	expired: boolean;
	acceptedByUserId: string | null;
	expiresAt: string;
	createdAt: string;
}

export interface PeerOverviewData {
	accepted: AcceptedPeerItem[];
	incomingRequests: PeerRequestItem[];
	outgoingRequests: PeerRequestItem[];
	blocked: BlockedPeerItem[];
	invites: PeerInviteItem[];
}

export interface PeerSearchResult {
	id: string;
	name: string;
	handle: string;
	avatarUrl: string | null;
	relationship: PeerSearchRelationship;
	connectionId: string | null;
}

export interface SendPeerRequestResult {
	connection: PeerConnectionRecord;
	autoAccepted: boolean;
	peer: PeerUserProfile;
}

export interface CreatePeerInviteInput {
	inviteeEmail?: string | null;
	inviteeLabel?: string | null;
	expiresInDays?: number;
}

export interface CreatedPeerInviteResult {
	invite: PeerInviteItem;
	token: string;
}

export interface PeerInvitePreview {
	id: string;
	inviterName: string;
	inviterHandle: string;
	inviteeLabel: string | null;
	status: PeerInviteStatus;
	expired: boolean;
	expiresAt: string;
	canAccept: boolean;
}

export interface AcceptPeerInviteResult {
	connection: PeerConnectionRecord;
	inviter: PeerUserProfile;
}

export interface BlockPeerResult {
	connection: PeerConnectionRecord;
	cancelledTransactionCount: number;
}

export interface UpdatePeerNicknameResult {
	connectionId: string;
	peerUserId: string;
	nickname: string | null;
}
