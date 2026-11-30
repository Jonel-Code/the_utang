import { useEffect, useRef } from "react";
import * as THREE from "three";
import { cn } from "#/lib/utils";
import type { PaperStyle } from "./shaders/paperPalettes";
import {
	getSharedPaperEngine,
	type PaperCardInstance,
	type PaperCardParams,
	warmPaperShaderEngine,
} from "./shaders/SharedPaperShaderEngine";
import { useIsomorphicLayoutEffect } from "./utils/dom";

export type { PaperStyle };
export { warmPaperShaderEngine };
export type PaperShaderReadyMode = "webgl" | "fallback";

export interface PaperShaderCanvasProps {
	/** Visual paper type: torn receipt, Post-it sticky note, ruled notebook page, or Yellow Pages */
	paperStyle?: PaperStyle;
	/** Render a procedural hand-ripped edge along the bottom */
	tornBottom?: boolean;
	/** Render a procedural hand-ripped edge along the top */
	tornTop?: boolean;
	/** Carve semicircular ticket-stub notches into the left & right edges */
	ticketNotches?: boolean;
	/** Irregularity/amplitude of the ripped paper edge (0 to 2) */
	tearRoughness?: number;
	/** Deterministic seed so each paper sheet has a unique tear */
	tearSeed?: number;
	/** Intensity of procedural paper fiber grain (0 to 1) */
	grainStrength?: number;
	/** Intensity of soft warm lamp sheen following the cursor (0 to 1) */
	lightStrength?: number;
	/** Animation speed multiplier (0 pauses time drift) */
	motionSpeed?: number;
	/** Canvas bleed padding [left, bottom, right, top] in CSS px for shadow & tear */
	padding?: [number, number, number, number];
	/** Invoked synchronously once the first paper frame is drawn (or on WebGL fallback) */
	onReady?: (mode: PaperShaderReadyMode) => void;
	className?: string;
}

