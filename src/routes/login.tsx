import {
	createFileRoute,
	Link,
	redirect,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import { Loader2, LogIn, Sparkles } from "lucide-react";
import { type FormEvent, useState } from "react";
import { AuthPaperShell, GoogleSignInButton } from "#/components/shared";
import { getErrorMessage } from "#/components/shared/utils/formatters";
import {
	type AuthRedirectSearch,
	getAuthErrorMessage,
	resolvePostAuthDestination,
	validateAuthSearch,
} from "#/lib/authRedirect.ts";
import { redirectToSandboxInDemoBuild } from "#/lib/demoBuild.ts";
import { getCachedSession, setCachedSession } from "#/lib/sessionCache.ts";
import { getAuthConfigFn, getSessionFn, loginFn } from "#/server/index.ts";

export type LoginSearch = AuthRedirectSearch;

export const Route = createFileRoute("/login")({
	validateSearch: validateAuthSearch,
	beforeLoad: async ({ search }) => {
		redirectToSandboxInDemoBuild();
		const { user } = await getCachedSession(() => getSessionFn());
		if (user) {
			throw redirect({ href: resolvePostAuthDestination(search) });
		}
	},
	loader: () => getAuthConfigFn(),
	component: LoginPage,
});

function LoginPage() {
	const search = Route.useSearch();
	const authConfig = Route.useLoaderData();
	const router = useRouter();
	const navigate = useNavigate();
	const [identifier, setIdentifier] = useState("");
	const [password, setPassword] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(() =>
		getAuthErrorMessage(search.error),
	);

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
			await navigate({
				href: resolvePostAuthDestination(search),
				replace: true,
			});
		} catch (err) {
			setError(
				getErrorMessage(err, "Could not sign in. Check your credentials."),
			);
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<AuthPaperShell
			paperStyle="receipt"
			tornBottom
			ariaLabel="Sign in to Peer Borrow"
			isBusy={isSubmitting}
		>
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

			{authConfig.googleEnabled ? (
				<div className="mt-6 space-y-3">
					<GoogleSignInButton search={search} />
					{!authConfig.passwordEnabled ? (
						<p className="text-center text-xs text-[var(--paper-muted)]">
							New or returning — your Google account signs you right in.
						</p>
					) : null}
				</div>
			) : null}

			{authConfig.googleEnabled && authConfig.passwordEnabled ? (
				<div className="my-5 flex items-center gap-3">
					<div className="h-px flex-1 border-t border-dashed border-[var(--paper-border-strong)]" />
					<span className="text-[11px] font-semibold tracking-wider text-[var(--paper-muted)] uppercase">
						or with email
					</span>
					<div className="h-px flex-1 border-t border-dashed border-[var(--paper-border-strong)]" />
				</div>
			) : null}

			{!authConfig.passwordEnabled && error ? (
				<p
					role="alert"
					className="mt-4 rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
				>
					{error}
				</p>
			) : null}

			{!authConfig.googleEnabled && !authConfig.passwordEnabled ? (
				<p
					role="alert"
					className="mt-6 rounded-lg bg-amber-500/10 px-3 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300"
				>
					No sign-in provider is currently configured. Set{" "}
					<code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> or
					enable password auth.
				</p>
			) : null}

			{authConfig.passwordEnabled ? (
				<>
					<form
						onSubmit={handleSubmit}
						className={
							authConfig.googleEnabled ? "space-y-4" : "mt-6 space-y-4"
						}
					>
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
				</>
			) : null}

			<div className="mt-4 text-center">
				<Link
					to="/try"
					className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--stamp-warm)] transition hover:underline hover:underline-offset-2"
				>
					<Sparkles className="h-3.5 w-3.5" />
					Or try it out in your browser (no account needed)
				</Link>
			</div>
		</AuthPaperShell>
	);
}
