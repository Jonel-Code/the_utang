import {
	createFileRoute,
	Link,
	redirect,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import { ArrowLeft, Loader2, LogIn } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ReceiptPaper } from "#/components/shared";
import { getCachedSession, setCachedSession } from "#/lib/sessionCache.ts";
import { getSessionFn, loginFn } from "#/server/index.ts";

export interface LoginSearch {
	redirect?: string;
	invite?: string;
}

function sanitizeRedirect(raw: unknown): string | undefined {
	if (typeof raw !== "string") return undefined;
	const trimmed = raw.trim();
	if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
	return trimmed;
}

export const Route = createFileRoute("/login")({
	validateSearch: (search: Record<string, unknown>): LoginSearch => ({
		redirect: sanitizeRedirect(search.redirect),
		invite:
			typeof search.invite === "string" && search.invite.trim()
				? search.invite.trim()
				: undefined,
	}),
	beforeLoad: async ({ search }) => {
		const { user } = await getCachedSession(() => getSessionFn());
		if (user) {
			const destination = search.invite
				? `/invite/${encodeURIComponent(search.invite)}`
				: (search.redirect ?? "/app");
			throw redirect({ href: destination });
		}
	},
	component: LoginPage,
});

function LoginPage() {
	const search = Route.useSearch();
	const router = useRouter();
	const navigate = useNavigate();
	const [identifier, setIdentifier] = useState("");
	const [password, setPassword] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault();
		setError(null);
		setIsSubmitting(true);
		try {
			const res = await loginFn({
				data: {
					identifier: identifier.trim(),
					password,
				},
			});
			setCachedSession(res.user);
			router.clearCache();
			const destination = search.invite
				? `/invite/${encodeURIComponent(search.invite)}`
				: (search.redirect ?? "/app");
			await navigate({ href: destination, replace: true });
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Could not sign in. Check your credentials.",
			);
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
			<main className="page-stage mx-auto flex max-w-md flex-col gap-5 px-4 py-12 sm:py-16">
				<Link
					to="/"
					className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
				>
					<ArrowLeft className="h-3.5 w-3.5" />
					Peer Borrow
				</Link>

				<ReceiptPaper
					paperStyle="receipt"
					tornBottom={false}
					enableShader={false}
					animateEntry={false}
					ariaLabel="Sign in to Peer Borrow"
					ariaBusy={isSubmitting}
					bodyClassName="relative overflow-hidden px-7 py-8"
				>
					{isSubmitting ? (
						<div
							aria-hidden="true"
							className="ink-loader-bar absolute inset-x-0 top-0 h-1"
						/>
					) : null}

					<p className="text-[11px] font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
						Welcome back
					</p>
					<h1 className="hand-display mt-1 text-4xl font-bold tracking-tight">
						Sign in to your book
					</h1>
					{search.invite ? (
						<p className="mt-2 rounded-lg border border-dashed border-[var(--stamp-green)]/45 bg-[var(--stamp-green)]/10 px-3 py-2 text-xs text-[var(--paper-ink)]">
							Sign in to accept your friend&apos;s invite link.
						</p>
					) : null}

					<form onSubmit={handleSubmit} className="mt-6 space-y-4">
						<div>
							<label
								htmlFor="login-identifier"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Email or @handle
							</label>
							<input
								id="login-identifier"
								name="identifier"
								type="text"
								autoComplete="username"
								placeholder="alex@example.com or @alex"
								value={identifier}
								onChange={(e) => setIdentifier(e.target.value)}
								className="mt-1.5 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2.5 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
								required
							/>
						</div>

						<div>
							<label
								htmlFor="login-password"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Password
							</label>
							<input
								id="login-password"
								name="password"
								type="password"
								autoComplete="current-password"
								placeholder="••••••••"
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								className="mt-1.5 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2.5 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
								required
							/>
						</div>

						{error ? (
							<p
								role="alert"
								className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
							>
								{error}
							</p>
						) : null}

						<button
							type="submit"
							disabled={isSubmitting}
							className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-sm font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90 disabled:opacity-60"
						>
							{isSubmitting ? (
								<Loader2 className="h-4 w-4 animate-spin" />
							) : (
								<LogIn className="h-4 w-4" />
							)}
							{isSubmitting ? "Signing in…" : "Sign in"}
						</button>
					</form>

					<p className="mt-6 border-t border-dashed border-[var(--paper-border-strong)] pt-4 text-center text-xs text-[var(--paper-muted)]">
						New here?{" "}
						<Link
							to="/signup"
							search={{
								redirect: search.redirect,
								invite: search.invite,
							}}
							className="font-semibold text-[var(--paper-ink)] underline underline-offset-2"
						>
							Create an account
						</Link>
					</p>
				</ReceiptPaper>
			</main>
		</div>
	);
}
