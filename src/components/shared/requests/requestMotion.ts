import type { LedgerUpdateRequest } from "../ledger.types";
import { getFirstName } from "../utils/formatters";

export type EntryMotion = "next" | "prev" | "drop" | "promote" | null;

export const SWIPE_THRESHOLD_PX = 52;
export const ACCEPT_ANIMATION_MS = 680;
export const CRUMPLE_ANIMATION_MS = 1650;

export const ENTRY_MOTION_CONFIG: Record<
	Exclude<EntryMotion, null>,
	{ keyframes: Keyframe[]; duration: number; easing: string }
> = {
	next: {
		keyframes: [
			{
				opacity: 0.55,
				transform: "translate3d(28px, 6px, 0) rotate(1.4deg) scale(0.97)",
			},
			{
				opacity: 1,
				transform: "translate3d(0, 0, 0) rotate(0deg) scale(1)",
			},
		],
		duration: 240,
		easing: "cubic-bezier(0.22, 1, 0.36, 1)",
	},
	prev: {
		keyframes: [
			{
				opacity: 0.55,
				transform: "translate3d(-28px, 6px, 0) rotate(-1.4deg) scale(0.97)",
			},
			{
				opacity: 1,
				transform: "translate3d(0, 0, 0) rotate(0deg) scale(1)",
			},
		],
		duration: 240,
		easing: "cubic-bezier(0.22, 1, 0.36, 1)",
	},
	drop: {
		keyframes: [
			{
				opacity: 0,
				transform: "translate3d(0, -18px, 0) rotate(-1.4deg) scale(0.97)",
			},
			{
				opacity: 1,
				transform: "translate3d(0, 0, 0) rotate(0deg) scale(1)",
			},
		],
		duration: 320,
		easing: "cubic-bezier(0.16, 1, 0.3, 1)",
	},
	promote: {
		keyframes: [
			{
				opacity: 0.82,
				transform: "translate3d(0, 5px, 0) rotate(-0.55deg) scale(0.985)",
			},
			{
				opacity: 1,
				transform: "translate3d(0, 0, 0) rotate(0deg) scale(1)",
			},
		],
		duration: 260,
		easing: "cubic-bezier(0.22, 1, 0.36, 1)",
	},
};

export function getStoryHeadline(
	request: LedgerUpdateRequest,
	formattedAmount: string,
): string {
	const firstName = getFirstName(request.counterpartyName);

	if (request.direction === "outgoing") {
		if (request.type === "repayment") {
			return `Waiting for ${firstName} to confirm you paid ${formattedAmount}`;
		}
		return `Waiting for ${firstName} to okay ${formattedAmount}`;
	}

	if (request.type === "repayment") {
		return `${firstName} paid you back ${formattedAmount}`;
	}
	if (request.type === "borrow") {
		return `${firstName} covered ${formattedAmount} for you`;
	}
	return `${firstName} borrowed ${formattedAmount} from you`;
}
