import { Loader2, UserPlus, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ReceiptPaper } from "#/components/shared";

export interface AddFriendDialogProps {
	open: boolean;
	isSubmitting?: boolean;
	onClose: () => void;
	onSubmit: (payload: {
		name: string;
		handle: string;
		email: string;
	}) => Promise<void>;
}

function slugifyHandle(name: string): string {
	return name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "")
		.slice(0, 24);
}

export function AddFriendDialog({
	open,
	isSubmitting = false,
	onClose,
	onSubmit,
}: AddFriendDialogProps) {
	const [name, setName] = useState("");
	const [handle, setHandle] = useState("");
	const [handleTouched, setHandleTouched] = useState(false);
	const [email, setEmail] = useState("");
	const [emailTouched, setEmailTouched] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!open) return null;

	const handleNameChange = (value: string) => {
		setName(value);
		const slug = slugifyHandle(value);
		if (!handleTouched) {
			setHandle(slug);
		}
		if (!emailTouched) {
			setEmail(slug ? `${slug}@peerborrow.local` : "");
		}
	};

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault();
		setError(null);

		const cleanName = name.trim();
		const cleanHandle = handle.trim().replace(/^@/, "").toLowerCase();
		const cleanEmail = email.trim().toLowerCase();

		if (!cleanName || !cleanHandle || !cleanEmail) {
			setError("Name, handle, and email are all required.");
			return;
		}

		try {
			await onSubmit({
				name: cleanName,
				handle: cleanHandle,
				email: cleanEmail,
			});
			setName("");
			setHandle("");
			setHandleTouched(false);
			setEmail("");
			setEmailTouched(false);
			onClose();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not add friend.");
		}
	};

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
			role="dialog"
			aria-modal="true"
			aria-label="Add a friend"
		>
			<div className="w-full max-w-sm">
				<ReceiptPaper
					paperStyle="sticky"
					ariaLabel="Add a friend"
					ariaBusy={isSubmitting}
					bodyClassName="relative overflow-hidden px-6 py-6"
				>
					{isSubmitting ? (
						<div
							aria-hidden="true"
							className="ink-loader-bar absolute inset-x-0 top-0 h-1"
						/>
					) : null}
					<div className="flex items-start justify-between gap-3">
						<div>
							<p className="text-[11px] font-semibold tracking-widest text-[var(--paper-muted)] uppercase">
								Address book
							</p>
							<h2 className="hand-display text-3xl font-bold tracking-tight">
								Add a friend
							</h2>
						</div>
						<button
							type="button"
							onClick={onClose}
							aria-label="Close dialog"
							className="rounded-full p-1.5 text-[var(--paper-muted)] transition hover:bg-black/5 hover:text-[var(--paper-ink)] dark:hover:bg-white/10"
						>
							<X className="h-4 w-4" />
						</button>
					</div>

					<form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
						<div>
							<label
								htmlFor="friend-name"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Full name
							</label>
							<input
								id="friend-name"
								type="text"
								placeholder="e.g., Jordan Lee"
								value={name}
								onChange={(e) => handleNameChange(e.target.value)}
								className="mt-1 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
								required
							/>
						</div>

						<div>
							<label
								htmlFor="friend-handle"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Handle
							</label>
							<div className="relative mt-1">
								<span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-[var(--paper-muted)]">
									@
								</span>
								<input
									id="friend-handle"
									type="text"
									placeholder="jordan"
									value={handle}
									onChange={(e) => {
										setHandleTouched(true);
										setHandle(e.target.value);
									}}
									className="w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] py-2 pr-3 pl-7 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
									required
								/>
							</div>
						</div>

						<div>
							<label
								htmlFor="friend-email"
								className="block text-xs font-semibold text-[var(--paper-muted)]"
							>
								Email
							</label>
							<input
								id="friend-email"
								type="email"
								placeholder="jordan@peerborrow.local"
								value={email}
								onChange={(e) => {
									setEmailTouched(true);
									setEmail(e.target.value);
								}}
								className="mt-1 w-full rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--paper-ink)] outline-none focus:border-[var(--paper-ink)]"
								required
							/>
						</div>

						{error && (
							<p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
								{error}
							</p>
						)}

						<div className="flex items-center justify-end gap-2 border-t border-dashed border-[var(--paper-border-strong)] pt-4">
							<button
								type="button"
								onClick={onClose}
								disabled={isSubmitting}
								className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--paper-muted)] transition hover:bg-black/5 dark:hover:bg-white/10"
							>
								Cancel
							</button>
							<button
								type="submit"
								disabled={isSubmitting}
								className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-5 py-2 text-xs font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90 disabled:opacity-60"
							>
								{isSubmitting ? (
									<Loader2 className="h-3.5 w-3.5 animate-spin" />
								) : (
									<UserPlus className="h-3.5 w-3.5" />
								)}
								{isSubmitting ? "Adding friend…" : "Add friend"}
							</button>
						</div>
					</form>
				</ReceiptPaper>
			</div>
		</div>
	);
}
