import { createFileRoute, Link } from "@tanstack/react-router";
import {
	ArrowRight,
	Check,
	Handshake,
	ReceiptText,
	Sparkles,
	Split,
} from "lucide-react";
import { ReceiptPaper } from "#/components/shared";
import { getCachedSession } from "#/lib/sessionCache.ts";
import { getSessionFn } from "#/server/index.ts";

export const Route = createFileRoute("/")({
	loader: () => getCachedSession(() => getSessionFn()),
	component: Home,
});

function Home() {
	const { user } = Route.useLoaderData();

	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
			<main className="page-stage mx-auto flex max-w-2xl flex-col gap-6 px-4 py-12 sm:py-16">
				<header className="flex items-center justify-between px-1">
					<span className="hand-display text-2xl font-bold tracking-tight">
						Peer Borrow
					</span>
					<div className="flex items-center gap-2">
						<Link
							to="/try"
							className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--stamp-warm)]/60 bg-amber-500/10 px-3.5 py-1.5 text-sm font-semibold text-[var(--stamp-warm)] transition hover:-translate-y-0.5 hover:bg-amber-500/15"
						>
							<Sparkles className="h-3.5 w-3.5" />
							Try it out
						</Link>
						{user ? (
							<Link
								to="/app"
								className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-4 py-1.5 text-sm font-semibold text-[var(--paper-ink)] shadow-xs transition hover:-translate-y-0.5 hover:shadow-sm"
							>
								Open ledger (@{user.handle})
								<ArrowRight className="h-3.5 w-3.5" />
							</Link>
						) : (
							<>
								<Link
									to="/login"
									className="rounded-full px-3.5 py-1.5 text-sm font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
								>
									Sign in
								</Link>
								<Link
									to="/signup"
									className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-4 py-1.5 text-sm font-semibold text-[var(--paper-ink)] shadow-xs transition hover:-translate-y-0.5 hover:shadow-sm"
								>
									Get started
									<ArrowRight className="h-3.5 w-3.5" />
								</Link>
							</>
						)}
					</div>
				</header>

				<ReceiptPaper
					paperStyle="sticky"
					animateEntry={false}
					ariaLabel="Peer Borrow introduction"
					className="-rotate-[0.4deg]"
					bodyClassName="px-7 py-8 sm:px-9 sm:py-10"
				>
					<p className="text-xs font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
						Friendly IOU Notebook
					</p>
					<h1 className="hand-display mt-2 text-5xl leading-[1.05] font-bold tracking-tight sm:text-6xl">
						Keep tabs <span className="highlighter-yellow">with friends</span>,
						without the awkwardness.
					</h1>
					<p className="mt-4 max-w-lg text-base leading-relaxed text-[var(--paper-muted)]">
						Split dinner, front concert tickets, or lend cash for a weekend
						trip. Write a quick slip, let your friend stamp okay, and cross it
						off as they pay back in chunks.
					</p>

					<div className="mt-7 flex flex-wrap items-center gap-3">
						{user ? (
							<Link
								to="/app"
								className="inline-flex items-center gap-2 rounded-full bg-[var(--paper-ink)] px-6 py-3 text-sm font-semibold text-[var(--paper)] shadow-sm transition hover:-translate-y-0.5 hover:opacity-95"
							>
								Open your ledger
								<ArrowRight className="h-4 w-4" />
							</Link>
						) : (
							<>
								<Link
									to="/signup"
									className="inline-flex items-center gap-2 rounded-full bg-[var(--paper-ink)] px-6 py-3 text-sm font-semibold text-[var(--paper)] shadow-sm transition hover:-translate-y-0.5 hover:opacity-95"
								>
									Create your book
									<ArrowRight className="h-4 w-4" />
								</Link>
								<Link
									to="/login"
									className="inline-flex items-center gap-2 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-5 py-3 text-sm font-semibold text-[var(--paper-ink)] transition hover:-translate-y-0.5"
								>
									Sign in
								</Link>
							</>
						)}
						<Link
							to="/try"
							className="inline-flex items-center gap-2 rounded-full border border-dashed border-[var(--stamp-warm)]/60 bg-amber-500/10 px-5 py-3 text-sm font-semibold text-[var(--stamp-warm)] transition hover:-translate-y-0.5 hover:bg-amber-500/15"
						>
							<Sparkles className="h-4 w-4" />
							Try it out (no sign-up)
						</Link>
					</div>
				</ReceiptPaper>

				<ReceiptPaper
					paperStyle="notebook"
					animateEntry={false}
					ariaLabel="How Peer Borrow works"
					bodyClassName="px-7 py-7 sm:px-9"
				>
					<h2 className="hand-display text-3xl font-bold tracking-tight">
						How it works
					</h2>
					<div className="mt-5 grid gap-5 sm:grid-cols-3">
						<div className="space-y-1.5">
							<div className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-500/15 text-[var(--stamp-warm)]">
								<ReceiptText className="h-4 w-4" />
							</div>
							<h3 className="text-sm font-bold">1. Jot a slip</h3>
							<p className="text-xs leading-relaxed text-[var(--paper-muted)]">
								Log what you lent, borrowed, or paid back with a short note.
							</p>
						</div>

						<div className="space-y-1.5">
							<div className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-[var(--stamp-green)]">
								<Handshake className="h-4 w-4" />
							</div>
							<h3 className="text-sm font-bold">2. Both agree</h3>
							<p className="text-xs leading-relaxed text-[var(--paper-muted)]">
								Your friend gets a receipt card to approve or turn down before
								it enters the book.
							</p>
						</div>

						<div className="space-y-1.5">
							<div className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
								<Split className="h-4 w-4" />
							</div>
							<h3 className="text-sm font-bold">3. Settle in chunks</h3>
							<p className="text-xs leading-relaxed text-[var(--paper-muted)]">
								Record partial repayments anytime until the bar hits 100% and
								gets penciled off.
							</p>
						</div>
					</div>

					<div className="mt-6 flex items-center gap-2 border-t border-dashed border-[var(--paper-border-strong)] pt-4 text-xs text-[var(--paper-muted)]">
						<Check className="h-3.5 w-3.5 text-[var(--stamp-green)]" />
						<span>
							Private peer-only ledgers backed by Postgres & signed sessions.
						</span>
					</div>
				</ReceiptPaper>
			</main>
		</div>
	);
}
