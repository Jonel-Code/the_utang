import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { fn } from "storybook/test";
import {
	LedgerUpdateRequestCard,
	type LedgerUpdateRequestCardProps,
} from "./LedgerUpdateRequestCard";
import type {
	LedgerEntryType,
	LedgerRequestDirection,
	LedgerRequestStatus,
	LedgerUpdateRequest,
} from "./ledger.types";

interface RequestPlaygroundArgs
	extends Omit<LedgerUpdateRequestCardProps, "request"> {
	hasRequest: boolean;
	counterpartyName: string;
	direction: LedgerRequestDirection;
	type: LedgerEntryType;
	amount: number;
	note: string;
	status: LedgerRequestStatus;
}

function RequestPlayground({
	hasRequest,
	counterpartyName,
	direction,
	type,
	amount,
	note,
	status,
	...cardProps
}: RequestPlaygroundArgs) {
	return (
		<LedgerUpdateRequestCard
			{...cardProps}
			request={
				hasRequest
					? {
							id: "req-demo-1",
							counterpartyName,
							direction,
							type,
							amount,
							note,
							createdAt: "2026-11-29T10:15:00Z",
							status,
						}
					: null
			}
		/>
	);
}

const meta = {
	title: "Shared/Ledger/LedgerUpdateRequestCard",
	component: RequestPlayground,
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
		hasRequest: { control: "boolean" },
		direction: {
			control: "inline-radio",
			options: ["incoming", "outgoing"],
		},
		type: {
			control: "select",
			options: ["credit", "borrow", "repayment"],
		},
		status: {
			control: "select",
			options: ["pending", "approved", "declined", "cancelled"],
		},
		amount: {
			control: { type: "number", min: 0, step: 5 },
		},
		currency: {
			control: "select",
			options: ["USD", "EUR", "GBP", "PHP"],
		},
		locale: {
			control: "select",
			options: ["en-US", "de-DE", "en-GB", "en-PH"],
		},
		isSubmitting: { control: "boolean" },
	},
	args: {
		hasRequest: true,
		counterpartyName: "Maya Lin",
		direction: "incoming",
		type: "borrow",
		amount: 45,
		note: "Ramen & boba night",
		status: "pending",
		currency: "USD",
		locale: "en-US",
		isSubmitting: false,
		onApprove: fn(),
		onDecline: fn(),
		onCancel: fn(),
	},
} satisfies Meta<typeof RequestPlayground>;

export default meta;
type Story = StoryObj<typeof meta>;

export const IncomingSplit: Story = {};

export const FriendPaidYouBack: Story = {
	args: {
		counterpartyName: "Devon Brooks",
		direction: "incoming",
		type: "repayment",
		amount: 60,
		note: "Concert tickets",
	},
};

export const WaitingOnFriend: Story = {
	args: {
		counterpartyName: "Elena Cruz",
		direction: "outgoing",
		type: "credit",
		amount: 32.5,
		note: "Road trip gas split",
	},
};

export const Accepted: Story = {
	args: {
		status: "approved",
	},
};

export const HiddenWhenEmpty: Story = {
	args: {
		hasRequest: false,
	},
};

const STACK_SAMPLE_REQUESTS: LedgerUpdateRequest[] = [
	{
		id: "req-stack-1",
		counterpartyName: "Maya Lin",
		direction: "incoming",
		type: "borrow",
		amount: 45,
		note: "Ramen & boba night",
		createdAt: "2026-11-29T10:15:00Z",
		status: "pending",
	},
	{
		id: "req-stack-2",
		counterpartyName: "Devon Brooks",
		direction: "incoming",
		type: "repayment",
		amount: 60,
		note: "Concert tickets",
		createdAt: "2026-11-29T09:10:00Z",
		status: "pending",
	},
	{
		id: "req-stack-3",
		counterpartyName: "Elena Cruz",
		direction: "outgoing",
		type: "credit",
		amount: 32.5,
		note: "Road trip gas split",
		createdAt: "2026-11-28T20:40:00Z",
		status: "pending",
	},
];

function InteractiveStackDemo() {
	const [items, setItems] = useState<LedgerUpdateRequest[]>(
		STACK_SAMPLE_REQUESTS,
	);

	const removeItem = (id: string) => {
		setItems((prev) => prev.filter((item) => item.id !== id));
	};

	return (
		<div className="space-y-3">
			<LedgerUpdateRequestCard
				requests={items}
				onApprove={removeItem}
				onDecline={removeItem}
				onCancel={removeItem}
			/>
			{items.length === 0 ? (
				<button
					type="button"
					onClick={() => setItems(STACK_SAMPLE_REQUESTS)}
					className="receipt-btn cursor-pointer bg-[var(--paper)] px-3 py-1.5 text-xs font-bold text-[var(--paper-ink)]"
				>
					Reset stack
				</button>
			) : null}
		</div>
	);
}

export const SwipeableReceiptStack: Story = {
	render: () => <InteractiveStackDemo />,
};
