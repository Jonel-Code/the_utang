import * as THREE from "three";

export type PaperStyle = "receipt" | "sticky" | "notebook" | "yellowpages";

export interface PaperPalette {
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

export const LIGHT_PALETTES: Record<PaperStyle, PaperPalette> = {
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

export const DARK_PALETTES: Record<PaperStyle, PaperPalette> = {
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

export function paperStyleToIndex(style: PaperStyle): number {
	if (style === "sticky") return 1;
	if (style === "notebook") return 2;
	// Both "receipt" and "yellowpages" share geometry style 0 and differ via palette uniforms.
	return 0;
}

export function getPaperPalette(
	style: PaperStyle,
	isDark: boolean,
): PaperPalette {
	return isDark ? DARK_PALETTES[style] : LIGHT_PALETTES[style];
}
