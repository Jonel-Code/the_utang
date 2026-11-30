import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { ReceiptPaper } from "./ReceiptPaper";

const meta = {
	title: "Shared/Ledger/ReceiptPaperShader",
	component: ReceiptPaper,
	tags: ["autodocs"],
	parameters: {
		layout: "padded",
	},
	decorators: [
		(Story) => (
			<div className="mx-auto max-w-xl py-8">
				<Story />
			</div>
		),
	],
	argTypes: {
		paperStyle: {
			control: "inline-radio",
			options: ["receipt", "sticky", "notebook", "yellowpages"],
		},
		enableShader: { control: "boolean" },
		tornBottom: { control: "boolean" },
		tornTop: { control: "boolean" },
		ticketNotches: { control: "boolean" },
		tearRoughness: {
			control: { type: "range", min: 0, max: 2, step: 0.05 },
		},
		tearSeed: {
			control: { type: "number", min: 0, max: 100, step: 0.5 },
		},
		grainStrength: {
			control: { type: "range", min: 0, max: 0.4, step: 0.01 },
		},
		lightStrength: {
			control: { type: "range", min: 0, max: 0.3, step: 0.01 },
		},
		motionSpeed: {
			control: { type: "range", min: 0, max: 2, step: 0.1 },
		},
	},
	args: {
		paperStyle: "receipt",
		enableShader: true,
		tornBottom: true,
		tornTop: false,
		ticketNotches: false,
		tearRoughness: 1,
		tearSeed: 2.5,
		grainStrength: 0.09,
		lightStrength: 0.07,
		motionSpeed: 0.6,
		bodyClassName: "p-7",
		children: (
			<div className="space-y-2">
				<p className="text-sm text-[var(--paper-muted)]">
					Switch Paper Style or drag Tear Roughness in Controls
				</p>
				<p className="hand-display text-3xl font-bold text-[var(--paper-ink)]">
					Procedural Three.js Paper Shader
				</p>
				<p className="hand-note text-base text-[var(--paper-muted)]">
					Sharp paper edges, organic cotton-pulp tears, sticky-note curl, and
					ruled notebook pages computed directly in GLSL.
				</p>
			</div>
		),
	},
} satisfies Meta<typeof ReceiptPaper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const StickyNote: Story = {
	args: {
		paperStyle: "sticky",
	},
};

export const NotebookPage: Story = {
	args: {
		paperStyle: "notebook",
		bodyClassName: "pl-12 pr-7 py-7",
	},
};

export const RippedTopAndBottom: Story = {
	args: {
		paperStyle: "receipt",
		tornTop: true,
		tornBottom: true,
		tearRoughness: 1.2,
	},
};

export const RippedBottomEdge: Story = {
	args: {
		paperStyle: "receipt",
		tornTop: false,
		tornBottom: true,
	},
};

export const YellowPagesStrip: Story = {
	args: {
		paperStyle: "yellowpages",
		tornTop: true,
		tornBottom: true,
		tearRoughness: 1.25,
		grainStrength: 0.14,
	},
};
