import { useState } from "react";
import { DeskStatusBar } from "#/components/shared";
import { ConnectPeerDialog } from "./ConnectPeerDialog";
import { usePeerManager, usePeerManagerShallow } from "./PeerManagerProvider";
import {
	ActiveInvitesSection,
	BlockedPeersSection,
	ConnectedPeersSection,
	IncomingPeerRequestsSection,
	OutgoingPeerRequestsSection,
	PeersDirectoryHeader,
} from "./PeersDirectorySections";

/**
 * Full-page peer directory screen mounted inside `<PeerManagerProvider>`.
 * Matches `/app`'s section-composed pattern so `src/routes/app/peers.tsx` stays thin.
 */
export function PeersDirectoryScreen() {
	const manager = usePeerManager();
	const [connectOpen, setConnectOpen] = useState(false);

	const {
		overview,
		activeActionKey,
		activeNetworkLabel,
		editingNicknameUserId,
		nicknameDraft,
		toast,
	} = usePeerManagerShallow((s) => ({
		overview: s.overview,
		activeActionKey: s.activeActionKey,
		activeNetworkLabel: s.activeNetworkLabel,
		editingNicknameUserId: s.editingNicknameUserId,
		nicknameDraft: s.nicknameDraft,
		toast: s.toast,
	}));

	const isBusy = activeActionKey !== null;
	const activeInvites = overview.invites.filter(
		(inv) => inv.status === "pending" && !inv.expired,
	);

	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
			<DeskStatusBar
				isLoading={activeNetworkLabel !== null}
				loadingLabel="Loading peers"
				activeNetworkLabel={activeNetworkLabel}
				toast={toast}
			/>

			<main className="page-stage mx-auto max-w-xl space-y-5 px-4 py-7 sm:py-10">
				<PeersDirectoryHeader
					connectedCount={overview.accepted.length}
					onOpenConnect={() => setConnectOpen(true)}
				/>

				<IncomingPeerRequestsSection
					requests={overview.incomingRequests}
					isBusy={isBusy}
					activeActionKey={activeActionKey}
					onAccept={(id) => void manager.acceptRequest(id)}
					onDecline={(id) => void manager.declineRequest(id)}
				/>

				<ConnectedPeersSection
					peers={overview.accepted}
					isBusy={isBusy}
					activeActionKey={activeActionKey}
					editingNicknameUserId={editingNicknameUserId}
					nicknameDraft={nicknameDraft}
					onOpenConnect={() => setConnectOpen(true)}
					onNicknameDraftChange={manager.setNicknameDraft}
					onStartEditNickname={manager.startEditingNickname}
					onCancelEditNickname={manager.cancelEditingNickname}
					onSaveNickname={(id) => void manager.saveNickname(id)}
					onRemove={(id) => void manager.removePeer(id)}
					onBlock={(id) => void manager.blockPeer(id)}
				/>

				<OutgoingPeerRequestsSection
					requests={overview.outgoingRequests}
					isBusy={isBusy}
					activeActionKey={activeActionKey}
					onCancel={(id) => void manager.cancelRequest(id)}
				/>

				<ActiveInvitesSection
					invites={activeInvites}
					isBusy={isBusy}
					activeActionKey={activeActionKey}
					onRevoke={(id) => void manager.revokeInvite(id)}
				/>

				<BlockedPeersSection
					blocked={overview.blocked}
					isBusy={isBusy}
					activeActionKey={activeActionKey}
					onUnblock={(id) => void manager.unblockPeer(id)}
				/>
			</main>

			<ConnectPeerDialog
				open={connectOpen}
				onClose={() => setConnectOpen(false)}
			/>
		</div>
	);
}
