import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { fn } from "storybook/test";
import { LedgerHistoryList } from "./LedgerHistoryList";
import type { LedgerHistoryEntry } from "./ledger.types";

const SAMPLE_ENTRIES: LedgerHistoryEntry[] = [
	{
		id: "hist-multipart",
		counterpartyName: "Maya Lin",
		type: "credit",
		amount: 100,
		note: "Weekend cabin split",
		occurredAt: "2026-11-24T11:20:00Z",
		status: "confirmed",
		payments: [
			{
				id: "pay-1",
				amount: 25,
				paidAt: "2026-11-26T15:00:00Z",
				note: "Coffee & pastries",
			},
			{
				id: "pay-2",
				amount: 50,
				paidAt: "2026-11-28T18:30:00Z",
				note: "Sent via transfer",
			},
		],
	},
	{
		id: "hist-1",
		counterpartyName: "Devon Brooks",
		type: "repayment",
		amount: 60,
		note: "Concert tickets",
		occurredAt: "2026-11-28T16:40:00Z",
		status: "settled",
	},
	{
		id: "hist-3",
		counterpartyName: "Samir Patel",
		type: "borrow",
		amount: 38.5,
		note: "Pizza & drinks",
		occurredAt: "2026-11-24T19:05:00Z",
		status: "confirmed",
	},
	{
		id: "hist-4",
		counterpartyName: "Elena Cruz",
		type: "credit",
		amount: 65,
		note: "Road trip gas & snacks",
		occurredAt: "2026-11-19T08:45:00Z",
		status: "confirmed",
	},
	{
		id: "hist-5",
		counterpartyName: "Noah Kim",
		type: "borrow",
		amount: 22,
		note: "Matcha & croissants",
		occurredAt: "2026-11-17T10:15:00Z",
		status: "confirmed",
	},
	{
		id: "hist-6",
		counterpartyName: "Chloe Park",
		type: "repayment",
		amount: 45,
		note: "Board game night snacks",
		occurredAt: "2026-11-15T21:00:00Z",
		status: "settled",
	},
	{
		id: "hist-7",
		counterpartyName: "Liam Ortiz",
		type: "credit",
		amount: 80,
		note: "Shared Airbnb groceries",
		occurredAt: "2026-11-12T14:30:00Z",
		status: "confirmed",
		payments: [
			{
				id: "pay-3",
				amount: 40,
				paidAt: "2026-11-14T12:00:00Z",
				note: "Halfway paid",
			},
		],
	},
	{
		id: "hist-8",
		counterpartyName: "Maya Lin",
		type: "borrow",
		amount: 18,
		note: "Late night tacos",
		occurredAt: "2026-11-10T23:10:00Z",
		status: "confirmed",
	},
	{
		id: "hist-9",
		counterpartyName: "Devon Brooks",
		type: "credit",
		amount: 34,
		note: "Movie tickets & popcorn",
		occurredAt: "2026-11-08T19:45:00Z",
		status: "confirmed",
	},
	{
		id: "hist-10",
		counterpartyName: "Elena Cruz",
		type: "repayment",
		amount: 50,
		note: "Kayak rental split",
		occurredAt: "2026-11-04T16:20:00Z",
		status: "settled",
	},
];

const meta = {
	title: "Shared/Ledger/LedgerHistoryList",
	component: LedgerHistoryList,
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
		currency: {
			control: "select",
			options: ["USD", "EUR", "GBP", "PHP"],
		},
		locale: {
			control: "select",
			options: ["en-US", "de-DE", "en-GB", "en-PH"],
		},
		defaultFilter: {
			control: "inline-radio",
			options: ["all", "credit", "borrow", "repayment"],
		},
		showFilterTabs: { control: "boolean" },
		pageSize: { control: { type: "number", min: 1, max: 10, step: 1 } },
		isLoading: { control: "boolean" },
	},
	args: {
		entries: SAMPLE_ENTRIES,
		currency: "USD",
		locale: "en-US",
		title: "Notebook",
		defaultFilter: "all",
		showFilterTabs: true,
		pageSize: 4,
		isLoading: false,
		onSelectEntry: fn(),
	},
} satisfies Meta<typeof LedgerHistoryList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MultiPageStack: Story = {};

export const MultiPartPaymentExpanded: Story = {
	args: {
		defaultExpandedId: "hist-multipart",
	},
};

export const SinglePage: Story = {
	args: {
		entries: SAMPLE_ENTRIES.slice(0, 3),
	},
};

export const Empty: Story = {
	args: {
		entries: [],
	},
};

export const Loading: Story = {
	args: {
		isLoading: true,
	},
};
