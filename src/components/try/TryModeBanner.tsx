import { Link } from "@tanstack/react-router";
import { RotateCcw, Sparkles, UserRound } from "lucide-react";
import { useSyncExternalStore } from "react";
import { IS_DEMO_BUILD } from "#/lib/demoBuild.ts";
import { getTryModeBackend } from "#/lib/tryMode";

/**
 * Sticky browser-only sandbox toolbar mounted across `/try/*`.
 * Lets visitors switch demo personas to experience both sides of any slip or
 * peer request, or reset local browser state back to the seeded snapshot.
 */
export function TryModeBanner() {
	const backend = getTryModeBackend();
	useSyncExternalStore(backend.subscribe, backend.getVersion, () => 0);

	const activeUser = backend.getActiveUser();
	const personas = backend.getPersonas();

	return (
		<aside
			aria-label="Try it out sandbox controls"
			className="sticky top-0 z-40 border-b border-dashed border-[var(--paper-border-strong)] bg-[var(--paper)]/95 text-[var(--paper-ink)] backdrop-blur-xs"
		>
			<div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
				<div className="flex items-center gap-2">
					<span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-semibold text-[var(--stamp-warm)]">
						<Sparkles className="h-3 w-3" />
						Try it out
					</span>
					<span className="hidden text-[11px] text-[var(--paper-muted)] sm:inline">
						Browser-only · mocked locally
					</span>
				</div>

				<div className="flex flex-wrap items-center gap-1.5">
					<label
						htmlFor="try-mode-persona-select"
						className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--paper-muted)]"
					>
						<UserRound className="h-3 w-3" />
						<span className="sr-only sm:not-sr-only">Viewing as</span>
					</label>
					<select
						id="try-mode-persona-select"
						aria-label="Switch demo persona"
						value={activeUser.id}
						onChange={(e) => backend.switchPersona(e.target.value)}
						className="rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-1 text-xs font-semibold text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
					>
						{personas.map((persona) => (
							<option key={persona.id} value={persona.id}>
								{persona.name} (@{persona.handle})
							</option>
						))}
					</select>

					<button
						type="button"
						onClick={() => backend.reset()}
						title="Reset demo data to initial state"
						className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border-strong)] bg-[var(--paper)] px-2.5 py-1 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
					>
						<RotateCcw className="h-3 w-3" />
						<span>Reset</span>
					</button>

					{IS_DEMO_BUILD ? null : (
						<Link
							to="/signup"
							className="hidden rounded-full bg-[var(--paper-ink)] px-2.5 py-1 text-xs font-semibold text-[var(--paper)] transition hover:opacity-90 sm:inline-flex"
						>
							Sign up
						</Link>
					)}
				</div>
			</div>
		</aside>
	);
}
