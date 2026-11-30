import { Check, Copy, Link2, Loader2 } from "lucide-react";
import type { FormEvent } from "react";
import type { GeneratedPeerInvite } from "./peerManager.store";

interface ConnectPeerInviteTabProps {
	inviteLabel: string;
	isBusy: boolean;
	isCreating: boolean;
	latestInvite: GeneratedPeerInvite | null;
	isInviteCopied: boolean;
	onLabelChange: (value: string) => void;
	onSubmit: (e: FormEvent) => void;
	onCopy: () => void;
}

export function ConnectPeerInviteTab({
	inviteLabel,
	isBusy,
	isCreating,
	latestInvite,
	isInviteCopied,
	onLabelChange,
	onSubmit,
	onCopy,
}: ConnectPeerInviteTabProps) {
	return (
		<div role="tabpanel" className="mt-4 space-y-4">
			<form onSubmit={onSubmit} className="space-y-3">
				<div>
					<label
						htmlFor="invite-peer-label"
						className="block text-xs font-semibold text-[var(--paper-muted)]"
					>
						Label (optional)
					</label>
					<input
						id="invite-peer-label"
						name="inviteLabel"
						type="text"
						maxLength={120}
						placeholder="e.g., Jordan from cabin trip"
						value={inviteLabel}
						onChange={(e) => onLabelChange(e.target.value)}
						className="mt-1.5 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2.5 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
					/>
				</div>

				<button
					type="submit"
					disabled={isBusy}
					className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-xs font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90 disabled:opacity-60"
				>
					{isCreating ? (
						<Loader2 className="h-3.5 w-3.5 animate-spin" />
					) : (
						<Link2 className="h-3.5 w-3.5" />
					)}
					{isCreating ? "Creating invite link…" : "Create invite link"}
				</button>
			</form>

			{latestInvite ? (
				<div className="space-y-2 rounded-xl border border-dashed border-[var(--stamp-green)]/50 bg-[var(--paper)] p-3.5">
					<label
						htmlFor="generated-invite-url"
						className="block text-[11px] font-semibold tracking-wide text-[var(--paper-muted)] uppercase"
					>
						Shareable invite link
					</label>
					<div className="flex items-center gap-2">
						<input
							id="generated-invite-url"
							type="text"
							readOnly
							value={latestInvite.url}
							onFocus={(e) => e.currentTarget.select()}
							className="min-w-0 flex-1 rounded-lg border border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/60 px-2.5 py-2 font-mono text-xs text-[var(--paper-ink)] outline-none"
						/>
						<button
							type="button"
							onClick={onCopy}
							className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-semibold text-[var(--paper-ink)] transition hover:bg-black/5 dark:hover:bg-white/10"
						>
							{isInviteCopied ? (
								<Check className="h-3.5 w-3.5 text-[var(--stamp-green)]" />
							) : (
								<Copy className="h-3.5 w-3.5" />
							)}
							{isInviteCopied ? "Copied" : "Copy"}
						</button>
					</div>
					<p className="text-[11px] text-[var(--paper-muted)]">
						Single-use link. Expires in 7 days — share it directly with your
						friend.
					</p>
				</div>
			) : null}
		</div>
	);
}
