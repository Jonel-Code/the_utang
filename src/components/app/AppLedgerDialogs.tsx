import { useMemo } from "react";
import { ConnectPeerDialog } from "#/components/peers";
import { EntryDetailDialog } from "./EntryDetailDialog";
import {
	useLedgerScreen,
	useLedgerScreenShallow,
} from "./LedgerScreenProvider";
import { NewEntryDialog } from "./NewEntryDialog";

/**
 * Renders the screen's modal workflows driven by the discriminated `activeDialog` state.
 * Subscribes only to dialog + form-context slices — zero props required.
 */
export function AppLedgerDialogs() {
	const screen = useLedgerScreen();
	const { activeUser, users, openLoans, isDialogSubmitting, activeDialog } =
		useLedgerScreenShallow((s) => ({
			activeUser: s.overview.activeUser,
			users: s.overview.users,
			openLoans: s.overview.openLoans,
			isDialogSubmitting: s.isDialogSubmitting,
			activeDialog: s.activeDialog,
		}));

	const friends = useMemo(
		() => users.filter((u) => u.id !== activeUser.id),
		[users, activeUser.id],
	);

	return (
		<>
			<NewEntryDialog
				open={activeDialog.kind === "new-entry"}
				activeUser={activeUser}
				friends={friends}
				openLoans={openLoans}
				isSubmitting={isDialogSubmitting}
				onClose={screen.closeDialog}
				onOpenConnectPeer={screen.openConnectPeer}
				onSubmit={screen.createEntry}
			/>

			<ConnectPeerDialog
				open={activeDialog.kind === "connect-peer"}
				onClose={screen.closeDialog}
				onPeersChanged={screen.refreshOverview}
				showDirectoryLink
			/>

			<EntryDetailDialog
				entry={activeDialog.kind === "entry-detail" ? activeDialog.entry : null}
				isSubmitting={isDialogSubmitting}
				onClose={screen.closeDialog}
				onSelectPendingRequest={screen.desk.jumpToPendingRequest}
				onRecordPayment={screen.recordPayment}
			/>
		</>
	);
}
