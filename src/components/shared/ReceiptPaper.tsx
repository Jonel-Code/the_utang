import { type ReactNode, useCallback, useId, useMemo, useState } from "react";
import { cn } from "#/lib/utils";
import {
	PaperShaderCanvas,
	type PaperShaderReadyMode,
	type PaperStyle,
} from "./PaperShaderCanvas";

export interface ReceiptPaperProps {
	children: ReactNode;
	/** Visual paper surface style */
	paperStyle?: PaperStyle;
	/** Render a procedural hand-ripped edge along the bottom */
	tornBottom?: boolean;
	/** Render a procedural hand-ripped edge along the top */
	tornTop?: boolean;
	/** Carve semicircular ticket-stub notches into the left & right edges */
	ticketNotches?: boolean;
	/** Enable the Three.js WebGL paper & ripped-edge shader */
	enableShader?: boolean;
	/** Irregularity/amplitude of the ripped paper edge (0 to 2) */
	tearRoughness?: number;
	/** Optional seed for the procedural tear; auto-generated per sheet if omitted */
	tearSeed?: number;
	/** Intensity of procedural paper fiber grain (0 to 1) */
	grainStrength?: number;
	/** Intensity of soft warm lamp sheen following the cursor (0 to 1) */
	lightStrength?: number;
	/** Shader animation speed multiplier */
	motionSpeed?: number;
	/** Play the default subtle rise-in entrance animation on mount */
	animateEntry?: boolean;
	/** Accessible label for the section */
	ariaLabel?: string;
	ariaBusy?: boolean;
	className?: string;
	bodyClassName?: string;
}

const DEFAULT_BLEED: [number, number, number, number] = [10, 18, 10, 8];
const TORN_TOP_BLEED: [number, number, number, number] = [10, 18, 10, 14];
const STICKY_BLEED: [number, number, number, number] = [12, 22, 16, 10];
const NOTEBOOK_BLEED: [number, number, number, number] = [10, 16, 12, 8];

function hashIdToSeed(id: string): number {
	let hash = 0;
	for (let i = 0; i < id.length; i += 1) {
		hash = (hash * 31 + id.charCodeAt(i)) % 1000;
	}
	return (Math.abs(hash) + 1) * 0.37;
}

export function ReceiptPaper({
	children,
	paperStyle = "receipt",
	tornBottom = true,
	tornTop = false,
	ticketNotches = false,
	enableShader = true,
	tearRoughness = 1,
	tearSeed,
	grainStrength = 0.09,
	lightStrength = 0.07,
	motionSpeed = 0.6,
	animateEntry = true,
	ariaLabel,
	ariaBusy,
	className,
	bodyClassName,
}: ReceiptPaperProps) {
	const reactId = useId();
	const [shaderMode, setShaderMode] = useState<
		"pending" | PaperShaderReadyMode
	>(enableShader ? "pending" : "fallback");

	const handleShaderReady = useCallback((mode: PaperShaderReadyMode) => {
		setShaderMode(mode);
	}, []);

	const resolvedSeed = useMemo(
		() => tearSeed ?? hashIdToSeed(reactId),
		[tearSeed, reactId],
	);

	// Keep the entire sheet hidden (preserving layout metrics) until the paper shader
	// has painted its first frame so text/UI never appears floating without its paper.
	const isPaperReady = !enableShader || shaderMode !== "pending";
	const useCssPaper = !enableShader || shaderMode === "fallback";

	const isTearablePaper =
		paperStyle === "receipt" || paperStyle === "yellowpages";
	const effectiveTornBottom = isTearablePaper ? tornBottom : false;
	const effectiveTornTop = isTearablePaper ? tornTop : false;
	const bleed =
		paperStyle === "sticky"
			? STICKY_BLEED
			: paperStyle === "notebook"
				? NOTEBOOK_BLEED
				: effectiveTornTop
					? TORN_TOP_BLEED
					: DEFAULT_BLEED;

	return (
		<section
			aria-label={ariaLabel}
			aria-busy={ariaBusy}
			className={cn(
				"relative w-full",
				!isPaperReady && "pointer-events-none opacity-0",
				isPaperReady && animateEntry && "rise-in",
				effectiveTornBottom && "pb-2",
				effectiveTornTop && "pt-2",
				className,
			)}
		>
			<div
				className={cn(
					"relative w-full",
					useCssPaper && "receipt-sheet",
					useCssPaper && paperStyle === "sticky" && "sticky-sheet",
					useCssPaper && paperStyle === "notebook" && "notebook-sheet",
					useCssPaper && paperStyle === "yellowpages" && "yellowpages-sheet",
				)}
			>
				{enableShader ? (
					<PaperShaderCanvas
						paperStyle={paperStyle}
						tornBottom={effectiveTornBottom}
						tornTop={effectiveTornTop}
						ticketNotches={ticketNotches}
						tearRoughness={tearRoughness}
						tearSeed={resolvedSeed}
						grainStrength={grainStrength}
						lightStrength={lightStrength}
						motionSpeed={motionSpeed}
						padding={bleed}
						onReady={handleShaderReady}
					/>
				) : null}

				{/* Content layer above the shader paper */}
				<div
					className={cn(
						"font-sans relative z-10 text-[var(--paper-ink)]",
						bodyClassName,
					)}
				>
					{children}
				</div>
			</div>
		</section>
	);
}
