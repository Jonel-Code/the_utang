import type {
	LedgerUpdateRequest,
	LedgerUpdateRequestAction,
} from "../ledger.types";
import { ReceiptPaper } from "../ReceiptPaper";
import { ReceiptContent } from "./ReceiptContent";

export interface CrumpleTrashAnimationProps {
	request: LedgerUpdateRequest;
	currency: string;
	locale: string;
	exitingAction: LedgerUpdateRequestAction;
	hasCancelHandler: boolean;
	onAnimationComplete: () => void;
}

/**
 * 3-stage decline/cancel exit choreography:
 * 1. Receipt crushes inward with fold creases
 * 2. Faceted paper ball arcs out toward the trash bin
 * 3. Hand-drawn trash bin catches the ball with cartoon impact lines
 */
export function CrumpleTrashAnimation({
	request,
	currency,
	locale,
	exitingAction,
	hasCancelHandler,
	onAnimationComplete,
}: CrumpleTrashAnimationProps) {
	return (
		<div className="relative z-20 w-full overflow-visible" aria-live="polite">
			{/* Stage 1: Receipt crushes inward with fold creases */}
			<div className="receipt-crush-in pointer-events-none relative w-full">
				<ReceiptPaper
					tornTop
					tornBottom
					enableShader={false}
					animateEntry={false}
					bodyClassName="px-6 py-5"
				>
					<ReceiptContent
						request={request}
						currency={currency}
						locale={locale}
						isSubmitting={false}
						submittingAction={null}
						exitingAction={exitingAction}
						hasCancelHandler={hasCancelHandler}
						inert
					/>
				</ReceiptPaper>
				<svg
					aria-hidden="true"
					viewBox="0 0 400 100"
					preserveAspectRatio="none"
					className="pointer-events-none absolute inset-0 h-full w-full text-[var(--paper-ink)]/30"
				>
					<path
						d="M 18 6 L 165 54 L 382 12 M 8 92 L 210 42 L 388 86 M 135 4 L 222 96 M 275 8 L 195 94"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.4"
						strokeLinecap="round"
					/>
				</svg>
			</div>

			{/* Stage 2: Faceted crumpled paper ball pops out and arcs into the bin */}
			<div
				aria-hidden="true"
				className="paper-ball-crumple-toss pointer-events-none absolute top-1/2 left-1/2 z-30 -mt-7 -ml-7 h-14 w-14"
			>
				<svg
					aria-hidden="true"
					viewBox="0 0 64 64"
					className="h-full w-full drop-shadow-md"
				>
					<polygon
						points="30,4 48,10 59,24 55,44 41,58 21,57 8,45 5,25 16,10"
						fill="var(--paper)"
						stroke="var(--paper-ink)"
						strokeWidth="2"
						strokeLinejoin="round"
					/>
					<polygon
						points="30,4 48,10 38,26 19,22"
						fill="var(--paper-alt)"
						opacity="0.85"
					/>
					<polygon
						points="59,24 55,44 37,40 38,26"
						fill="var(--paper-alt)"
						opacity="0.7"
					/>
					<polygon
						points="8,45 21,57 34,42 19,36"
						fill="var(--paper-alt)"
						opacity="0.8"
					/>
					<path
						d="M 16 10 L 29 25 L 48 10 M 29 25 L 37 40 L 55 44 M 5 25 L 19 36 L 37 40 L 21 57 M 19 36 L 29 25 M 38 26 L 59 24"
						fill="none"
						stroke="var(--paper-ink)"
						strokeOpacity="0.58"
						strokeWidth="1.5"
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</svg>
			</div>

			{/* Stage 3: Hand-drawn garbage bin catches the ball with a bounce */}
			<div
				aria-hidden="true"
				onAnimationEnd={(event) => {
					if (event.target === event.currentTarget) {
						onAnimationComplete();
					}
				}}
				className="trash-bin-catch pointer-events-none absolute right-2 -bottom-2 z-20 h-16 w-14"
			>
				<svg
					aria-hidden="true"
					viewBox="0 0 64 24"
					className="trash-impact-puff absolute -top-4 left-0 h-6 w-14 text-[var(--stamp-warm)]"
				>
					<path
						d="M 14 20 L 8 8 M 32 16 L 32 4 M 50 20 L 56 8"
						fill="none"
						stroke="currentColor"
						strokeWidth="2.2"
						strokeLinecap="round"
					/>
				</svg>
				<svg
					aria-hidden="true"
					viewBox="0 0 60 68"
					className="h-full w-full drop-shadow-sm"
				>
					<ellipse
						cx="30"
						cy="14"
						rx="22"
						ry="5.5"
						fill="var(--paper-alt)"
						stroke="var(--paper-ink)"
						strokeWidth="2"
					/>
					<path
						d="M 10 15 L 15 58 Q 30 63 45 58 L 50 15"
						fill="var(--paper)"
						stroke="var(--paper-ink)"
						strokeWidth="2"
						strokeLinejoin="round"
					/>
					<path
						d="M 21 20 L 23 56 M 30 20 L 30 58 M 39 20 L 37 56 M 13 33 Q 30 37 47 33 M 14.5 46 Q 30 50 45.5 46"
						fill="none"
						stroke="var(--paper-ink)"
						strokeOpacity="0.45"
						strokeWidth="1.4"
						strokeLinecap="round"
					/>
				</svg>
			</div>
		</div>
	);
}
