import type { ReactNode } from "react";
import { cn } from "#/lib/utils";

export interface NotebookFlipState {
	direction: "next" | "prev";
	fromPage: number;
	toPage: number;
	id: number;
}

export interface NotebookPageFlipOverlayProps {
	flipState: NotebookFlipState;
	leafContent: ReactNode;
	onFinish: (flipId: number) => void;
}

/**
 * Cast shadow + 3-segment CSS 3D flexible notebook leaf bending around the left spine.
 * Each segment displays a 1/3rd horizontal slice of `leafContent` on its front face
 * and a blank reverse sheet past 90deg.
 */
export function NotebookPageFlipOverlay({
	flipState,
	leafContent,
	onFinish,
}: NotebookPageFlipOverlayProps) {
	const isNext = flipState.direction === "next";
	const sheenClass = isNext
		? "notebook-flip-sheen-next"
		: "notebook-flip-sheen-prev";

	const renderSliceFaces = (segIndex: 0 | 1 | 2) => {
		const frontLeft = `${-segIndex * 100}%`;
		const backLeft = `${-(2 - segIndex) * 100}%`;
		const seamOverlap = segIndex < 2 ? "-right-[0.5px]" : "right-0";

		return (
			<>
				<div
					className={cn(
						"notebook-flip-face pointer-events-none absolute inset-y-0 left-0 overflow-hidden",
						seamOverlap,
					)}
				>
					<div
						className="notebook-flip-sheet-front font-sans absolute inset-y-0 w-[300%] border border-[var(--paper-border)] pb-4 text-[var(--paper-ink)]"
						style={{ left: frontLeft }}
					>
						{leafContent}
						<div
							className={cn("pointer-events-none absolute inset-0", sheenClass)}
						/>
					</div>
				</div>

				<div
					className={cn(
						"notebook-flip-face pointer-events-none absolute inset-y-0 left-0 overflow-hidden",
						seamOverlap,
					)}
					style={{ transform: "rotateY(180deg)" }}
				>
					<div
						className="notebook-flip-sheet-back absolute inset-y-0 w-[300%] border border-[var(--paper-border)]"
						style={{ left: backLeft }}
					/>
				</div>
			</>
		);
	};

	return (
		<>
			<div
				key={`flip-shadow-${flipState.id}`}
				aria-hidden="true"
				className={cn(
					"pointer-events-none absolute inset-0 z-20",
					isNext ? "notebook-flip-shadow-next" : "notebook-flip-shadow-prev",
				)}
			/>

			<div
				key={`flip-leaf-${flipState.id}`}
				aria-hidden="true"
				onAnimationEnd={(event) => {
					if (event.target === event.currentTarget) {
						onFinish(flipState.id);
					}
				}}
				className={cn(
					"notebook-flip-root pointer-events-none absolute inset-y-0 left-0 z-30 w-[33.3334%]",
					isNext ? "notebook-flip-seg1-next" : "notebook-flip-seg1-prev",
				)}
			>
				{renderSliceFaces(0)}

				<div
					className={cn(
						"notebook-flip-seg pointer-events-none absolute inset-y-0 left-full w-full",
						isNext ? "notebook-flip-seg2-next" : "notebook-flip-seg2-prev",
					)}
				>
					{renderSliceFaces(1)}

					<div
						className={cn(
							"notebook-flip-seg pointer-events-none absolute inset-y-0 left-full w-full",
							isNext ? "notebook-flip-seg3-next" : "notebook-flip-seg3-prev",
						)}
					>
						{renderSliceFaces(2)}
					</div>
				</div>
			</div>
		</>
	);
}
