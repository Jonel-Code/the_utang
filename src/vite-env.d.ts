/// <reference types="vite/client" />

interface ImportMetaEnv {
	/** "true" only in the frontend-only demo build (`pnpm build:demo`). */
	readonly VITE_DEMO_ONLY?: string;
}
