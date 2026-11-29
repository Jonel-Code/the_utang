import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";
import {
	LedgerDeskProvider,
	shallowEqual,
	useStoreSelector,
} from "#/components/shared";
import type { LedgerOverviewData } from "#/server/services/ledger.service";
import {
	defaultLedgerScreenGateway,
	type LedgerScreenGateway,
} from "./ledgerScreen.gateway";
import {
	createLedgerScreenStore,
	type LedgerScreenState,
	type LedgerScreenStore,
} from "./ledgerScreen.store";

const LedgerScreenContext = createContext<LedgerScreenStore | null>(null);

export interface LedgerScreenProviderProps {
	loaderData: LedgerOverviewData;
	isRouteLoading: boolean;
	onNavigateUser: (userId: string) => void;
	gateway?: LedgerScreenGateway;
	children: ReactNode;
}

/**
 * Scoped Store Provider (Context DI + `useSyncExternalStore` selector pattern).
 *
 * Injects ONE stable `LedgerScreenStore` instance + its `LedgerDeskController`
 * for the lifetime of the `/app/` screen:
 * - Context value never changes → zero cascading context re-renders
 * - Child sections subscribe only to their own slice via `useLedgerScreenSelector`
 * - Shared widgets inside automatically bind via `<LedgerDeskProvider>`
 */
export function LedgerScreenProvider({
	loaderData,
	isRouteLoading,
	onNavigateUser,
	gateway = defaultLedgerScreenGateway,
	children,
}: LedgerScreenProviderProps) {
	const [screen] = useState(() =>
		createLedgerScreenStore({
			initialOverview: loaderData,
			isRouteLoading,
			gateway,
			onNavigateUser,
		}),
	);

	// Keep navigation callback up to date without recreating the store
	screen.setNavigateHandler(onNavigateUser);

	useEffect(() => {
		screen.syncFromLoader(loaderData);
	}, [screen, loaderData]);

	useEffect(() => {
		screen.setRouteLoading(isRouteLoading);
	}, [screen, isRouteLoading]);

	useEffect(() => {
		screen.initTheme();
		return () => {
			screen.dispose();
		};
	}, [screen]);

	return (
		<LedgerScreenContext.Provider value={screen}>
			<LedgerDeskProvider controller={screen.desk}>
				{children}
			</LedgerDeskProvider>
		</LedgerScreenContext.Provider>
	);
}

/**
 * Access the stable `LedgerScreenStore` instance for calling commands
 * (`openNewEntry`, `toggleTheme`, `switchUser`, etc.) without subscribing to state re-renders.
 */
export function useLedgerScreen(): LedgerScreenStore {
	const screen = useContext(LedgerScreenContext);
	if (!screen) {
		throw new Error(
			"useLedgerScreen must be used inside a <LedgerScreenProvider>.",
		);
	}
	return screen;
}

/**
 * Subscribe to a fine-grained slice of `LedgerScreenState`.
 * Re-renders ONLY when the selected slice changes according to `isEqual`.
 */
export function useLedgerScreenSelector<TSlice>(
	selector: (state: LedgerScreenState) => TSlice,
	isEqual: (a: TSlice, b: TSlice) => boolean = Object.is,
): TSlice {
	const screen = useLedgerScreen();
	return useStoreSelector(screen.store, selector, isEqual);
}

/**
 * Convenience selector using shallow equality for derived object/array slices.
 */
export function useLedgerScreenShallow<TSlice>(
	selector: (state: LedgerScreenState) => TSlice,
): TSlice {
	return useLedgerScreenSelector(selector, shallowEqual);
}
