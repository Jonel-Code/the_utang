import { X } from "lucide-react";
import { useMemo } from "react";
import { ReceiptPaper } from "#/components/shared";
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
				onOpenAddFriend={screen.openConnectPeer}
				onSubmit={screen.createEntry}
			/>

			{activeDialog.kind === "connect-peer" ? (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
					role="dialog"
					aria-modal="true"
					aria-label="Connect a peer"
				>
					<div className="w-full max-w-sm">
						<ReceiptPaper
							paperStyle="sticky"
							ariaLabel="Connect a peer"
							bodyClassName="px-6 py-6"
						>
							<div className="flex items-start justify-between gap-3">
								<div>
									<p className="text-[11px] font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
										Peers
									</p>
									<h2 className="hand-display text-3xl font-bold tracking-tight">
										Connect with friends
									</h2>
								</div>
								<button
									type="button"
									onClick={screen.closeDialog}
									aria-label="Close dialog"
									className="rounded-full p-1.5 text-[var(--paper-muted)] transition hover:bg-black/5 hover:text-[var(--paper-ink)] dark:hover:bg-white/10"
								>
									<X className="h-4 w-4" />
								</button>
							</div>

							<p className="mt-4 text-sm leading-relaxed text-[var(--paper-muted)]">
								You are signed in as{" "}
								<span className="font-semibold text-[var(--paper-ink)]">
									@{activeUser.handle}
								</span>
								. Peer search, friend requests, and invite links are wired up in
								the peer directory next.
							</p>

							<div className="mt-5 flex justify-end border-t border-dashed border-[var(--paper-border-strong)] pt-4">
								<button
									type="button"
									onClick={screen.closeDialog}
									className="rounded-full bg-[var(--paper-ink)] px-5 py-2 text-xs font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
								>
									Got it
								</button>
							</div>
						</ReceiptPaper>
					</div>
				</div>
			) : null}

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
