import { ReceiptPaper } from "#/components/shared";

/**
 * Lightweight, zero-WebGL pending skeleton matching the `/app` ledger layout.
 * Paints immediately if a cold route load takes >120ms.
 */
export function LedgerPageSkeleton() {
	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
			<main className="page-stage mx-auto max-w-xl space-y-5 px-4 py-7 sm:py-10">
				<header className="space-y-3 px-1">
					<div className="flex items-center justify-between gap-2">
						<div className="h-4 w-24 animate-pulse rounded bg-black/10 dark:bg-white/10" />
						<div className="flex items-center gap-1.5">
							<div className="h-8 w-20 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />
							<div className="h-8 w-28 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />
							<div className="h-8 w-8 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />
						</div>
					</div>
					<div className="flex items-end justify-between gap-3">
						<div className="h-9 w-40 animate-pulse rounded bg-black/10 dark:bg-white/10" />
						<div className="h-7 w-44 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />
					</div>
				</header>

				<ReceiptPaper
					paperStyle="sticky"
					enableShader={false}
					animateEntry={false}
					ariaLabel="Loading balance summary"
					ariaBusy
					className="-rotate-[0.4deg]"
					bodyClassName="animate-pulse px-7 pt-8 pb-7"
				>
					<div className="space-y-3">
						<div className="h-5 w-40 rounded bg-black/10 dark:bg-white/10" />
						<div className="h-12 w-44 rounded bg-black/10 dark:bg-white/10" />
					</div>
					<div className="mt-6 grid grid-cols-2 gap-6 border-t border-dashed border-[var(--paper-border-strong)] pt-4">
						<div className="h-12 w-28 rounded bg-black/10 dark:bg-white/10" />
						<div className="h-12 w-28 rounded bg-black/10 dark:bg-white/10" />
					</div>
				</ReceiptPaper>

				<ReceiptPaper
					paperStyle="notebook"
					enableShader={false}
					animateEntry={false}
					ariaLabel="Loading notebook history"
					ariaBusy
					bodyClassName="animate-pulse space-y-4 px-6 py-6"
				>
					<div className="h-7 w-32 rounded bg-black/10 dark:bg-white/10" />
					<div className="space-y-3">
						<div className="h-14 w-full rounded-lg bg-black/8 dark:bg-white/8" />
						<div className="h-14 w-full rounded-lg bg-black/8 dark:bg-white/8" />
						<div className="h-14 w-full rounded-lg bg-black/8 dark:bg-white/8" />
					</div>
				</ReceiptPaper>
			</main>
		</div>
	);
}

/**
 * Lightweight, zero-WebGL pending skeleton matching the `/app/peers` directory layout.
 */
export function PeersPageSkeleton() {
	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
			<main className="page-stage mx-auto max-w-xl space-y-5 px-4 py-7 sm:py-10">
				<header className="space-y-3 px-1">
					<div className="flex items-center justify-between gap-2">
						<div className="h-4 w-28 animate-pulse rounded bg-black/10 dark:bg-white/10" />
						<div className="h-8 w-28 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />
					</div>
					<div className="flex items-end justify-between gap-2">
						<div className="space-y-2">
							<div className="h-9 w-28 animate-pulse rounded bg-black/10 dark:bg-white/10" />
							<div className="h-3.5 w-64 animate-pulse rounded bg-black/10 dark:bg-white/10" />
						</div>
						<div className="h-7 w-28 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />
					</div>
				</header>

				<ReceiptPaper
					paperStyle="notebook"
					enableShader={false}
					animateEntry={false}
					ariaLabel="Loading connected peers"
					ariaBusy
					bodyClassName="animate-pulse space-y-4 px-6 py-6"
				>
					<div className="h-7 w-44 rounded bg-black/10 dark:bg-white/10" />
					<div className="space-y-3">
						<div className="h-16 w-full rounded-lg bg-black/8 dark:bg-white/8" />
						<div className="h-16 w-full rounded-lg bg-black/8 dark:bg-white/8" />
						<div className="h-16 w-full rounded-lg bg-black/8 dark:bg-white/8" />
					</div>
				</ReceiptPaper>
			</main>
		</div>
	);
}
