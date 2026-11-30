import { Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	Ban,
	Check,
	Link2,
	Loader2,
	Pencil,
	ShieldCheck,
	Trash2,
	UserMinus,
	UserPlus,
	Users,
	X,
} from "lucide-react";
import type { FormEvent } from "react";
import { ReceiptPaper, useAppRoutes } from "#/components/shared";
import { formatCompactCurrency } from "#/components/shared/utils/formatters";
import type {
	AcceptedPeerItem,
	BlockedPeerItem,
	PeerInviteItem,
	PeerRequestItem,
} from "#/server/services/peer.service";

function formatInviteExpiryDate(iso: string): string {
	const parsed = new Date(iso);
	if (Number.isNaN(parsed.getTime())) return iso;
	return new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	}).format(parsed);
}

function getPeerBalanceBadge(netBalance: number): {
	label: string;
	className: string;
} {
	const formatted = formatCompactCurrency(Math.abs(netBalance));
	if (netBalance > 0.005) {
		return {
			label: `Owes you ${formatted}`,
			className: "bg-[var(--stamp-green)]/12 text-[var(--stamp-green)]",
		};
	}
	if (netBalance < -0.005) {
		return {
			label: `You owe ${formatted}`,
			className: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
		};
	}
	return {
		label: "Settled",
		className: "bg-[var(--paper-alt)] text-[var(--paper-muted)]",
	};
}

export function PeersDirectoryHeader({
	connectedCount,
	onOpenConnect,
}: {
	connectedCount: number;
	onOpenConnect: () => void;
}) {
	const { ledgerTo } = useAppRoutes();

	return (
		<header className="space-y-3 px-1">
			<div className="flex items-center justify-between gap-2">
				<Link
					to={ledgerTo}
					className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
				>
					<ArrowLeft className="h-3.5 w-3.5" />
					Back to ledger
				</Link>

				<button
					type="button"
					onClick={onOpenConnect}
					className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-3.5 py-1.5 text-xs font-semibold text-[var(--paper)] shadow-2xs transition hover:-translate-y-0.5 hover:opacity-95"
				>
					<UserPlus className="h-3.5 w-3.5" />
					Connect peer
				</button>
			</div>

			<div className="flex flex-wrap items-end justify-between gap-2">
				<div>
					<h1 className="hand-display text-4xl leading-none font-bold tracking-tight text-[var(--paper-ink)]">
						Peers
					</h1>
					<p className="mt-1 text-xs text-[var(--paper-muted)]">
						Only connected friends can exchange slips in your notebook.
					</p>
				</div>
				<span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1 text-xs font-semibold text-[var(--paper-ink)]">
					<Users className="h-3.5 w-3.5 text-[var(--paper-muted)]" />
					{connectedCount} connected
				</span>
			</div>
		</header>
	);
}

export function IncomingPeerRequestsSection({
	requests,
	isBusy,
	activeActionKey,
	onAccept,
	onDecline,
}: {
	requests: PeerRequestItem[];
	isBusy: boolean;
	activeActionKey: string | null;
	onAccept: (connectionId: string) => void;
	onDecline: (connectionId: string) => void;
}) {
	if (requests.length === 0) return null;

	return (
		<ReceiptPaper
			paperStyle="sticky"
			animateEntry={false}
			ariaLabel="Incoming requests"
			bodyClassName="px-6 py-5"
		>
			<div className="flex items-center justify-between gap-2">
				<h2 className="hand-display text-2xl font-bold tracking-tight">
					Incoming requests ({requests.length})
				</h2>
			</div>

			<ul
				aria-label="Incoming peer requests"
				className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
			>
				{requests.map((req) => {
					const accepting = activeActionKey === `accept:${req.connectionId}`;
					const declining = activeActionKey === `decline:${req.connectionId}`;
					return (
						<li
							key={req.connectionId}
							className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
						>
							<div className="min-w-0">
								<p className="truncate text-sm font-bold text-[var(--paper-ink)]">
									{req.peer.name}
								</p>
								<p className="truncate text-xs text-[var(--paper-muted)]">
									@{req.peer.handle}
								</p>
							</div>

							<div className="flex items-center gap-1.5">
								<button
									type="button"
									disabled={isBusy}
									onClick={() => onAccept(req.connectionId)}
									className="inline-flex items-center gap-1 rounded-full bg-[var(--stamp-green)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:opacity-90 disabled:opacity-55"
								>
									{accepting ? (
										<Loader2 className="h-3.5 w-3.5 animate-spin" />
									) : (
										<Check className="h-3.5 w-3.5" />
									)}
									Accept
								</button>
								<button
									type="button"
									disabled={isBusy}
									onClick={() => onDecline(req.connectionId)}
									className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)] disabled:opacity-55"
								>
									{declining ? (
										<Loader2 className="h-3.5 w-3.5 animate-spin" />
									) : (
										<X className="h-3.5 w-3.5" />
									)}
									Decline
								</button>
							</div>
						</li>
					);
				})}
			</ul>
		</ReceiptPaper>
	);
}

