import { cn } from "#/lib/utils";
import { getFriendAvatarTone, getInitials } from "../ledger.types";

export interface PeerAvatarProps {
	name: string;
	className?: string;
}

/**
 * Deterministic tinted monogram square used across receipts, notebook rows,
 * calling cards, and peer directories.
 */
export function PeerAvatar({ name, className }: PeerAvatarProps) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-flex shrink-0 items-center justify-center rounded-sm font-semibold",
				getFriendAvatarTone(name),
				className,
			)}
		>
			{getInitials(name)}
		</span>
	);
}
