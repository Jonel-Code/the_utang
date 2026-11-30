import { useEffect, useRef } from "react";
import * as THREE from "three";
import { cn } from "#/lib/utils";
import {
	PAPER_FRAGMENT_SHADER,
	PAPER_VERTEX_SHADER,
} from "./shaders/paperShader";

export type PaperStyle = "receipt" | "sticky" | "notebook";

export interface PaperShaderCanvasProps {
	/** Visual paper type: torn receipt, Post-it sticky note, or ruled notebook page */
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
	/** Invoked after the WebGL canvas has rendered its first frame */
	onReady?: () => void;
	className?: string;
}

/**
 * Staggers WebGL context creation & GLSL shader compilation across animation
 * frames (max 1 init per frame, after the route transition paints) so mounting
 * multiple `ReceiptPaper` cards on a page never freezes the UI thread.
 */
const pendingWebGlInits: Array<() => void> = [];
let webGlFlushScheduled = false;

function scheduleWebGlInit(task: () => void): () => void {
	let cancelled = false;
	const wrapped = () => {
		if (!cancelled) {
			task();
		}
	};
	pendingWebGlInits.push(wrapped);

	const pump = () => {
		const next = pendingWebGlInits.shift();
		if (next) {
			next();
		}
		if (pendingWebGlInits.length > 0) {
			window.requestAnimationFrame(pump);
		} else {
			webGlFlushScheduled = false;
		}
	};

	if (!webGlFlushScheduled && typeof window !== "undefined") {
		webGlFlushScheduled = true;
		// Let the 180ms page transition finish at locked 60fps before compiling shaders
		window.setTimeout(() => {
			window.requestAnimationFrame(pump);
		}, 200);
	}

	return () => {
		cancelled = true;
		const idx = pendingWebGlInits.indexOf(wrapped);
		if (idx !== -1) {
			pendingWebGlInits.splice(idx, 1);
		}
	};
}

interface PaperPalette {
	base: THREE.Color;
	fiber: THREE.Color;
	deckle: THREE.Color;
	glow: THREE.Color;
	edge: THREE.Color;
	rule: THREE.Color;
	margin: THREE.Color;
	shadow: THREE.Color;
	shadowAlpha: number;
}

const LIGHT_PALETTES: Record<PaperStyle, PaperPalette> = {
	receipt: {
		base: new THREE.Color("#faf6ed"),
		fiber: new THREE.Color("#f3ece0"),
		deckle: new THREE.Color("#fffefb"),
		glow: new THREE.Color("#fdfbf6"),
		edge: new THREE.Color("#8b7b66"),
		rule: new THREE.Color("#8ca6b8"),
		margin: new THREE.Color("#c97b6d"),
		shadow: new THREE.Color("#4a3a26"),
		shadowAlpha: 0.14,
	},
	sticky: {
		base: new THREE.Color("#fbf1b6"),
		fiber: new THREE.Color("#f2e49a"),
		deckle: new THREE.Color("#fef8d4"),
		glow: new THREE.Color("#fff9d8"),
		edge: new THREE.Color("#c4b26b"),
		rule: new THREE.Color("#d0be78"),
		margin: new THREE.Color("#d0be78"),
		shadow: new THREE.Color("#524221"),
		shadowAlpha: 0.16,
	},
	notebook: {
		base: new THREE.Color("#fcf9f2"),
		fiber: new THREE.Color("#f2eadb"),
		deckle: new THREE.Color("#ffffff"),
		glow: new THREE.Color("#fffdf8"),
		edge: new THREE.Color("#9e8e79"),
		rule: new THREE.Color("#7f9fb8"),
		margin: new THREE.Color("#cf7a6c"),
		shadow: new THREE.Color("#473926"),
		shadowAlpha: 0.13,
	},
};