export function PaperShaderCanvas({
	paperStyle = "receipt",
	tornBottom = true,
	tornTop = false,
	ticketNotches = false,
	tearRoughness = 1,
	tearSeed = 1.7,
	grainStrength = 0.09,
	lightStrength = 0.07,
	motionSpeed = 0.6,
	padding = [10, 18, 10, 8],
	onReady,
	className,
}: PaperShaderCanvasProps) {
	const hostRef = useRef<HTMLDivElement | null>(null);
	const onReadyRef = useRef(onReady);
	onReadyRef.current = onReady;

	const paramsRef = useRef<PaperCardParams>({
		paperStyle,
		tornBottom,
		tornTop,
		ticketNotches,
		tearRoughness,
		tearSeed,
		grainStrength,
		lightStrength,
		motionSpeed,
		padding,
	});
	const cardRef = useRef<PaperCardInstance | null>(null);
	const syncSizeRef = useRef<(() => void) | null>(null);

	const [padL, padB, padR, padT] = padding;

	useEffect(() => {
		const prevPadding = paramsRef.current.padding;
		const paddingChanged =
			prevPadding[0] !== padL ||
			prevPadding[1] !== padB ||
			prevPadding[2] !== padR ||
			prevPadding[3] !== padT;
		const nextParams: PaperCardParams = {
			paperStyle,
			tornBottom,
			tornTop,
			ticketNotches,
			tearRoughness,
			tearSeed,
			grainStrength,
			lightStrength,
			motionSpeed,
			padding: [padL, padB, padR, padT],
		};
		paramsRef.current = nextParams;

		const card = cardRef.current;
		if (!card) return;
		card.params = nextParams;
		if (paddingChanged) {
			syncSizeRef.current?.();
		} else {
			getSharedPaperEngine()?.renderCard(card);
		}
	}, [
		paperStyle,
		tornBottom,
		tornTop,
		ticketNotches,
		tearRoughness,
		tearSeed,
		grainStrength,
		lightStrength,
		motionSpeed,
		padL,
		padB,
		padR,
		padT,
	]);

	useIsomorphicLayoutEffect(() => {
		const host = hostRef.current;
		if (!host || typeof window === "undefined") return;

		const engine = getSharedPaperEngine();
		if (!engine) {
			onReadyRef.current?.("fallback");
			return;
		}

		const canvas = document.createElement("canvas");
		canvas.style.width = "100%";
		canvas.style.height = "100%";
		canvas.style.display = "block";
		const ctx = canvas.getContext("2d");
		if (!ctx) {
			onReadyRef.current?.("fallback");
			return;
		}
		host.appendChild(canvas);

		const card: PaperCardInstance = {
			canvas,
			ctx,
			cssWidth: 0,
			cssHeight: 0,
			pxWidth: 0,
			pxHeight: 0,
			time: 0,
			mouse: new THREE.Vector2(0.5, 0.5),
			targetMouse: new THREE.Vector2(0.5, 0.5),
			rippleOrigin: new THREE.Vector2(0.5, 0.5),
			rippleTime: -10,
			params: paramsRef.current,
		};
		cardRef.current = card;

		let cachedRect: DOMRect | null = null;
		let readyFired = false;

		const refreshRect = () => {
			cachedRect = host.getBoundingClientRect();
		};

		const syncSize = () => {
			const width = host.clientWidth;
			const height = host.clientHeight;
			if (width <= 0 || height <= 0) return;

			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			const pxWidth = Math.max(Math.round(width * dpr), 1);
			const pxHeight = Math.max(Math.round(height * dpr), 1);

			if (
				width !== card.cssWidth ||
				height !== card.cssHeight ||
				pxWidth !== card.pxWidth ||
				pxHeight !== card.pxHeight
			) {
				card.cssWidth = width;
				card.cssHeight = height;
				card.pxWidth = pxWidth;
				card.pxHeight = pxHeight;
				canvas.width = pxWidth;
				canvas.height = pxHeight;
			}
			cachedRect = null;
			engine.renderCard(card);
			if (!readyFired) {
				readyFired = true;
				onReadyRef.current?.("webgl");
			}
		};
		syncSizeRef.current = syncSize;

		// Synchronously measure & draw the first paper frame BEFORE browser paint.
		syncSize();
		engine.register(card);

		const resizeObserver = new ResizeObserver(syncSize);
		resizeObserver.observe(host);

		const invalidateRect = () => {
			cachedRect = null;
		};
		window.addEventListener("scroll", invalidateRect, { passive: true });

		const parentEl = host.parentElement;
		const handlePointerEnter = () => {
			refreshRect();
		};
		const handlePointerMove = (event: PointerEvent) => {
			if (!cachedRect) refreshRect();
			const rect = cachedRect;
			if (!rect || rect.width <= 0 || rect.height <= 0) return;
			const x = (event.clientX - rect.left) / rect.width;
			const y = 1 - (event.clientY - rect.top) / rect.height;
			card.targetMouse.set(
				Math.min(Math.max(x, 0), 1),
				Math.min(Math.max(y, 0), 1),
			);
		};
		const handlePointerDown = (event: PointerEvent) => {
			refreshRect();
			const rect = cachedRect;
			if (!rect || rect.width <= 0 || rect.height <= 0) return;
			const x = (event.clientX - rect.left) / rect.width;
			const y = 1 - (event.clientY - rect.top) / rect.height;
			card.rippleOrigin.set(x, y);
			card.rippleTime = card.time;
		};

		parentEl?.addEventListener("pointerenter", handlePointerEnter, {
			passive: true,
		});
		parentEl?.addEventListener("pointermove", handlePointerMove, {
			passive: true,
		});
		parentEl?.addEventListener("pointerdown", handlePointerDown, {
			passive: true,
		});

		return () => {
			engine.unregister(card);
			window.removeEventListener("scroll", invalidateRect);
			resizeObserver.disconnect();
			parentEl?.removeEventListener("pointerenter", handlePointerEnter);
			parentEl?.removeEventListener("pointermove", handlePointerMove);
			parentEl?.removeEventListener("pointerdown", handlePointerDown);
			if (canvas.parentNode === host) {
				host.removeChild(canvas);
			}
			cardRef.current = null;
			syncSizeRef.current = null;
		};
	}, []);

	return (
		<div
			ref={hostRef}
			aria-hidden="true"
			style={{
				left: -padL,
				bottom: -padB,
				right: -padR,
				top: -padT,
			}}
			className={cn("pointer-events-none absolute overflow-visible", className)}
		/>
	);
}
