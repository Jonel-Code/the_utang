import { type PointerEvent, type RefObject, useEffect, useRef } from "react";
import { prefersReducedMotion } from "../utils/dom";
import { SWIPE_THRESHOLD_PX } from "./requestMotion";

interface UseReceiptSwipeOptions {
	cardRef: RefObject<HTMLDivElement | null>;
	activeAnimRef: RefObject<Animation | null>;
	canSwipe: boolean;
	onSwipe: (direction: "next" | "prev") => void;
}

/**
 * Handles horizontal pointer-drag gestures on the topmost pending receipt card,
 * using `requestAnimationFrame` for 60fps transform updates and Web Animations API
 * for spring-back on sub-threshold drags.
 */
export function useReceiptSwipe({
	cardRef,
	activeAnimRef,
	canSwipe,
	onSwipe,
}: UseReceiptSwipeOptions) {
	const dragStartXRef = useRef<number | null>(null);
	const dragXRef = useRef(0);
	const dragRafRef = useRef<number | null>(null);

	useEffect(() => {
		return () => {
			if (dragRafRef.current !== null) {
				window.cancelAnimationFrame(dragRafRef.current);
				dragRafRef.current = null;
			}
		};
	}, []);

	const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
		if (!canSwipe) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest("button, a, input")) return;

		activeAnimRef.current?.cancel();
		activeAnimRef.current = null;
		dragStartXRef.current = event.clientX;
		dragXRef.current = 0;
		const el = cardRef.current;
		if (el) {
			el.dataset.dragging = "true";
		}
		event.currentTarget.setPointerCapture(event.pointerId);
	};

	const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
		if (dragStartXRef.current === null) return;
		const delta = event.clientX - dragStartXRef.current;
		dragXRef.current = Math.max(-140, Math.min(140, delta));

		if (dragRafRef.current === null) {
			dragRafRef.current = window.requestAnimationFrame(() => {
				dragRafRef.current = null;
				const el = cardRef.current;
				if (!el || dragStartXRef.current === null) return;
				const x = dragXRef.current;
				el.style.transform = `translate3d(${x}px, 0, 0) rotate(${x * 0.035}deg)`;
			});
		}
	};

	const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
		if (dragStartXRef.current === null) return;
		const delta = event.clientX - dragStartXRef.current;
		const lastDragX = dragXRef.current;
		dragStartXRef.current = null;
		dragXRef.current = 0;

		if (dragRafRef.current !== null) {
			window.cancelAnimationFrame(dragRafRef.current);
			dragRafRef.current = null;
		}
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}

		const el = cardRef.current;
		if (el) {
			delete el.dataset.dragging;
		}

		if (delta <= -SWIPE_THRESHOLD_PX) {
			if (el) el.style.transform = "";
			onSwipe("next");
			return;
		}
		if (delta >= SWIPE_THRESHOLD_PX) {
			if (el) el.style.transform = "";
			onSwipe("prev");
			return;
		}

		// Sub-threshold drag: spring smoothly back to rest on the GPU compositor.
		if (el) {
			el.style.transform = "";
			if (
				Math.abs(lastDragX) > 0.5 &&
				!prefersReducedMotion() &&
				typeof el.animate === "function"
			) {
				activeAnimRef.current?.cancel();
				const anim = el.animate(
					[
						{
							transform: `translate3d(${lastDragX}px, 0, 0) rotate(${lastDragX * 0.035}deg)`,
						},
						{ transform: "translate3d(0, 0, 0) rotate(0deg)" },
					],
					{
						duration: 220,
						easing: "cubic-bezier(0.22, 1, 0.36, 1)",
					},
				);
				activeAnimRef.current = anim;
				anim.onfinish = () => {
					if (activeAnimRef.current === anim) {
						activeAnimRef.current = null;
					}
				};
			}
		}
	};

	return {
		onPointerDown,
		onPointerMove,
		onPointerUp: finishDrag,
		onPointerCancel: finishDrag,
	};
}
