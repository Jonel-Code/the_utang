import {
	createFileRoute,
	Link,
	redirect,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import { Check, Loader2, Sparkles, UserPlus } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { AuthPaperShell, GoogleSignInButton } from "#/components/shared";
import {
	getErrorMessage,
	normalizeHandleInput,
} from "#/components/shared/utils/formatters";
import {
	type AuthRedirectSearch,
	getAuthErrorMessage,
	resolvePostAuthDestination,
	slugifyHandle,
	validateAuthSearch,
} from "#/lib/authRedirect.ts";
import { redirectToSandboxInDemoBuild } from "#/lib/demoBuild.ts";
import { getCachedSession, setCachedSession } from "#/lib/sessionCache.ts";
import {
	checkHandleAvailabilityFn,
	getAuthConfigFn,
	getSessionFn,
	signupFn,
} from "#/server/index.ts";

export type SignupSearch = AuthRedirectSearch;

export const Route = createFileRoute("/signup")({
	validateSearch: validateAuthSearch,
	beforeLoad: async ({ search }) => {
		redirectToSandboxInDemoBuild();
		const { user } = await getCachedSession(() => getSessionFn());
		if (user) {
			throw redirect({ href: resolvePostAuthDestination(search) });
		}
	},
	loader: () => getAuthConfigFn(),
	component: SignupPage,
});

function SignupPage() {
	const search = Route.useSearch();
	const authConfig = Route.useLoaderData();
	const router = useRouter();
	const navigate = useNavigate();

	const [name, setName] = useState("");
	const [handle, setHandle] = useState("");
	const [handleTouched, setHandleTouched] = useState(false);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [handleStatus, setHandleStatus] = useState<{
		checking: boolean;
		available: boolean | null;
		reason?: string;
	}>({ checking: false, available: null });
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(() =>
		getAuthErrorMessage(search.error),
	);

	useEffect(() => {
		const trimmed = normalizeHandleInput(handle);
		if (trimmed.length < 2) {
			setHandleStatus({ checking: false, available: null });
			return;
		}
		let cancelled = false;
		setHandleStatus({ checking: true, available: null });
		const timer = setTimeout(() => {
			void checkHandleAvailabilityFn({ data: { handle: trimmed } })
				.then((res) => {
					if (!cancelled) {
						setHandleStatus({
							checking: false,
							available: res.available,
							reason: res.reason,
						});
					}
				})
				.catch(() => {
					if (!cancelled) {
						setHandleStatus({ checking: false, available: null });
					}
				});
		}, 250);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [handle]);

	const handleNameChange = (value: string) => {
		setName(value);
		if (!handleTouched) {
			setHandle(slugifyHandle(value));
		}
	};

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault();
		setError(null);

		if (password.length < 8) {
			setError("Password must be at least 8 characters.");
			return;
		}

		setIsSubmitting(true);
		try {
			const res = await signupFn({
				data: {
					name: name.trim(),
					handle: normalizeHandleInput(handle).toLowerCase(),
					email: email.trim().toLowerCase(),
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
			setError(getErrorMessage(err, "Could not create account."));
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<AuthPaperShell
			paperStyle="sticky"
			ariaLabel="Create a Peer Borrow account"
			isBusy={isSubmitting}
		>
			<p className="text-[11px] font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
				Start a notebook
			</p>
			<h1 className="hand-display mt-1 text-4xl font-bold tracking-tight">
				Create your account
			</h1>

			{search.invite ? (
				<p className="mt-2 rounded-lg border border-dashed border-[var(--stamp-green)]/45 bg-[var(--stamp-green)]/10 px-3 py-2 text-xs text-[var(--paper-ink)]">
					Create your account to connect via your friend&apos;s invite.
				</p>
			) : null}

			{authConfig.googleEnabled ? (
				<div className="mt-6 space-y-3">
					<GoogleSignInButton search={search} label="Continue with Google" />
					{!authConfig.passwordEnabled ? (
						<p className="text-center text-xs text-[var(--paper-muted)]">
							Your Peer Borrow notebook is created automatically on first
							sign-in.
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
								htmlFor="signup-name"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Full name
							</label>
							<input
								id="signup-name"
								name="name"
								type="text"
								autoComplete="name"
								placeholder="e.g., Jordan Lee"
								value={name}
								onChange={(e) => handleNameChange(e.target.value)}
								className="mt-1.5 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2.5 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
								required
							/>
						</div>

						<div>
							<label
								htmlFor="signup-handle"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Handle
							</label>
							<div className="relative mt-1.5">
								<span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-[var(--paper-muted)]">
									@
								</span>
								<input
									id="signup-handle"
									name="handle"
									type="text"
									autoComplete="username"
									placeholder="jordan"
									value={handle}
									onChange={(e) => {
										setHandleTouched(true);
										setHandle(e.target.value);
									}}
									className="w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] py-2.5 pr-9 pl-7 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
									required
								/>
								{handleStatus.checking ? (
									<Loader2 className="absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[var(--paper-muted)]" />
								) : handleStatus.available === true ? (
									<Check className="absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--stamp-green)]" />
								) : null}
							</div>
							{handleStatus.available === false && handleStatus.reason ? (
								<p className="mt-1 text-[11px] font-medium text-rose-700 dark:text-rose-300">
									{handleStatus.reason}
								</p>
							) : null}
						</div>

						<div>
							<label
								htmlFor="signup-email"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Email
							</label>
							<input
								id="signup-email"
								name="email"
								type="email"
								autoComplete="email"
								placeholder="jordan@example.com"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								className="mt-1.5 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2.5 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
								required
							/>
						</div>

						<div>
							<label
								htmlFor="signup-password"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Password
							</label>
							<input
								id="signup-password"
								name="password"
								type="password"
								autoComplete="new-password"
								minLength={8}
								placeholder="At least 8 characters"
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
							disabled={isSubmitting || handleStatus.available === false}
							className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--paper-ink)] px-5 py-2.5 text-sm font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90 disabled:opacity-60"
						>
							{isSubmitting ? (
								<Loader2 className="h-4 w-4 animate-spin" />
							) : (
								<UserPlus className="h-4 w-4" />
							)}
							{isSubmitting ? "Creating account…" : "Create account"}
						</button>
					</form>

					<p className="mt-6 border-t border-dashed border-[var(--paper-border-strong)] pt-4 text-center text-xs text-[var(--paper-muted)]">
						Already have a book?{" "}
						<Link
							to="/login"
							search={{
								redirect: search.redirect,
								invite: search.invite,
							}}
							className="font-semibold text-[var(--paper-ink)] underline underline-offset-2"
						>
							Sign in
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
					Just exploring? Try it out in your browser
				</Link>
			</div>
		</AuthPaperShell>
	);
}