const DARK_PALETTES: Record<PaperStyle, PaperPalette> = {
	// Warm smoked-kraft cotton receipt paper
	receipt: {
		base: new THREE.Color("#3a312b"),
		fiber: new THREE.Color("#52463e"),
		deckle: new THREE.Color("#827062"),
		glow: new THREE.Color("#574a41"),
		edge: new THREE.Color("#917f70"),
		rule: new THREE.Color("#748b9c"),
		margin: new THREE.Color("#b86d60"),
		shadow: new THREE.Color("#090807"),
		shadowAlpha: 0.4,
	},
	// Deep amber-ochre sticky-note paper
	sticky: {
		base: new THREE.Color("#4a3e20"),
		fiber: new THREE.Color("#65552c"),
		deckle: new THREE.Color("#7e6b38"),
		glow: new THREE.Color("#736133"),
		edge: new THREE.Color("#a68f51"),
		rule: new THREE.Color("#85723e"),
		margin: new THREE.Color("#85723e"),
		shadow: new THREE.Color("#090806"),
		shadowAlpha: 0.42,
	},
	// Deep indigo-slate ruled notebook paper
	notebook: {
		base: new THREE.Color("#23303f"),
		fiber: new THREE.Color("#34475c"),
		deckle: new THREE.Color("#4b637d"),
		glow: new THREE.Color("#3a5068"),
		edge: new THREE.Color("#6f8aa8"),
		rule: new THREE.Color("#85aed1"),
		margin: new THREE.Color("#d67c6e"),
		shadow: new THREE.Color("#070a0f"),
		shadowAlpha: 0.42,
	},
};

function paperStyleToIndex(style: PaperStyle): number {
	if (style === "sticky") return 1;
	if (style === "notebook") return 2;
	return 0;
}

function readIsDark(): boolean {
	if (typeof document === "undefined") return false;
	return document.documentElement.classList.contains("dark");
}

