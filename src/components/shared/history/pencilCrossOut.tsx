import { useMemo } from "react";
import { cn } from "#/lib/utils";

function buildPencilStrokePaths(seedKey: string): {
	primary: string;
	secondary: string;
} {
	let seed = 0;
	for (let i = 0; i < seedKey.length; i += 1) {
		seed = (seed * 31 + seedKey.charCodeAt(i)) % 10000;
	}
	const rand = (n: number) => {
		const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
		return x - Math.floor(x);
	};

	const clampX = (x: number) => Math.max(2, Math.min(398, x));
	const clampY = (y: number) => Math.max(3, Math.min(41, y));

	const primaryPts: string[] = [];
	const secondaryPts: string[] = [];

	let cursorX = 4 + rand(1) * 6;
	let topY = clampY(7 + rand(2) * 5);
	primaryPts.push(`M ${cursorX.toFixed(1)} ${topY.toFixed(1)}`);

	let idx = 0;
	while (cursorX < 378 && idx < 28) {
		idx += 1;
		const slashDx = 17 + rand(idx * 11 + 3) * 9;
		const botX = clampX(cursorX + slashDx);
		const botY = clampY(31 + rand(idx * 13 + 7) * 7.5);

		const downCtrlX = (cursorX + botX) * 0.5 + (rand(idx * 17 + 5) - 0.5) * 4;
		const downCtrlY = (topY + botY) * 0.5 + (rand(idx * 19 + 9) - 0.5) * 3.5;
		primaryPts.push(
			`Q ${downCtrlX.toFixed(1)} ${downCtrlY.toFixed(1)}, ${botX.toFixed(1)} ${botY.toFixed(1)}`,
		);

		const step = 13 + rand(idx * 23 + 11) * 7.5;
		const nextX = cursorX + step;
		if (nextX >= 384) break;
		const nextTopY = clampY(6.5 + rand(idx * 29 + 13) * 6.5);

		const upCp1x = clampX(botX + 1.5 + rand(idx * 31 + 17) * 3.5);
		const upCp1y = clampY(botY - 6 - rand(idx * 37 + 19) * 5);
		const upCp2x = clampX(nextX - 2 - rand(idx * 41 + 23) * 3.5);
		const upCp2y = clampY(nextTopY + 5 + rand(idx * 43 + 29) * 5);
		primaryPts.push(
			`C ${upCp1x.toFixed(1)} ${upCp1y.toFixed(1)}, ${upCp2x.toFixed(1)} ${upCp2y.toFixed(1)}, ${nextX.toFixed(1)} ${nextTopY.toFixed(1)}`,
		);

		if (idx % 2 === 1 && rand(idx * 47 + 31) > 0.22) {
			const sStartX = clampX(cursorX - 2 + rand(idx * 53 + 3) * 5);
			const sStartY = clampY(topY - 1.5 + rand(idx * 59 + 5) * 4);
			const sEndX = clampX(sStartX + slashDx + 2 + rand(idx * 61 + 7) * 5);
			const sEndY = clampY(botY + (rand(idx * 67 + 11) - 0.5) * 4);
			const sMidX = (sStartX + sEndX) * 0.5 + (rand(idx * 71 + 13) - 0.5) * 3;
			const sMidY = (sStartY + sEndY) * 0.5 + (rand(idx * 73 + 17) - 0.5) * 3;
			secondaryPts.push(
				`M ${sStartX.toFixed(1)} ${sStartY.toFixed(1)} Q ${sMidX.toFixed(1)} ${sMidY.toFixed(1)}, ${sEndX.toFixed(1)} ${sEndY.toFixed(1)}`,
			);
		}

		cursorX = nextX;
		topY = nextTopY;
	}

	return {
		primary: primaryPts.join(" "),
		secondary: secondaryPts.join(" "),
	};
}

/** Shared graphite-tooth SVG filter for uneven pencil cross-out strokes. */
export function PencilGrainFilterDefs({ filterId }: { filterId: string }) {
	return (
		<svg
			aria-hidden="true"
			width="0"
			height="0"
			className="pointer-events-none absolute"
		>
			<defs>
				<filter id={filterId} x="-5%" y="-40%" width="110%" height="180%">
					<feTurbulence
						type="fractalNoise"
						baseFrequency="0.65 1.8"
						numOctaves="3"
						seed="7"
						result="grain"
					/>
					<feDisplacementMap
						in="SourceGraphic"
						in2="grain"
						scale="2.4"
						xChannelSelector="R"
						yChannelSelector="G"
						result="roughened"
					/>
					<feComponentTransfer in="roughened">
						<feFuncA type="gamma" amplitude="0.95" exponent="1.25" />
					</feComponentTransfer>
				</filter>
			</defs>
		</svg>
	);
}

/** Deterministic hand-drawn wavy graphite scribble drawn over settled rows. */
export function PencilCrossOutOverlay({
	entryId,
	filterId,
	animate,
}: {
	entryId: string;
	filterId: string;
	animate: boolean;
}) {
	const strokes = useMemo(() => buildPencilStrokePaths(entryId), [entryId]);

	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 400 44"
			preserveAspectRatio="none"
			className={cn(
				"pointer-events-none absolute right-6 left-0 top-1/2 z-10 h-10 w-[calc(100%-1.5rem)] -translate-y-1/2 text-[var(--notebook-ink)]",
				animate && "pencil-cross-draw",
			)}
		>
			<g filter={`url(#${filterId})`}>
				<path
					d={strokes.primary}
					fill="none"
					stroke="currentColor"
					strokeOpacity="0.52"
					strokeWidth="1.75"
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
				<path
					d={strokes.secondary}
					fill="none"
					stroke="currentColor"
					strokeOpacity="0.3"
					strokeWidth="1.2"
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			</g>
		</svg>
	);
}
