import type { Preview } from "@storybook/tanstack-react";
import "../src/styles.css";

const preview: Preview = {
	globalTypes: {
		theme: {
			description: "Color theme for components",
			toolbar: {
				title: "Theme",
				icon: "mirror",
				items: [
					{ value: "light", title: "Light", icon: "sun" },
					{ value: "dark", title: "Dark", icon: "moon" },
				],
				dynamicTitle: true,
			},
		},
	},
	initialGlobals: {
		theme: "light",
	},
	decorators: [
		(Story, context) => {
			const theme = context.globals.theme ?? "light";
			const isDark = theme === "dark";

			if (typeof document !== "undefined") {
				document.documentElement.classList.toggle("dark", isDark);
			}

			return (
				<div
					className={isDark ? "dark" : ""}
					style={{
						minHeight: "100vh",
						backgroundColor: "var(--desk-bg)",
						color: "var(--paper-ink)",
					}}
				>
					<Story />
				</div>
			);
		},
	],
	parameters: {
		controls: {
			expanded: true,
			matchers: {
				color: /(background|color)$/i,
				date: /Date$/i,
			},
		},
		backgrounds: {
			disable: true,
		},
		a11y: {
			// 'todo' - show a11y violations in the test UI only
			// 'error' - fail CI on a11y violations
			// 'off' - skip a11y checks entirely
			test: "todo",
		},
	},
};

export default preview;
