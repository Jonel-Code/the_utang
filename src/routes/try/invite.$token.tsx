import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, Loader2, UserCheck } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AuthPaperShell } from "#/components/shared";
import { getErrorMessage } from "#/components/shared/utils/formatters";
import { getTryModeBackend } from "#/lib/tryMode";
import type { PeerInvitePreview } from "#/server/services/peer.types";

export const Route = createFileRoute("/try/invite/$token")({
	ssr: false,
	component: TryInvitePage,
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

function TryInvitePage() {
	const { token } = Route.useParams();
	const navigate = useNavigate();
	const backend = getTryModeBackend();
	const version = useSyncExternalStore(
		backend.subscribe,
		backend.getVersion,
		() => 0,
	);
	const user = backend.getActiveUser();

	const [preview, setPreview] = useState<PeerInvitePreview | null>(null);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [isLoading, setIsLoading] = useState(true);
	const [isAccepting, setIsAccepting] = useState(false);
	const [acceptError, setAcceptError] = useState<string | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `version` re-fetches the preview after persona switch / reset.
	useEffect(() => {
		let cancelled = false;
		setIsLoading(true);
		setErrorMessage(null);
		void backend
			.previewInvite(token)
			.then((res) => {
				if (!cancelled) {
					setPreview(res);
					setIsLoading(false);
				}
			})
			.catch((err) => {
				if (!cancelled) {
					setPreview(null);
					setErrorMessage(
						getErrorMessage(
							err,
							"This invite link is invalid or no longer available.",
						),
					);
					setIsLoading(false);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [backend, token, version]);

	const canAccept = Boolean(preview?.canAccept);
	const isOwnInvite =
		Boolean(preview) &&
		user.handle.toLowerCase() === preview?.inviterHandle.toLowerCase();

	const handleAccept = async () => {
		setAcceptError(null);
		setIsAccepting(true);
		try {
			await backend.acceptInvite(token);
			await navigate({ to: "/try", replace: true });
		} catch (err) {
			setAcceptError(getErrorMessage(err, "Could not accept invite link."));
		} finally {
			setIsAccepting(false);
		}
	};

	if (isLoading) {
		return (
			<AuthPaperShell
				backTo="/try"
				backLabel="Back to demo ledger"
				paperStyle="sticky"
				ariaLabel="Loading invite link"
				isBusy
			>
				<div className="flex items-center gap-2 text-sm text-[var(--paper-muted)]">
					<Loader2 className="h-4 w-4 animate-spin" />
					Checking invite link…
				</div>
			</AuthPaperShell>
		);
	}

	if (!canAccept || !preview) {
		return (
			<AuthPaperShell
				backTo="/try"
				backLabel="Back to demo ledger"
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
						to="/try"
						className="inline-flex w-full items-center justify-center rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-sm font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
					>
						Go to demo ledger
					</Link>
				</div>
			</AuthPaperShell>
		);
	}

	return (
		<AuthPaperShell
			backTo="/try"
			backLabel="Back to demo ledger"
			paperStyle="sticky"
			ariaLabel="Peer Borrow demo invitation"
			isBusy={isAccepting}
		>
			<p className="text-[11px] font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
				Peer invite · Sandbox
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
				{isOwnInvite ? (
					<>
						<p className="text-xs text-[var(--paper-muted)]">
							This is your own invite link. Switch personas in the top bar (e.g.
							to <span className="font-semibold">@jordan</span>) to test
							accepting it!
						</p>
						<Link
							to="/try/peers"
							className="inline-flex w-full items-center justify-center rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-sm font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
						>
							Manage peers
						</Link>
					</>
				) : (
					<>
						<p className="text-xs text-[var(--paper-muted)]">
							Viewing sandbox as{" "}
							<span className="font-semibold text-[var(--paper-ink)]">
								{user.name} (@{user.handle})
							</span>
						</p>
						<button
							type="button"
							disabled={isAccepting}
							onClick={() => void handleAccept()}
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
				)}
			</div>
		</AuthPaperShell>
	);
}
