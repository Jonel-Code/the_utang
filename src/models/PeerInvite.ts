import { Model } from "../orm/model.ts";
import { type PeerInviteStatus, peerInvites } from "../orm/schema.ts";
import { User } from "./User.ts";

export class PeerInvite extends Model<typeof peerInvites> {
	static override readonly table = peerInvites;

	declare readonly id: string;
	declare inviterId: string;
	declare tokenHash: string;
	declare inviteeEmail: string | null;
	declare inviteeLabel: string | null;
	declare status: PeerInviteStatus;
	declare acceptedByUserId: string | null;
	declare expiresAt: Date;
	declare readonly createdAt: Date;
	declare updatedAt: Date;

	static findByTokenHash(tokenHash: string): Promise<PeerInvite | null> {
		return PeerInvite.where("tokenHash", tokenHash).first();
	}

	static forInviter(inviterId: string) {
		return PeerInvite.where("inviterId", inviterId);
	}

	inviter(): Promise<User | null> {
		return User.find(this.inviterId);
	}
}
