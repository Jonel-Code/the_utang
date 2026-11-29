import { Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	Loader2,
	LogOut,
	Moon,
	Plus,
	Sun,
	UserPlus,
	Users,
} from "lucide-react";
import {
	useLedgerScreen,
	useLedgerScreenShallow,
} from "./LedgerScreenProvider";

/**
 * Top desk navigation, quick actions, theme toggle, signed-in user badge, and sign out.
 * Consumes scoped `LedgerScreenStore` directly — zero props required.
 */
export function AppDeskHeader() {
	const screen = useLedgerScreen();
	const {
		activeUser,
		pendingPeerRequestCount,
		isDark,
		isDeskLoading,
		isRouteLoading,
	} = useLedgerScreenShallow((s) => ({
		activeUser: s.overview.activeUser,
		pendingPeerRequestCount: s.overview.pendingPeerRequestCount ?? 0,
		isDark: s.isDark,
		isDeskLoading: s.isRouteLoading || s.activeNetworkLabel !== null,
		isRouteLoading: s.isRouteLoading,
	}));

	return (
		<header className="space-y-3 px-1">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Link
					to="/"
					className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
				>
					<ArrowLeft className="h-3.5 w-3.5" />
					Peer Borrow
				</Link>

				<div className="flex flex-wrap items-center gap-1.5">
					<Link
						to="/app/peers"
						className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-ink)] shadow-2xs transition hover:-translate-y-0.5"
					>
						<Users className="h-3.5 w-3.5" />
						<span>Peers</span>
						{pendingPeerRequestCount > 0 ? (
							<span
								title={`${pendingPeerRequestCount} pending peer request${pendingPeerRequestCount === 1 ? "" : "s"}`}
								className="inline-flex min-w-4 items-center justify-center rounded-full bg-[var(--stamp-green)] px-1.5 py-0.5 text-[10px] leading-none font-bold text-white"
							>
								{pendingPeerRequestCount}
								<span className="sr-only">
									{" "}
									pending peer request
									{pendingPeerRequestCount === 1 ? "" : "s"}
								</span>
							</span>
						) : null}
					</Link>

					<button
						type="button"
						disabled={isDeskLoading}
						onClick={screen.openConnectPeer}
						className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-ink)] shadow-2xs transition hover:-translate-y-0.5 disabled:opacity-55"
						title="Connect peer"
					>
						<UserPlus className="h-3.5 w-3.5" />
						<span>Connect peer</span>
					</button>

					<button
						type="button"
						disabled={isDeskLoading}
						onClick={screen.openNewEntry}
						className="inline-flex items-center gap-1 rounded-full bg-[var(--paper-ink)] px-3.5 py-1.5 text-xs font-semibold text-[var(--paper)] shadow-2xs transition hover:-translate-y-0.5 hover:opacity-95 disabled:opacity-55"
					>
						<Plus className="h-3.5 w-3.5" />
						New slip
					</button>

					<button
						type="button"
						onClick={screen.toggleTheme}
						aria-label={isDark ? "Switch to light desk" : "Switch to dark desk"}
						className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] text-[var(--paper-ink)] shadow-2xs transition hover:-translate-y-0.5"
					>
						{isDark ? (
							<Sun className="h-3.5 w-3.5" />
						) : (
							<Moon className="h-3.5 w-3.5" />
						)}
					</button>
				</div>
			</div>

			<div className="flex flex-wrap items-end justify-between gap-3">
				<h1 className="hand-display text-4xl leading-none font-bold tracking-tight text-[var(--paper-ink)]">
					With friends
				</h1>

				<div className="flex flex-wrap items-center gap-2">
					<div
						className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs shadow-2xs transition-opacity ${
							isRouteLoading ? "opacity-75" : ""
						}`}
					>
						{isRouteLoading ? (
							<Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--stamp-green)]" />
						) : null}
						<span className="font-semibold text-[var(--paper-ink)]">
							{activeUser.name}
						</span>
						<span className="text-[var(--paper-muted)]">
							@{activeUser.handle}
						</span>
					</div>

					<button
						type="button"
						disabled={isDeskLoading}
						onClick={() => void screen.signOut()}
						aria-label="Sign out"
						className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-muted)] shadow-2xs transition hover:-translate-y-0.5 hover:text-[var(--paper-ink)] disabled:opacity-55"
					>
						<LogOut className="h-3.5 w-3.5" />
						<span>Sign out</span>
					</button>
				</div>
			</div>
		</header>
	);
}
