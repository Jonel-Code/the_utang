import type { LedgerEntryType } from "#/domain/ledger.types.ts";
import type {
	ContractStatus,
	PeerConnectionStatus,
	PeerInviteStatus,
	TransactionStatus,
} from "#/orm/schema.ts";

export interface TryUser {
	id: string;
	name: string;
	handle: string;
	avatarUrl: string | null;
	createdAt: string;
}

export interface TryConnection {
	id: string;
	userLowId: string;
	userHighId: string;
	requestedById: string;
	status: PeerConnectionStatus;
	blockedById: string | null;
	nicknameByLow: string | null;
	nicknameByHigh: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface TryContract {
	id: string;
	lenderId: string;
	borrowerId: string;
	title: string;
	terms: string | null;
	principalAmount: number;
	currency: string;
	status: ContractStatus;
	createdAt: string;
	updatedAt: string;
}

export interface TryTransaction {
	id: string;
	contractId: string | null;
	fromUserId: string;
	toUserId: string;
	type: LedgerEntryType;
	amount: number;
	currency: string;
	note: string;
	status: TransactionStatus;
	occurredAt: string;
	createdAt: string;
	updatedAt: string;
}

export interface TryInvite {
	id: string;
	inviterId: string;
	token: string;
	inviteeEmail: string | null;
	inviteeLabel: string | null;
	status: PeerInviteStatus;
	acceptedByUserId: string | null;
	expiresAt: string;
	createdAt: string;
	updatedAt: string;
}

export interface TryModeState {
	version: 1;
	activeUserId: string;
	users: TryUser[];
	connections: TryConnection[];
	contracts: TryContract[];
	transactions: TryTransaction[];
	invites: TryInvite[];
}
