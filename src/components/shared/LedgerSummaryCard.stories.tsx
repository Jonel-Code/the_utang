import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { fn } from "storybook/test";
import { LedgerSummaryCard } from "./LedgerSummaryCard";

const meta = {
	title: "Shared/Ledger/LedgerSummaryCard",
	component: LedgerSummaryCard,
	tags: ["autodocs"],
	parameters: {
		layout: "padded",
	},
	decorators: [
		(Story) => (
			<div className="mx-auto max-w-xl py-4">
				<Story />
			</div>
		),
	],
	argTypes: {
		totalCredits: {
			control: { type: "number", min: 0, step: 10 },
		},
		totalBorrowed: {
			control: { type: "number", min: 0, step: 10 },
		},
		currency: {
			control: "select",
			options: ["USD", "EUR", "GBP", "PHP", "JPY"],
		},
		locale: {
			control: "select",
			options: ["en-US", "de-DE", "en-GB", "en-PH"],
		},
		isLoading: {
			control: "boolean",
		},
	},
	args: {
		totalCredits: 245,
		totalBorrowed: 90,
		currency: "USD",
		locale: "en-US",
		isLoading: false,
		onSelectBucket: fn(),
		onQuickAdd: fn(),
	},
} satisfies Meta<typeof LedgerSummaryCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FriendsOweYou: Story = {};

export const YouOweFriends: Story = {
	args: {
		totalCredits: 40,
		totalBorrowed: 165.5,
	},
};

export const AllSquare: Story = {
	args: {
		totalCredits: 120,
		totalBorrowed: 120,
	},
};

export const EmptyTab: Story = {
	args: {
		totalCredits: 0,
		totalBorrowed: 0,
	},
};

export const Loading: Story = {
	args: {
		isLoading: true,
	},
};
