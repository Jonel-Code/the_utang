import { eq, or } from "drizzle-orm";
import { Model } from "../orm/model.ts";
import { type PeerConnectionStatus, peerConnections } from "../orm/schema.ts";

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
		const condition = or(
			eq(peerConnections.userLowId, userId),
			eq(peerConnections.userHighId, userId),
		);
		const qb = PeerConnection.query();
		return condition ? qb.whereRaw(condition) : qb;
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
