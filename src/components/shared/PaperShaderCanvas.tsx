import { useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { cn } from "#/lib/utils";
import {
	PAPER_FRAGMENT_SHADER,
	PAPER_VERTEX_SHADER,
} from "./shaders/paperShader";

const useIsomorphicLayoutEffect =
	typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type PaperStyle = "receipt" | "sticky" | "notebook" | "yellowpages";
export type PaperShaderReadyMode = "webgl" | "fallback";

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
	/** Invoked synchronously once the first paper frame is drawn (or on WebGL fallback) */
	onReady?: (mode: PaperShaderReadyMode) => void;
	className?: string;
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
	yellowpages: {
		base: new THREE.Color("#f2da7d"),
		fiber: new THREE.Color("#e2c052"),
		deckle: new THREE.Color("#fbf0c2"),
		glow: new THREE.Color("#f9e9a6"),
		edge: new THREE.Color("#947a2f"),
		rule: new THREE.Color("#b3994d"),
		margin: new THREE.Color("#b3994d"),
		shadow: new THREE.Color("#4d3c16"),
		shadowAlpha: 0.16,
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
	// Weathered vintage dark-ochre Yellow Pages newsprint
	yellowpages: {
		base: new THREE.Color("#54431b"),
		fiber: new THREE.Color("#6d5724"),
		deckle: new THREE.Color("#987b38"),
		glow: new THREE.Color("#7c642b"),
		edge: new THREE.Color("#b5974e"),
		rule: new THREE.Color("#8f763c"),
		margin: new THREE.Color("#8f763c"),
		shadow: new THREE.Color("#080704"),
		shadowAlpha: 0.44,
	},
};

interface PaperCardParams {
	paperStyle: PaperStyle;
	tornBottom: boolean;
	tornTop: boolean;
	ticketNotches: boolean;
	tearRoughness: number;
	tearSeed: number;
	grainStrength: number;
	lightStrength: number;
	motionSpeed: number;
	padding: [number, number, number, number];
}

interface PaperCardInstance {
	canvas: HTMLCanvasElement;
	ctx: CanvasRenderingContext2D;
	cssWidth: number;
	cssHeight: number;
	pxWidth: number;
	pxHeight: number;
	time: number;
	mouse: THREE.Vector2;
	targetMouse: THREE.Vector2;
	rippleOrigin: THREE.Vector2;
	rippleTime: number;
	params: PaperCardParams;
}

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

/**
 * Single shared WebGL engine for the entire app.
 *
 * Compiles the paper GLSL shader ONCE per browser tab instead of creating a new
 * WebGL context & compiling shaders on every card, modal, or page transition.
 * Each mounted `PaperShaderCanvas` owns a lightweight 2D `<canvas>` and blits
 * its rendered region from the shared WebGL buffer in <0.5ms synchronously
 * inside `useLayoutEffect` so paper and content always paint on the exact same frame.
 */
class SharedPaperShaderEngine {
	private readonly renderer: THREE.WebGLRenderer;
	private readonly scene: THREE.Scene;
	private readonly camera: THREE.OrthographicCamera;
	private readonly uniforms: {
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
	};

	private readonly cards = new Set<PaperCardInstance>();
	private maxPxW = 64;
	private maxPxH = 64;
	private isDark = readIsDark();
	private rafId = 0;
	private lastTimestamp = 0;
	private prefersReducedMotion = false;
	private readonly themeObserver: MutationObserver;

	constructor() {
		this.renderer = new THREE.WebGLRenderer({
			alpha: true,
			antialias: true,
			premultipliedAlpha: false,
			powerPreference: "low-power",
		});
		this.renderer.setClearColor(0x000000, 0);
		this.renderer.setPixelRatio(1);
		this.renderer.setSize(this.maxPxW, this.maxPxH, false);

		this.scene = new THREE.Scene();
		this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

		const initialPalette = getPalette("receipt", this.isDark);
		this.uniforms = {
			uTime: { value: 0 },
			uResolution: { value: new THREE.Vector2(64, 64) },
			uMouse: { value: new THREE.Vector2(0.5, 0.5) },
			uRippleOrigin: { value: new THREE.Vector2(0.5, 0.5) },
			uRippleTime: { value: -10 },
			uGrainStrength: { value: 0.09 },
			uLightStrength: { value: 0.07 },
			uTornBottom: { value: 1 },
			uTornTop: { value: 0 },
			uTicketNotches: { value: 0 },
			uTearRoughness: { value: 1 },
			uSeed: { value: 1.7 },
			uPaperStyle: { value: 0 },
			uIsDark: { value: this.isDark ? 1 : 0 },
			uPadding: { value: new THREE.Vector4(10, 18, 10, 8) },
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

		const geometry = new THREE.PlaneGeometry(2, 2);
		const material = new THREE.ShaderMaterial({
			vertexShader: PAPER_VERTEX_SHADER,
			fragmentShader: PAPER_FRAGMENT_SHADER,
			uniforms: this.uniforms,
			transparent: true,
			depthWrite: false,
			depthTest: false,
		});
		this.scene.add(new THREE.Mesh(geometry, material));

		// Pre-compile the GLSL program once during engine boot
		this.renderer.compile(this.scene, this.camera);

		this.prefersReducedMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;

		this.themeObserver = new MutationObserver(() => {
			this.isDark = readIsDark();
			for (const card of this.cards) {
				this.renderCard(card);
			}
		});
		this.themeObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class"],
		});

		this.renderer.domElement.addEventListener("webglcontextlost", (e) => {
			e.preventDefault();
			sharedEngine = null;
			this.stopLoop();
			this.themeObserver.disconnect();
		});
	}

	register(card: PaperCardInstance): void {
		this.cards.add(card);
		this.renderCard(card);
		if (!this.prefersReducedMotion) {
			this.ensureLoop();
		}
	}

	unregister(card: PaperCardInstance): void {
		this.cards.delete(card);
		if (this.cards.size === 0) {
			this.stopLoop();
		}
	}

	renderCard(card: PaperCardInstance): void {
		if (card.pxWidth <= 0 || card.pxHeight <= 0) return;

		// Grow the shared off-screen WebGL backing buffer monotonically to avoid reallocations
		if (card.pxWidth > this.maxPxW || card.pxHeight > this.maxPxH) {
			this.maxPxW = Math.max(this.maxPxW, card.pxWidth);
			this.maxPxH = Math.max(this.maxPxH, card.pxHeight);
			this.renderer.setSize(this.maxPxW, this.maxPxH, false);
		}

		const p = card.params;
		const palette = getPalette(p.paperStyle, this.isDark);
		const u = this.uniforms;

		u.uTime.value = card.time;
		u.uResolution.value.set(card.cssWidth, card.cssHeight);
		u.uMouse.value.copy(card.mouse);
		u.uRippleOrigin.value.copy(card.rippleOrigin);
		u.uRippleTime.value = card.rippleTime;
		u.uGrainStrength.value = p.grainStrength;
		u.uLightStrength.value = p.lightStrength;
		u.uTornBottom.value = p.tornBottom ? 1 : 0;
		u.uTornTop.value = p.tornTop ? 1 : 0;
		u.uTicketNotches.value = p.ticketNotches ? 1 : 0;
		u.uTearRoughness.value = p.tearRoughness;
		u.uSeed.value = p.tearSeed;
		u.uPaperStyle.value = paperStyleToIndex(p.paperStyle);
		u.uIsDark.value = this.isDark ? 1 : 0;
		u.uPadding.value.set(
			p.padding[0],
			p.padding[1],
			p.padding[2],
			p.padding[3],
		);
		u.uBaseColor.value.copy(palette.base);
		u.uFiberColor.value.copy(palette.fiber);
		u.uDeckleColor.value.copy(palette.deckle);
		u.uGlowColor.value.copy(palette.glow);
		u.uEdgeColor.value.copy(palette.edge);
		u.uRuleColor.value.copy(palette.rule);
		u.uMarginColor.value.copy(palette.margin);
		u.uShadowColor.value.copy(palette.shadow);
		u.uShadowAlpha.value = palette.shadowAlpha;

		// Render into the top-left rectangle of the shared WebGL canvas (WebGL Y=0 is bottom)
		const vpY = this.maxPxH - card.pxHeight;
		this.renderer.setViewport(0, vpY, card.pxWidth, card.pxHeight);
		this.renderer.setScissor(0, vpY, card.pxWidth, card.pxHeight);
		this.renderer.setScissorTest(true);
		this.renderer.clear();
		this.renderer.render(this.scene, this.camera);

		card.ctx.clearRect(0, 0, card.pxWidth, card.pxHeight);
		card.ctx.drawImage(
			this.renderer.domElement,
			0,
			0,
			card.pxWidth,
			card.pxHeight,
			0,
			0,
			card.pxWidth,
			card.pxHeight,
		);
	}

	private ensureLoop(): void {
		if (this.rafId || this.cards.size === 0) return;
		this.lastTimestamp = performance.now();
		this.rafId = window.requestAnimationFrame(this.tick);
	}

	private stopLoop(): void {
		if (this.rafId) {
			window.cancelAnimationFrame(this.rafId);
			this.rafId = 0;
		}
	}

	private readonly tick = (now: number): void => {
		this.rafId = 0;
		if (this.cards.size === 0) return;

		const deltaSeconds = Math.min((now - this.lastTimestamp) / 1000, 0.1);
		this.lastTimestamp = now;

		for (const card of this.cards) {
			if (card.pxWidth <= 0 || card.pxHeight <= 0) continue;
			card.time += deltaSeconds * card.params.motionSpeed;
			card.mouse.lerp(card.targetMouse, 0.08);
			this.renderCard(card);
		}

		this.rafId = window.requestAnimationFrame(this.tick);
	};
}

let sharedEngine: SharedPaperShaderEngine | null = null;
let webGlUnavailable = false;

function getSharedPaperEngine(): SharedPaperShaderEngine | null {
	if (typeof window === "undefined" || webGlUnavailable) return null;
	if (!sharedEngine) {
		try {
			sharedEngine = new SharedPaperShaderEngine();
		} catch {
			webGlUnavailable = true;
			return null;
		}
	}
	return sharedEngine;
}

/**
 * Pre-warms the singleton WebGL paper engine once during app hydration so
 * subsequent page transitions and modals draw their shader in <0.5ms.
 */
export function warmPaperShaderEngine(): void {
	getSharedPaperEngine();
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

		// Synchronously measure & draw the first paper frame BEFORE browser paint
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
