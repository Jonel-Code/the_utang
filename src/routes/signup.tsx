import {
	createFileRoute,
	Link,
	redirect,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import { ArrowLeft, Check, Loader2, UserPlus } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { ReceiptPaper } from "#/components/shared";
import { getCachedSession, setCachedSession } from "#/lib/sessionCache.ts";
import {
	checkHandleAvailabilityFn,
	getSessionFn,
	signupFn,
} from "#/server/index.ts";

export interface SignupSearch {
	redirect?: string;
	invite?: string;
}

function sanitizeRedirect(raw: unknown): string | undefined {
	if (typeof raw !== "string") return undefined;
	const trimmed = raw.trim();
	if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
	return trimmed;
}

function slugifyHandle(name: string): string {
	return name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "")
		.slice(0, 24);
}

export const Route = createFileRoute("/signup")({
	validateSearch: (search: Record<string, unknown>): SignupSearch => ({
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
	component: SignupPage,
});

function SignupPage() {
	const search = Route.useSearch();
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
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		const trimmed = handle.trim().replace(/^@+/, "");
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
					handle: handle.trim().replace(/^@+/, "").toLowerCase(),
					email: email.trim().toLowerCase(),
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
				err instanceof Error ? err.message : "Could not create account.",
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
					paperStyle="sticky"
					enableShader={false}
					animateEntry={false}
					ariaLabel="Create a Peer Borrow account"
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

					<form onSubmit={handleSubmit} className="mt-6 space-y-4">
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
				</ReceiptPaper>
			</main>
		</div>
	);
}
