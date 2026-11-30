import {
	createFileRoute,
	Link,
	redirect,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import { AlertCircle, Loader2, LogIn, UserCheck, UserPlus } from "lucide-react";
import { useState } from "react";
import { AuthPaperShell } from "#/components/shared";
import { getErrorMessage } from "#/components/shared/utils/formatters";
import { IS_DEMO_BUILD } from "#/lib/demoBuild.ts";
import { getCachedSession } from "#/lib/sessionCache.ts";
import {
	acceptPeerInviteFn,
	getSessionFn,
	previewPeerInviteFn,
} from "#/server/index.ts";
import type { PeerInvitePreview } from "#/server/services/peer.service.ts";

interface InviteViewer {
	id: string;
	name: string;
	handle: string;
}

interface InviteLoaderData {
	token: string;
	user: InviteViewer | null;
	preview: PeerInvitePreview | null;
	errorMessage: string | null;
}

export const Route = createFileRoute("/invite/$token")({
	staleTime: 0,
	gcTime: 0,
	beforeLoad: ({ params }) => {
		if (IS_DEMO_BUILD) {
			throw redirect({
				to: "/try/invite/$token",
				params: { token: params.token },
				replace: true,
			});
		}
	},
	loader: async ({ params }): Promise<InviteLoaderData> => {
		const sessionPromise = getCachedSession(() => getSessionFn()).catch(() => ({
			user: null,
		}));
		let preview: PeerInvitePreview | null = null;
		let errorMessage: string | null = null;

		try {
			preview = await previewPeerInviteFn({ data: { token: params.token } });
		} catch (err) {
			errorMessage = getErrorMessage(
				err,
				"This invite link is invalid or no longer available.",
			);
		}

		const session = await sessionPromise;
		return {
			token: params.token,
			user: session.user
				? {
						id: session.user.id,
						name: session.user.name,
						handle: session.user.handle,
					}
				: null,
			preview,
			errorMessage,
		};
	},
	component: InviteOnboardingPage,
});

function getUnavailableReason(
	preview: PeerInvitePreview | null,
	errorMessage: string | null,
): string {
	if (!preview) {
		return errorMessage ?? "This invite link is invalid or could not be found.";
	}
	if (preview.status === "accepted") {
		return "This invite link has already been used.";
	}
	if (preview.status === "revoked") {
		return "This invite link was revoked by its sender.";
	}
	if (preview.expired || preview.status === "expired") {
		return "This invite link has expired.";
	}
	return "This invite link is no longer available.";
}

function InviteActionArea({
	user,
	isOwnInvite,
	token,
	isAccepting,
	onAccept,
}: {
	user: InviteViewer | null;
	isOwnInvite: boolean;
	token: string;
	isAccepting: boolean;
	onAccept: () => void;
}) {
	if (!user) {
		return (
			<>
				<Link
					to="/signup"
					search={{ invite: token }}
					className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-sm font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
				>
					<UserPlus className="h-4 w-4" />
					Create account to connect
				</Link>
				<Link
					to="/login"
					search={{ invite: token }}
					className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-5 py-2.5 text-sm font-semibold text-[var(--paper-ink)] shadow-2xs transition hover:bg-black/5 dark:hover:bg-white/10"
				>
					<LogIn className="h-4 w-4" />
					Sign in to connect
				</Link>
			</>
		);
	}

	if (isOwnInvite) {
		return (
			<>
				<p className="text-xs text-[var(--paper-muted)]">
					This is your own invite link. Share it with a friend so they can
					connect with you.
				</p>
				<Link
					to="/app/peers"
					className="inline-flex w-full items-center justify-center rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-sm font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
				>
					Manage peers
				</Link>
			</>
		);
	}

	return (
		<>
			<p className="text-xs text-[var(--paper-muted)]">
				Signed in as{" "}
				<span className="font-semibold text-[var(--paper-ink)]">
					{user.name} (@{user.handle})
				</span>
			</p>
			<button
				type="button"
				disabled={isAccepting}
				onClick={onAccept}
				className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--stamp-green)] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-60"
			>
				{isAccepting ? (
					<Loader2 className="h-4 w-4 animate-spin" />
				) : (
					<UserCheck className="h-4 w-4" />
				)}
				{isAccepting ? "Connecting…" : "Accept & connect"}
			</button>
		</>
	);
}

