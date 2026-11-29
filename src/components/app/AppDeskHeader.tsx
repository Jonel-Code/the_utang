import { Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	Loader2,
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
 * Top desk navigation, quick actions, theme toggle, and active user switcher.
 * Consumes scoped `LedgerScreenStore` directly — zero props required.
 */
export function AppDeskHeader() {
	const screen = useLedgerScreen();
	const { activeUserId, users, isDark, isDeskLoading, isRouteLoading } =
		useLedgerScreenShallow((s) => ({
			activeUserId: s.overview.activeUser.id,
			users: s.overview.users,
			isDark: s.isDark,
			isDeskLoading: s.isRouteLoading || s.activeNetworkLabel !== null,
			isRouteLoading: s.isRouteLoading,
		}));

	return (
		<header className="space-y-3 px-1">
			<div className="flex items-center justify-between gap-2">
				<Link
					to="/"
					className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
				>
					<ArrowLeft className="h-3.5 w-3.5" />
					Peer Borrow
				</Link>

				<div className="flex items-center gap-1.5">
					<button
						type="button"
						disabled={isDeskLoading}
						onClick={screen.openAddFriend}
						className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--paper-ink)] shadow-2xs transition hover:-translate-y-0.5 disabled:opacity-55"
						title="Add a friend"
					>
						<UserPlus className="h-3.5 w-3.5" />
						<span className="hidden sm:inline">Add friend</span>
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

				<label
					className={`inline-flex items-center gap-2 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs shadow-2xs transition-opacity ${
						isRouteLoading ? "opacity-75" : ""
					}`}
				>
					{isRouteLoading ? (
						<Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--stamp-green)]" />
					) : (
						<Users className="h-3.5 w-3.5 text-[var(--paper-muted)]" />
					)}
					<span className="text-[var(--paper-muted)]">
						{isRouteLoading ? "Switching…" : "Viewing as"}
					</span>
					<select
						aria-label="Switch active user"
						value={activeUserId}
						disabled={isDeskLoading}
						onChange={(e) => screen.switchUser(e.target.value)}
						className="cursor-pointer bg-transparent pr-1 font-bold text-[var(--paper-ink)] outline-none disabled:cursor-wait"
					>
						{users.map((user) => (
							<option
								key={user.id}
								value={user.id}
								className="bg-[var(--paper)] text-[var(--paper-ink)]"
							>
								{user.name} (@{user.handle})
							</option>
						))}
					</select>
				</label>
			</div>
		</header>
	);
}