function ConnectedPeerRow({
	item,
	isBusy,
	activeActionKey,
	isEditing,
	nicknameDraft,
	onNicknameDraftChange,
	onStartEditNickname,
	onCancelEditNickname,
	onSaveNickname,
	onRemove,
	onBlock,
}: {
	item: AcceptedPeerItem;
	isBusy: boolean;
	activeActionKey: string | null;
	isEditing: boolean;
	nicknameDraft: string;
	onNicknameDraftChange: (value: string) => void;
	onStartEditNickname: (peerUserId: string, current: string | null) => void;
	onCancelEditNickname: () => void;
	onSaveNickname: (peerUserId: string) => void;
	onRemove: (peerUserId: string) => void;
	onBlock: (peerUserId: string) => void;
}) {
	const removing = activeActionKey === `remove:${item.peer.id}`;
	const blocking = activeActionKey === `block:${item.peer.id}`;
	const savingNick = activeActionKey === `nickname:${item.peer.id}`;
	const badge = getPeerBalanceBadge(item.netBalance);

	const handleSubmit = (e: FormEvent) => {
		e.preventDefault();
		onSaveNickname(item.peer.id);
	};

	return (
		<li className="space-y-2.5 py-3.5 first:pt-1 last:pb-0">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="min-w-0">
					<p className="truncate text-sm font-bold text-[var(--paper-ink)]">
						{item.displayName}
						{item.nickname ? (
							<span className="ml-1.5 text-xs font-normal text-[var(--paper-muted)]">
								({item.peer.name})
							</span>
						) : null}
					</p>
					<p className="truncate text-xs text-[var(--paper-muted)]">
						@{item.peer.handle}
						{item.openTabCount > 0
							? ` · ${item.openTabCount} open tab${item.openTabCount === 1 ? "" : "s"}`
							: ""}
					</p>
				</div>

				<span
					className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ${badge.className}`}
				>
					{badge.label}
				</span>
			</div>

			{isEditing ? (
				<form
					onSubmit={handleSubmit}
					className="flex flex-wrap items-center gap-2"
				>
					<input
						type="text"
						aria-label={`Nickname for ${item.peer.name}`}
						maxLength={80}
						placeholder="Custom nickname (leave empty to clear)"
						value={nicknameDraft}
						onChange={(e) => onNicknameDraftChange(e.target.value)}
						className="min-w-0 flex-1 rounded-lg border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-1.5 text-xs text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
					/>
					<button
						type="submit"
						disabled={isBusy}
						className="inline-flex items-center gap-1 rounded-full bg-[var(--paper-ink)] px-3 py-1.5 text-xs font-semibold text-[var(--paper)] transition hover:opacity-90 disabled:opacity-55"
					>
						{savingNick ? (
							<Loader2 className="h-3 w-3 animate-spin" />
						) : (
							<Check className="h-3 w-3" />
						)}
						Save
					</button>
					<button
						type="button"
						disabled={isBusy}
						onClick={onCancelEditNickname}
						className="rounded-full px-2.5 py-1.5 text-xs font-semibold text-[var(--paper-muted)] transition hover:bg-black/5 dark:hover:bg-white/10"
					>
						Cancel
					</button>
				</form>
			) : (
				<div className="flex flex-wrap items-center gap-1.5">
					<button
						type="button"
						disabled={isBusy}
						onClick={() => onStartEditNickname(item.peer.id, item.nickname)}
						className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-1 text-[11px] font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)] disabled:opacity-55"
					>
						<Pencil className="h-3 w-3" />
						Edit nickname
					</button>

					<button
						type="button"
						disabled={isBusy}
						onClick={() => onRemove(item.peer.id)}
						className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-1 text-[11px] font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)] disabled:opacity-55"
					>
						{removing ? (
							<Loader2 className="h-3 w-3 animate-spin" />
						) : (
							<UserMinus className="h-3 w-3" />
						)}
						Remove
					</button>

					<button
						type="button"
						disabled={isBusy}
						onClick={() => onBlock(item.peer.id)}
						className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/5 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-500/10 disabled:opacity-55 dark:text-rose-300"
					>
						{blocking ? (
							<Loader2 className="h-3 w-3 animate-spin" />
						) : (
							<Ban className="h-3 w-3" />
						)}
						Block
					</button>
				</div>
			)}
		</li>
	);
}

export function ConnectedPeersSection({
	peers,
	isBusy,
	activeActionKey,
	editingNicknameUserId,
	nicknameDraft,
	onOpenConnect,
	onNicknameDraftChange,
	onStartEditNickname,
	onCancelEditNickname,
	onSaveNickname,
	onRemove,
	onBlock,
}: {
	peers: AcceptedPeerItem[];
	isBusy: boolean;
	activeActionKey: string | null;
	editingNicknameUserId: string | null;
	nicknameDraft: string;
	onOpenConnect: () => void;
	onNicknameDraftChange: (value: string) => void;
	onStartEditNickname: (peerUserId: string, current: string | null) => void;
	onCancelEditNickname: () => void;
	onSaveNickname: (peerUserId: string) => void;
	onRemove: (peerUserId: string) => void;
	onBlock: (peerUserId: string) => void;
}) {
	return (
		<ReceiptPaper
			paperStyle="receipt"
			tornBottom
			animateEntry={false}
			ariaLabel="Connected peers"
			bodyClassName="px-6 py-5"
		>
			<div className="flex items-center justify-between gap-2">
				<h2 className="hand-display text-2xl font-bold tracking-tight">
					Connected peers ({peers.length})
				</h2>
			</div>

			{peers.length === 0 ? (
				<div className="mt-4 rounded-xl border border-dashed border-[var(--paper-border-strong)] px-4 py-6 text-center">
					<p className="text-sm font-semibold text-[var(--paper-ink)]">
						No connected peers yet
					</p>
					<p className="mt-1 text-xs text-[var(--paper-muted)]">
						Find a friend by @handle or share an invite link to start keeping
						tabs together.
					</p>
					<button
						type="button"
						onClick={onOpenConnect}
						className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-4 py-2 text-xs font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
					>
						<UserPlus className="h-3.5 w-3.5" />
						Connect a friend
					</button>
				</div>
			) : (
				<ul
					aria-label="Connected peers list"
					className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
				>
					{peers.map((item) => (
						<ConnectedPeerRow
							key={item.connectionId}
							item={item}
							isBusy={isBusy}
							activeActionKey={activeActionKey}
							isEditing={editingNicknameUserId === item.peer.id}
							nicknameDraft={nicknameDraft}
							onNicknameDraftChange={onNicknameDraftChange}
							onStartEditNickname={onStartEditNickname}
							onCancelEditNickname={onCancelEditNickname}
							onSaveNickname={onSaveNickname}
							onRemove={onRemove}
							onBlock={onBlock}
						/>
					))}
				</ul>
			)}
		</ReceiptPaper>
	);
}

export function OutgoingPeerRequestsSection({
	requests,
	isBusy,
	activeActionKey,
	onCancel,
}: {
	requests: PeerRequestItem[];
	isBusy: boolean;
	activeActionKey: string | null;
	onCancel: (connectionId: string) => void;
}) {
	if (requests.length === 0) return null;

	return (
		<ReceiptPaper
			paperStyle="notebook"
			animateEntry={false}
			ariaLabel="Outgoing requests"
			bodyClassName="px-6 py-5"
		>
			<h2 className="hand-display text-2xl font-bold tracking-tight">
				Outgoing requests ({requests.length})
			</h2>
			<ul
				aria-label="Outgoing peer requests"
				className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
			>
				{requests.map((req) => {
					const cancelling = activeActionKey === `cancel:${req.connectionId}`;
					return (
						<li
							key={req.connectionId}
							className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
						>
							<div className="min-w-0">
								<p className="truncate text-sm font-semibold text-[var(--paper-ink)]">
									{req.peer.name}
								</p>
								<p className="truncate text-xs text-[var(--paper-muted)]">
									@{req.peer.handle} · Pending
								</p>
							</div>

							<button
								type="button"
								disabled={isBusy}
								onClick={() => onCancel(req.connectionId)}
								className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)] disabled:opacity-55"
							>
								{cancelling ? (
									<Loader2 className="h-3.5 w-3.5 animate-spin" />
								) : (
									<X className="h-3.5 w-3.5" />
								)}
								Cancel
							</button>
						</li>
					);
				})}
			</ul>
		</ReceiptPaper>
	);
}

export function ActiveInvitesSection({
	invites,
	isBusy,
	activeActionKey,
	onRevoke,
}: {
	invites: PeerInviteItem[];
	isBusy: boolean;
	activeActionKey: string | null;
	onRevoke: (inviteId: string) => void;
}) {
	if (invites.length === 0) return null;

	return (
		<ReceiptPaper
			paperStyle="notebook"
			animateEntry={false}
			ariaLabel="Active invite links"
			bodyClassName="px-6 py-5"
		>
			<div className="flex items-center justify-between gap-2">
				<h2 className="hand-display text-2xl font-bold tracking-tight">
					Active invite links ({invites.length})
				</h2>
				<Link2 className="h-4 w-4 text-[var(--paper-muted)]" />
			</div>
			<ul
				aria-label="Active invite links list"
				className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
			>
				{invites.map((inv) => {
					const revoking = activeActionKey === `invite:revoke:${inv.id}`;
					return (
						<li
							key={inv.id}
							className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
						>
							<div className="min-w-0">
								<p className="truncate text-sm font-semibold text-[var(--paper-ink)]">
									{inv.inviteeLabel ?? "Single-use invite link"}
								</p>
								<p className="truncate text-xs text-[var(--paper-muted)]">
									Expires {formatInviteExpiryDate(inv.expiresAt)}
								</p>
							</div>

							<button
								type="button"
								disabled={isBusy}
								onClick={() => onRevoke(inv.id)}
								className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/5 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/10 disabled:opacity-55 dark:text-rose-300"
							>
								{revoking ? (
									<Loader2 className="h-3.5 w-3.5 animate-spin" />
								) : (
									<Trash2 className="h-3.5 w-3.5" />
								)}
								Revoke
							</button>
						</li>
					);
				})}
			</ul>
		</ReceiptPaper>
	);
}

export function BlockedPeersSection({
	blocked,
	isBusy,
	activeActionKey,
	onUnblock,
}: {
	blocked: BlockedPeerItem[];
	isBusy: boolean;
	activeActionKey: string | null;
	onUnblock: (peerUserId: string) => void;
}) {
	if (blocked.length === 0) return null;

	return (
		<ReceiptPaper
			paperStyle="notebook"
			animateEntry={false}
			ariaLabel="Blocked peers"
			bodyClassName="px-6 py-5"
		>
			<h2 className="hand-display text-2xl font-bold tracking-tight">
				Blocked peers ({blocked.length})
			</h2>
			<ul
				aria-label="Blocked peers list"
				className="mt-3 divide-y divide-dashed divide-[var(--paper-border-strong)]"
			>
				{blocked.map((item) => {
					const unblocking = activeActionKey === `unblock:${item.peer.id}`;
					return (
						<li
							key={item.connectionId}
							className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
						>
							<div className="min-w-0">
								<p className="truncate text-sm font-semibold text-[var(--paper-ink)]">
									{item.peer.name}
								</p>
								<p className="truncate text-xs text-[var(--paper-muted)]">
									@{item.peer.handle}
								</p>
							</div>

							<button
								type="button"
								disabled={isBusy}
								onClick={() => onUnblock(item.peer.id)}
								className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-ink)] transition hover:bg-black/5 disabled:opacity-55 dark:hover:bg-white/10"
							>
								{unblocking ? (
									<Loader2 className="h-3.5 w-3.5 animate-spin" />
								) : (
									<ShieldCheck className="h-3.5 w-3.5" />
								)}
								Unblock
							</button>
						</li>
					);
				})}
			</ul>
		</ReceiptPaper>
	);
}
