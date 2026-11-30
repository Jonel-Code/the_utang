import * as THREE from "three";
import { prefersReducedMotion } from "../utils/dom";
import {
	getPaperPalette,
	type PaperStyle,
	paperStyleToIndex,
} from "./paperPalettes";
import { PAPER_FRAGMENT_SHADER, PAPER_VERTEX_SHADER } from "./paperShader";

export interface PaperCardParams {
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

export interface PaperCardInstance {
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

function readIsDark(): boolean {
	if (typeof document === "undefined") return false;
	return document.documentElement.classList.contains("dark");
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
export class SharedPaperShaderEngine {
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
	private readonly reducedMotion = prefersReducedMotion();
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

		const initialPalette = getPaperPalette("receipt", this.isDark);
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

		// Pre-compile the GLSL program once during engine boot.
		this.renderer.compile(this.scene, this.camera);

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
		if (!this.reducedMotion) {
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

		// Grow the shared off-screen WebGL backing buffer monotonically to avoid reallocations.
		if (card.pxWidth > this.maxPxW || card.pxHeight > this.maxPxH) {
			this.maxPxW = Math.max(this.maxPxW, card.pxWidth);
			this.maxPxH = Math.max(this.maxPxH, card.pxHeight);
			this.renderer.setSize(this.maxPxW, this.maxPxH, false);
		}

		const p = card.params;
		const palette = getPaperPalette(p.paperStyle, this.isDark);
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

		// Render into the top-left rectangle of the shared WebGL canvas (WebGL Y=0 is bottom).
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

export function getSharedPaperEngine(): SharedPaperShaderEngine | null {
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