function getPalette(style: PaperStyle, isDark: boolean): PaperPalette {
	return isDark ? DARK_PALETTES[style] : LIGHT_PALETTES[style];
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
	const paramsRef = useRef({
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
	const uniformsRef = useRef<{
		uTime: { value: number };
		uResolution: { value: THREE.Vector2 };
		uMouse: { value: THREE.Vector2 };
		uRippleOrigin: { value: THREE.Vector2 };
		uRippleTime: { value: number };
		uGrainStrength: { value: number };
		uLightStrength: { value: number };
		uTornBottom: { value: number };
		uTornTop: { value: number };
		uTicketNotches: { value: number };
		uTearRoughness: { value: number };
		uSeed: { value: number };
		uPaperStyle: { value: number };
		uIsDark: { value: number };
		uPadding: { value: THREE.Vector4 };
		uBaseColor: { value: THREE.Color };
		uFiberColor: { value: THREE.Color };
		uDeckleColor: { value: THREE.Color };
		uGlowColor: { value: THREE.Color };
		uEdgeColor: { value: THREE.Color };
		uRuleColor: { value: THREE.Color };
		uMarginColor: { value: THREE.Color };
		uShadowColor: { value: THREE.Color };
		uShadowAlpha: { value: number };
	} | null>(null);
	const syncSizeRef = useRef<(() => void) | null>(null);
	const syncPaletteRef = useRef<((render?: boolean) => void) | null>(null);
	const renderOnceRef = useRef<(() => void) | null>(null);

	const [padL, padB, padR, padT] = padding;

	useEffect(() => {
		const prevPadding = paramsRef.current.padding;
		const paddingChanged =
			prevPadding[0] !== padL ||
			prevPadding[1] !== padB ||
			prevPadding[2] !== padR ||
			prevPadding[3] !== padT;
		paramsRef.current = {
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
		if (!uniformsRef.current) return;
		uniformsRef.current.uPaperStyle.value = paperStyleToIndex(paperStyle);
		uniformsRef.current.uTornBottom.value = tornBottom ? 1 : 0;
		uniformsRef.current.uTornTop.value = tornTop ? 1 : 0;
		uniformsRef.current.uTicketNotches.value = ticketNotches ? 1 : 0;
		uniformsRef.current.uTearRoughness.value = tearRoughness;
		uniformsRef.current.uSeed.value = tearSeed;
		uniformsRef.current.uGrainStrength.value = grainStrength;
		uniformsRef.current.uLightStrength.value = lightStrength;
		uniformsRef.current.uPadding.value.set(padL, padB, padR, padT);
		syncPaletteRef.current?.(false);
		if (paddingChanged) {
			syncSizeRef.current?.();
		} else {
			renderOnceRef.current?.();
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

	useEffect(() => {
		const host = hostRef.current;
		if (!host || typeof window === "undefined") return;

		let disposed = false;
		let cleanupWebGl: (() => void) | null = null;

		const cancelScheduled = scheduleWebGlInit(() => {
			if (disposed || !host.isConnected) return;

			let renderer: THREE.WebGLRenderer;
			try {
				renderer = new THREE.WebGLRenderer({
					alpha: true,
					antialias: true,
					premultipliedAlpha: false,
					powerPreference: "low-power",
				});
			} catch {
				return;
			}

			renderer.setClearColor(0x000000, 0);
			renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
			renderer.domElement.style.width = "100%";
			renderer.domElement.style.height = "100%";
			renderer.domElement.style.display = "block";
			host.appendChild(renderer.domElement);

			const scene = new THREE.Scene();
			const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

			const p = paramsRef.current;
			const initialIsDark = readIsDark();
			const initialPalette = getPalette(p.paperStyle, initialIsDark);
			const uniforms = {
				uTime: { value: 0 },
				uResolution: {
					value: new THREE.Vector2(
						Math.max(host.clientWidth, 1),
						Math.max(host.clientHeight, 1),
					),
				},
				uMouse: { value: new THREE.Vector2(0.5, 0.5) },
				uRippleOrigin: { value: new THREE.Vector2(0.5, 0.5) },
				uRippleTime: { value: -10 },
				uGrainStrength: { value: p.grainStrength },
				uLightStrength: { value: p.lightStrength },
				uTornBottom: { value: p.tornBottom ? 1 : 0 },
				uTornTop: { value: p.tornTop ? 1 : 0 },
				uTicketNotches: { value: p.ticketNotches ? 1 : 0 },
				uTearRoughness: { value: p.tearRoughness },
				uSeed: { value: p.tearSeed },
				uPaperStyle: { value: paperStyleToIndex(p.paperStyle) },
				uIsDark: { value: initialIsDark ? 1 : 0 },
				uPadding: {
					value: new THREE.Vector4(
						p.padding[0],
						p.padding[1],
						p.padding[2],
						p.padding[3],
					),
				},
				uBaseColor: { value: initialPalette.base.clone() },
				uFiberColor: { value: initialPalette.fiber.clone() },
				uDeckleColor: { value: initialPalette.deckle.clone() },
				uGlowColor: { value: initialPalette.glow.clone() },
				uEdgeColor: { value: initialPalette.edge.clone() },
				uRuleColor: { value: initialPalette.rule.clone() },
				uMarginColor: { value: initialPalette.margin.clone() },
				uShadowColor: { value: initialPalette.shadow.clone() },
				uShadowAlpha: { value: initialPalette.shadowAlpha },
			};
			uniformsRef.current = uniforms;

			const geometry = new THREE.PlaneGeometry(2, 2);
			const material = new THREE.ShaderMaterial({
				vertexShader: PAPER_VERTEX_SHADER,
				fragmentShader: PAPER_FRAGMENT_SHADER,
				uniforms,
				transparent: true,
				depthWrite: false,
				depthTest: false,
			});
			const mesh = new THREE.Mesh(geometry, material);
			scene.add(mesh);

			const targetMouse = new THREE.Vector2(0.5, 0.5);
			const prefersReducedMotion = window.matchMedia(
				"(prefers-reduced-motion: reduce)",
			).matches;

			const renderOnce = () => {
				renderer.render(scene, camera);
			};
			renderOnceRef.current = renderOnce;

			let lastWidth = 0;
			let lastHeight = 0;
			let lastDpr = 0;
			let cachedRect: DOMRect | null = null;

			const refreshRect = () => {
				cachedRect = host.getBoundingClientRect();
			};

			const syncSize = () => {
				const width = Math.max(host.clientWidth, 1);
				const height = Math.max(host.clientHeight, 1);
				const dpr = Math.min(window.devicePixelRatio || 1, 2);
				if (width !== lastWidth || height !== lastHeight || dpr !== lastDpr) {
					lastWidth = width;
					lastHeight = height;
					lastDpr = dpr;
					renderer.setPixelRatio(dpr);
					renderer.setSize(width, height, false);
					uniforms.uResolution.value.set(width, height);
				}
				cachedRect = null;
				renderOnce();
			};
			syncSizeRef.current = syncSize;

			const syncPalette = (shouldRender = true) => {
				const isDark = readIsDark();
				const palette = getPalette(paramsRef.current.paperStyle, isDark);
				uniforms.uIsDark.value = isDark ? 1 : 0;
				uniforms.uBaseColor.value.copy(palette.base);
				uniforms.uFiberColor.value.copy(palette.fiber);
				uniforms.uDeckleColor.value.copy(palette.deckle);
				uniforms.uGlowColor.value.copy(palette.glow);
				uniforms.uEdgeColor.value.copy(palette.edge);
				uniforms.uRuleColor.value.copy(palette.rule);
				uniforms.uMarginColor.value.copy(palette.margin);
				uniforms.uShadowColor.value.copy(palette.shadow);
				uniforms.uShadowAlpha.value = palette.shadowAlpha;
				if (shouldRender) {
					renderOnce();
				}
			};
			syncPaletteRef.current = syncPalette;

			syncSize();
			onReadyRef.current?.();
			const resizeObserver = new ResizeObserver(syncSize);
			resizeObserver.observe(host);

			const invalidateRect = () => {
				cachedRect = null;
			};
			window.addEventListener("scroll", invalidateRect, { passive: true });

			const themeObserver = new MutationObserver(() => syncPalette(true));
			themeObserver.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ["class"],
			});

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
				targetMouse.set(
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
				uniforms.uRippleOrigin.value.set(x, y);
				uniforms.uRippleTime.value = uniforms.uTime.value;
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

			let rafId = 0;
			let lastTimestamp = performance.now();

			const renderFrame = (now: number) => {
				const deltaSeconds = Math.min((now - lastTimestamp) / 1000, 0.1);
				lastTimestamp = now;

				uniforms.uTime.value += deltaSeconds * paramsRef.current.motionSpeed;
				uniforms.uMouse.value.lerp(targetMouse, 0.08);
				renderer.render(scene, camera);

				rafId = window.requestAnimationFrame(renderFrame);
			};

			if (prefersReducedMotion) {
				renderOnce();
			} else {
				rafId = window.requestAnimationFrame(renderFrame);
			}

			cleanupWebGl = () => {
				if (rafId) window.cancelAnimationFrame(rafId);
				window.removeEventListener("scroll", invalidateRect);
				resizeObserver.disconnect();
				themeObserver.disconnect();
				parentEl?.removeEventListener("pointerenter", handlePointerEnter);
				parentEl?.removeEventListener("pointermove", handlePointerMove);
				parentEl?.removeEventListener("pointerdown", handlePointerDown);
				geometry.dispose();
				material.dispose();
				renderer.dispose();
				if (renderer.domElement.parentNode === host) {
					host.removeChild(renderer.domElement);
				}
				uniformsRef.current = null;
				syncSizeRef.current = null;
				syncPaletteRef.current = null;
				renderOnceRef.current = null;
			};
		});

		return () => {
			disposed = true;
			cancelScheduled();
			cleanupWebGl?.();
			cleanupWebGl = null;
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
