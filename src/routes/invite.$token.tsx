import {
	createFileRoute,
	Link,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import {
	AlertCircle,
	ArrowLeft,
	Loader2,
	LogIn,
	UserCheck,
	UserPlus,
} from "lucide-react";
import { useState } from "react";
import { ReceiptPaper } from "#/components/shared";
import {
	acceptPeerInviteFn,
	getSessionFn,
	previewPeerInviteFn,
} from "#/server/index.ts";
import type { PeerInvitePreview } from "#/server/services/peer.service.ts";

interface InviteLoaderData {
	token: string;
	user: {
		id: string;
		name: string;
		handle: string;
	} | null;
	preview: PeerInvitePreview | null;
	errorMessage: string | null;
}

export const Route = createFileRoute("/invite/$token")({
	staleTime: 0,
	gcTime: 0,
	loader: async ({ params }): Promise<InviteLoaderData> => {
		const sessionPromise = getSessionFn().catch(() => ({ user: null }));
		let preview: PeerInvitePreview | null = null;
		let errorMessage: string | null = null;

		try {
			preview = await previewPeerInviteFn({ data: { token: params.token } });
		} catch (err) {
			errorMessage =
				err instanceof Error && err.message
					? err.message
					: "This invite link is invalid or no longer available.";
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
			setAcceptError(
				err instanceof Error && err.message
					? err.message
					: "Could not accept invite link.",
			);
		} finally {
			setIsAccepting(false);
		}
	};

	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
			<main className="page-stage mx-auto flex max-w-md flex-col gap-5 px-4 py-12 sm:py-16">
				<Link
					to={user ? "/app" : "/"}
					className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
				>
					<ArrowLeft className="h-3.5 w-3.5" />
					{user ? "Back to ledger" : "Peer Borrow"}
				</Link>

				{!canAccept || !preview ? (
					<ReceiptPaper
						paperStyle="receipt"
						tornBottom={false}
						enableShader={false}
						animateEntry={false}
						ariaLabel="Invite link unavailable"
						bodyClassName="px-7 py-8"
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
					</ReceiptPaper>
				) : (
					<ReceiptPaper
						paperStyle="sticky"
						enableShader={false}
						animateEntry={false}
						ariaLabel="Peer Borrow invitation"
						ariaBusy={isAccepting}
						bodyClassName="relative overflow-hidden px-7 py-8"
					>
						{isAccepting ? (
							<div
								aria-hidden="true"
								className="ink-loader-bar absolute inset-x-0 top-0 h-1"
							/>
						) : null}

						<p className="text-[11px] font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
							Peer invite
						</p>
						<h1 className="hand-display mt-1 text-4xl font-bold tracking-tight">
							You&apos;re invited
						</h1>

						<p className="mt-3 text-sm leading-relaxed text-[var(--paper-ink)]">
							<span className="font-bold">{preview.inviterName}</span> (
							<span className="font-semibold">@{preview.inviterHandle}</span>)
							invited you to Peer Borrow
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
							{user ? (
								isOwnInvite ? (
									<>
										<p className="text-xs text-[var(--paper-muted)]">
											This is your own invite link. Share it with a friend so
											they can connect with you.
										</p>
										<Link
											to="/app/peers"
											className="inline-flex w-full items-center justify-center rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-sm font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
										>
											Manage peers
										</Link>
									</>
								) : (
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
								)
							) : (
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
							)}
						</div>
					</ReceiptPaper>
				)}
			</main>
		</div>
	);
}
