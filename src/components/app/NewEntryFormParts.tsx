import { UserPlus } from "lucide-react";
import type { LedgerEntryType } from "#/components/shared";

const ENTRY_TYPES: ReadonlyArray<{
	value: LedgerEntryType;
	label: string;
	hint: string;
}> = [
	{ value: "credit", label: "I lent", hint: "They owe you" },
	{ value: "borrow", label: "I borrowed", hint: "You owe them" },
	{ value: "repayment", label: "I paid back", hint: "Settle a balance" },
];

export function NewEntryEmptyFriends({
	onOpenConnectPeer,
	onClose,
}: {
	onOpenConnectPeer: () => void;
	onClose: () => void;
}) {
	return (
		<div className="space-y-4">
			<div className="rounded-xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/50 px-4 py-6 text-center">
				<p className="text-sm font-semibold text-[var(--paper-ink)]">
					No connected friends yet
				</p>
				<p className="mt-1 text-xs leading-relaxed text-[var(--paper-muted)]">
					Connect with a friend by @handle or invite link before writing a slip
					together.
				</p>
				<button
					type="button"
					onClick={onOpenConnectPeer}
					className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-ink)] px-5 py-2 text-xs font-semibold text-[var(--paper)] shadow-xs transition hover:opacity-90"
				>
					<UserPlus className="h-3.5 w-3.5" />
					Connect a friend first
				</button>
			</div>

			<div className="flex items-center justify-end border-t border-dashed border-[var(--paper-border-strong)] pt-4">
				<button
					type="button"
					onClick={onClose}
					className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--paper-muted)] transition hover:bg-black/5 dark:hover:bg-white/10"
				>
					Cancel
				</button>
			</div>
		</div>
	);
}

export function EntryTypePicker({
	value,
	onChange,
}: {
	value: LedgerEntryType;
	onChange: (next: LedgerEntryType) => void;
}) {
	return (
		<div>
			<span className="block text-xs font-semibold text-[var(--paper-muted)]">
				What happened?
			</span>
			<div className="mt-1.5 grid grid-cols-3 gap-2">
				{ENTRY_TYPES.map((option) => {
					const active = value === option.value;
					return (
						<button
							key={option.value}
							type="button"
							onClick={() => onChange(option.value)}
							className={`rounded-xl border px-2.5 py-2 text-left transition ${
								active
									? "border-[var(--paper-ink)] bg-[var(--paper-ink)] text-[var(--paper)] shadow-xs"
									: "border-[var(--paper-border-strong)] bg-[var(--paper-alt)]/60 text-[var(--paper-ink)] hover:border-[var(--paper-ink)]/50"
							}`}
						>
							<div className="text-xs font-bold">{option.label}</div>
							<div
								className={`text-[10px] ${
									active
										? "text-[var(--paper)]/75"
										: "text-[var(--paper-muted)]"
								}`}
							>
								{option.hint}
							</div>
						</button>
					);
				})}
			</div>
		</div>
	);
}
