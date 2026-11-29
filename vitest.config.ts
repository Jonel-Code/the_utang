import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(rootDir, "src");

export default defineConfig({
	resolve: {
		alias: [
			{ find: /^#\/(.*)$/, replacement: `${srcDir}/$1` },
			{ find: /^@\/(.*)$/, replacement: `${srcDir}/$1` },
		],
	},
	test: {
		coverage: {
			provider: "v8",
			reportsDirectory: ".temp/coverage",
			include: [
				"src/server/**/*.ts",
				"src/components/app/**/*.ts",
				"src/components/shared/controllers/**/*.ts",
				"src/orm/**/*.ts",
			],
			exclude: ["**/*.test.ts", "**/*.stories.tsx"],
		},
		projects: [
			{
				extends: true,
				test: {
					name: "unit",
					environment: "node",
					include: ["src/**/*.test.ts"],
					exclude: [
						"**/*.integration.test.ts",
						"node_modules/**",
						"tests/e2e/**",
					],
				},
			},
			{
				extends: true,
				test: {
					name: "integration",
					environment: "node",
					fileParallelism: false,
					testTimeout: 30_000,
					hookTimeout: 30_000,
					include: ["tests/integration/**/*.test.ts"],
				},
			},
		],
	},
});
