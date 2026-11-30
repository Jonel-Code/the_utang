import { Model } from "../orm/model.ts";
import { type PeerConnectionStatus, peerConnections } from "../orm/schema.ts";

/**
 * Bilateral relationship row between two users.
 *
 * IMPORTANT: Postgres enforces `user_low_id < user_high_id` via
 * `peer_connections_canonical_order_check`. Always order pair IDs with
 * `canonicalPair(userA, userB)` from `#/server/services/peer.helpers.ts`
 * before calling `PeerConnection.create(...)` or `PeerConnection.findForPair(...)`.
 */
export class PeerConnection extends Model<typeof peerConnections> {
	static override readonly table = peerConnections;

	declare readonly id: string;
	declare userLowId: string;
	declare userHighId: string;
	declare requestedById: string;
	declare status: PeerConnectionStatus;
	declare blockedById: string | null;
	declare nicknameByLow: string | null;
	declare nicknameByHigh: string | null;
	declare readonly createdAt: Date;
	declare updatedAt: Date;

	static forUser(userId: string) {
		return PeerConnection.query().whereAnyColumn(
			["userLowId", "userHighId"],
			userId,
		);
	}

	static acceptedForUser(userId: string) {
		return PeerConnection.forUser(userId).where("status", "accepted");
	}

	static findForPair(
		userLowId: string,
		userHighId: string,
	): Promise<PeerConnection | null> {
		return PeerConnection.where({ userLowId, userHighId }).first();
	}

	otherUserId(userId: string): string {
		return this.userLowId === userId ? this.userHighId : this.userLowId;
	}

	nicknameForViewer(userId: string): string | null {
		return this.userLowId === userId ? this.nicknameByLow : this.nicknameByHigh;
	}
}