function InviteOnboardingPage() {
	const { token, user, preview, errorMessage } = Route.useLoaderData();
	const router = useRouter();
	const navigate = useNavigate();
	const [isAccepting, setIsAccepting] = useState(false);
	const [acceptError, setAcceptError] = useState<string | null>(null);

	const canAccept = Boolean(preview?.canAccept);
	const isOwnInvite =
		Boolean(user && preview) &&
		user?.handle.toLowerCase() === preview?.inviterHandle.toLowerCase();

	const handleAccept = async () => {
		setAcceptError(null);
		setIsAccepting(true);
		try {
			await acceptPeerInviteFn({ data: { token } });
			router.clearCache();
			await navigate({ to: "/app", replace: true });
		} catch (err) {
			setAcceptError(getErrorMessage(err, "Could not accept invite link."));
		} finally {
			setIsAccepting(false);
		}
	};

	if (!canAccept || !preview) {
		return (
			<AuthPaperShell
				backTo={user ? "/app" : "/"}
				backLabel={user ? "Back to ledger" : "Peer Borrow"}
				paperStyle="receipt"
				tornBottom
				ariaLabel="Invite link unavailable"
			>
				<div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
					<AlertCircle className="h-5 w-5 shrink-0" />
					<p className="text-[11px] font-semibold tracking-widest uppercase">
						Invite unavailable
					</p>
				</div>

				<h1 className="hand-display mt-2 text-4xl font-bold tracking-tight">
					Invite link unavailable
				</h1>

				<p
					role="alert"
					className="mt-3 rounded-lg bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:text-rose-300"
				>
					{getUnavailableReason(preview, errorMessage)}
				</p>

				<div className="mt-6 border-t border-dashed border-[var(--paper-border-strong)] pt-4">
					<Link
						to={user ? "/app" : "/"}
						className="inline-flex w-full items-center justify-center rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-sm font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
					>
						{user ? "Go to your ledger" : "Go to Peer Borrow"}
					</Link>
				</div>
			</AuthPaperShell>
		);
	}

	return (
		<AuthPaperShell
			backTo={user ? "/app" : "/"}
			backLabel={user ? "Back to ledger" : "Peer Borrow"}
			paperStyle="sticky"
			ariaLabel="Peer Borrow invitation"
			isBusy={isAccepting}
		>
			<p className="text-[11px] font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
				Peer invite
			</p>
			<h1 className="hand-display mt-1 text-4xl font-bold tracking-tight">
				You&apos;re invited
			</h1>

			<p className="mt-3 text-sm leading-relaxed text-[var(--paper-ink)]">
				<span className="font-bold">{preview.inviterName}</span> (
				<span className="font-semibold">@{preview.inviterHandle}</span>) invited
				you to Peer Borrow
			</p>

			{preview.inviteeLabel ? (
				<p className="mt-3 rounded-lg border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2 text-xs text-[var(--paper-muted)]">
					Note:{" "}
					<span className="font-semibold text-[var(--paper-ink)]">
						{preview.inviteeLabel}
					</span>
				</p>
			) : null}

			{acceptError ? (
				<p
					role="alert"
					className="mt-4 rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
				>
					{acceptError}
				</p>
			) : null}

			<div className="mt-6 space-y-3 border-t border-dashed border-[var(--paper-border-strong)] pt-5">
				<InviteActionArea
					user={user}
					isOwnInvite={isOwnInvite}
					token={token}
					isAccepting={isAccepting}
					onAccept={() => void handleAccept()}
				/>
			</div>
		</AuthPaperShell>
	);
}
