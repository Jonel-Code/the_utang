import { createContext, type ReactNode, useContext } from "react";
import type { LedgerDeskController } from "./ledgerDesk.controller.ts";

const LedgerDeskContext = createContext<LedgerDeskController | null>(null);

export interface LedgerDeskProviderProps {
	controller: LedgerDeskController;
	children: ReactNode;
}

/**
 * Scoped Dependency Injection provider for a `LedgerDeskController`.
 * Any `LedgerSummaryCard`, `LedgerUpdateRequestCard`, or `LedgerHistoryList`
 * mounted inside automatically binds to its matching sub-controller with zero props.
 */
export function LedgerDeskProvider({
	controller,
	children,
}: LedgerDeskProviderProps) {
	return (
		<LedgerDeskContext.Provider value={controller}>
			{children}
		</LedgerDeskContext.Provider>
	);
}

export function useOptionalLedgerDeskController(): LedgerDeskController | null {
	return useContext(LedgerDeskContext);
}

export function useLedgerDeskContext(): LedgerDeskController {
	const controller = useContext(LedgerDeskContext);
	if (!controller) {
		throw new Error(
			"useLedgerDeskContext must be used inside a <LedgerDeskProvider>.",
		);
	}
	return controller;
}
