import { CheckCircle2, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "#/lib/utils";
import {
	type LedgerSummaryController,
	useOptionalLedgerDeskController,
	useOptionalStoreSnapshot,
} from "./controllers";
import { formatLedgerCurrency } from "./ledger.types";
import { ReceiptPaper } from "./ReceiptPaper";

const useIsomorphicLayoutEffect =
	typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type SummaryBucket = "all" | "credit" | "borrow";

export interface LedgerSummaryCardProps {
	/** Optional external controller for scripting & configuring hooks outside JSX */
	controller?: LedgerSummaryController;
	/** Total amount friends owe you (falls back to controller state when omitted) */
	totalCredits?: number;
	/** Total amount you owe friends (falls back to controller state when omitted) */
	totalBorrowed?: number;
	/** ISO 4217 currency code */
	currency?: string;
	/** BCP 47 locale for number formatting */
	locale?: string;
	/** Currently focused bucket for interactive filtering */
	activeBucket?: SummaryBucket;
	/** Called when user clicks either the "Lent out" or "Borrowed" line */
	onSelectBucket?: (bucket: SummaryBucket) => void;
	/** Optional quick-add button */
	onQuickAdd?: () => void;
	/** Show loading skeleton */
	isLoading?: boolean;
	className?: string;
}

export function LedgerSummaryCard({
	controller: propController,
	totalCredits: propTotalCredits,
	totalBorrowed: propTotalBorrowed,
	currency: propCurrency,
	locale: propLocale,
	activeBucket: propActiveBucket,
	onSelectBucket: propOnSelectBucket,
	onQuickAdd: propOnQuickAdd,
	isLoading: propIsLoading,
	className,
}: LedgerSummaryCardProps) {
	const deskController = useOptionalLedgerDeskController();
	const controller = propController ?? deskController?.summary;
	const controllerState = useOptionalStoreSnapshot(controller?.store);
	const controllerHooks = controller?.getHooks();

	const totalCredits = propTotalCredits ?? controllerState?.totalCredits ?? 0;
	const totalBorrowed =
		propTotalBorrowed ?? controllerState?.totalBorrowed ?? 0;
	const currency = propCurrency ?? controllerState?.currency ?? "USD";
	const locale = propLocale ?? controllerState?.locale ?? "en-US";
	const isLoading = propIsLoading ?? controllerState?.isLoading ?? false;
	const activeBucket = propActiveBucket ?? controllerState?.activeBucket;

	const [internalBucket, setInternalBucket] = useState<SummaryBucket>("all");
	const selectedBucket = activeBucket ?? internalBucket;

	const hasQuickAdd = Boolean(propOnQuickAdd ?? controllerHooks?.onQuickAdd);
	const handleQuickAdd = () => {
		if (propOnQuickAdd) {
			propOnQuickAdd();
		} else {
			controller?.triggerQuickAdd();
		}
	};

	const safeCredits = Math.max(
		0,
		Number.isFinite(totalCredits) ? totalCredits : 0,
	);
	const safeBorrowed = Math.max(
		0,
		Number.isFinite(totalBorrowed) ? totalBorrowed : 0,
	);
	const netBalance = safeCredits - safeBorrowed;

	// Track balance changes after mount so the sticky note subtly pops in sync with ledger updates
	const prevBalancesRef = useRef({
		credits: safeCredits,
		borrowed: safeBorrowed,
		net: netBalance,
	});
	const [popTicks, setPopTicks] = useState({ credits: 0, borrowed: 0, net: 0 });

	useIsomorphicLayoutEffect(() => {
		const prev = prevBalancesRef.current;
		const creditsChanged = Math.abs(prev.credits - safeCredits) > 0.001;
		const borrowedChanged = Math.abs(prev.borrowed - safeBorrowed) > 0.001;
		const netChanged = Math.abs(prev.net - netBalance) > 0.001;

		if (creditsChanged || borrowedChanged || netChanged) {
			prevBalancesRef.current = {
				credits: safeCredits,
				borrowed: safeBorrowed,
				net: netBalance,
			};
			setPopTicks((ticks) => ({
				credits: creditsChanged ? ticks.credits + 1 : ticks.credits,
				borrowed: borrowedChanged ? ticks.borrowed + 1 : ticks.borrowed,
				net: netChanged ? ticks.net + 1 : ticks.net,
			}));
		}
	}, [safeCredits, safeBorrowed, netBalance]);

	const handleToggleBucket = (bucket: "credit" | "borrow") => {
		const next: SummaryBucket = selectedBucket === bucket ? "all" : bucket;
		setInternalBucket(next);
		if (controller) {
			controller.setBucket(next);
		}
		propOnSelectBucket?.(next);
	};

	const headline =
		netBalance > 0
			? "Your friends owe you"
			: netBalance < 0
				? "You owe your friends"
				: "Everyone's all even";

	const totalHighlightClass =
		netBalance > 0
			? "highlighter-green"
			: netBalance < 0
				? "highlighter-peach"
				: "highlighter-yellow";

	if (isLoading) {
		return (
			<ReceiptPaper
				paperStyle="sticky"
				ariaLabel="Loading summary"
				ariaBusy
				className={cn("-rotate-[0.4deg]", className)}
				bodyClassName="px-7 pt-8 pb-7 animate-pulse"
			>
				<div className="space-y-3">
					<div className="h-5 w-40 bg-black/10 dark:bg-white/10" />
					<div className="h-12 w-44 bg-black/10 dark:bg-white/10" />
				</div>
				<div className="mt-6 flex gap-8 border-t border-dashed border-[var(--paper-border-strong)] pt-4">
					<div className="h-12 w-28 bg-black/8 dark:bg-white/8" />
					<div className="h-12 w-28 bg-black/8 dark:bg-white/8" />
				</div>
			</ReceiptPaper>
		);
	}

	return (
		<ReceiptPaper
			paperStyle="sticky"
			ariaLabel="Balance with friends"
			className={cn("-rotate-[0.4deg]", className)}
			bodyClassName="px-7 pt-8 pb-7"
		>
			<div className="flex items-start justify-between gap-4">
				<div>
					<p className="hand-note flex items-center gap-1.5 text-lg text-[var(--paper-ink)]/80">
						{netBalance === 0 ? (
							<CheckCircle2
								className="h-4 w-4 text-[var(--stamp-green)]"
								aria-hidden="true"
							/>
						) : null}
						<span>{headline}</span>
					</p>

					<p className="hand-display mt-1.5 text-5xl leading-none font-bold tracking-tight text-[var(--paper-ink)] tabular-nums sm:text-6xl">
						<span
							key={`net-${popTicks.net}`}
							className={cn(
								"highlighter-mark",
								totalHighlightClass,
								popTicks.net > 0 && "summary-amount-pop",
							)}
						>
							{formatLedgerCurrency(Math.abs(netBalance), currency, locale, {
								compactDecimals: true,
							})}
						</span>
					</p>
				</div>

				{hasQuickAdd ? (
					<button
						type="button"
						onClick={handleQuickAdd}
						className="inline-flex cursor-pointer items-center gap-1 border-b-2 border-[var(--paper-ink)]/65 bg-transparent px-1 py-1 text-xs font-bold tracking-wide text-[var(--paper-ink)] transition-opacity hover:opacity-70"
					>
						<Plus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
						New note
					</button>
				) : null}
			</div>

			<div className="mt-6 grid grid-cols-2 gap-6 border-t border-dashed border-[var(--paper-border-strong)] pt-4">
				<button
					type="button"
					aria-pressed={selectedBucket === "credit"}
					onClick={() => handleToggleBucket("credit")}
					className={cn(
						"group cursor-pointer text-left transition-opacity focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--paper-ink)]",
						selectedBucket === "borrow" && "opacity-55 hover:opacity-90",
					)}
				>
					<span className="hand-note block text-base text-[var(--paper-ink)]/75">
						Lent out
					</span>
					<span className="hand-display mt-0.5 inline-block text-3xl leading-tight font-bold tracking-tight text-[var(--paper-ink)] tabular-nums">
						<span
							key={`credits-${popTicks.credits}`}
							className={cn(
								"highlighter-mark highlighter-green",
								popTicks.credits > 0 && "summary-amount-pop",
								selectedBucket === "credit" &&
									"underline decoration-[var(--stamp-green)] decoration-2 underline-offset-4",
							)}
						>
							{formatLedgerCurrency(safeCredits, currency, locale, {
								compactDecimals: true,
							})}
						</span>
					</span>
				</button>

				<button
					type="button"
					aria-pressed={selectedBucket === "borrow"}
					onClick={() => handleToggleBucket("borrow")}
					className={cn(
						"group cursor-pointer text-left transition-opacity focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--paper-ink)]",
						selectedBucket === "credit" && "opacity-55 hover:opacity-90",
					)}
				>
					<span className="hand-note block text-base text-[var(--paper-ink)]/75">
						Borrowed
					</span>
					<span className="hand-display mt-0.5 inline-block text-3xl leading-tight font-bold tracking-tight text-[var(--paper-ink)] tabular-nums">
						<span
							key={`borrowed-${popTicks.borrowed}`}
							className={cn(
								"highlighter-mark highlighter-peach",
								popTicks.borrowed > 0 && "summary-amount-pop",
								selectedBucket === "borrow" &&
									"underline decoration-[var(--stamp-warm)] decoration-2 underline-offset-4",
							)}
						>
							{formatLedgerCurrency(safeBorrowed, currency, locale, {
								compactDecimals: true,
							})}
						</span>
					</span>
				</button>
			</div>
		</ReceiptPaper>
	);
}
