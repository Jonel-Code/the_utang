import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";
import {
	EMPTY_PEER_OVERVIEW,
	type PeerManagerGateway,
	PeerManagerProvider,
	usePeerManager,
} from "#/components/peers";
import {
	LedgerDeskProvider,
	shallowEqual,
	useStoreSelector,
} from "#/components/shared";
import type { LedgerOverviewData } from "#/server/services/ledger.service";
import type { PeerOverviewData } from "#/server/services/peer.service";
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
	peerLoaderData?: PeerOverviewData;
	isRouteLoading: boolean;
	onSignedOut: () => void;
	gateway?: LedgerScreenGateway;
	peerGateway?: PeerManagerGateway;
	children: ReactNode;
}

/**
 * Bridges ledger overview commits to `PeerManagerStore` so peer net balances
 * update whenever a slip is created, approved, or paid.
 *
 * Loop-prevention invariant:
 * - Peer mutations call `screen.refreshOverview()`, which commits with `{ notifyPeers: false }`.
 * - Ledger mutations commit with `{ notifyPeers: true }`, which calls `peerManager.refresh()`.
 * - `peerManager.refresh()` intentionally does NOT invoke `onPeersChanged`.
 */
function PeerOverviewSyncBridge() {
	const screen = useLedgerScreen();
	const peerManager = usePeerManager();

	useEffect(() => {
		screen.setOverviewCommittedHandler(async () => {
			await peerManager.refresh();
		});
		return () => {
			screen.setOverviewCommittedHandler(undefined);
		};
	}, [screen, peerManager]);

	return null;
}

/**
 * Scoped Store Provider (Context DI + `useSyncExternalStore` selector pattern).
 *
 * Injects ONE stable `LedgerScreenStore` instance + its `LedgerDeskController`
 * and `PeerManagerProvider` for the lifetime of the `/app/` screen:
 * - Context value never changes → zero cascading context re-renders
 * - Child sections subscribe only to their own slice via `useLedgerScreenSelector`
 * - Shared widgets inside automatically bind via `<LedgerDeskProvider>`
 */
export function LedgerScreenProvider({
	loaderData,
	peerLoaderData = EMPTY_PEER_OVERVIEW,
	isRouteLoading,
	onSignedOut,
	gateway = defaultLedgerScreenGateway,
	peerGateway,
	children,
}: LedgerScreenProviderProps) {
	const [screen] = useState(() =>
		createLedgerScreenStore({
			initialOverview: loaderData,
			isRouteLoading,
			gateway,
			onSignedOut,
		}),
	);

	// Keep sign-out callback up to date without recreating the store.
	useEffect(() => {
		screen.setSignedOutHandler(onSignedOut);
	}, [screen, onSignedOut]);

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
				<PeerManagerProvider
					loaderData={peerLoaderData}
					gateway={peerGateway}
					onPeersChanged={screen.refreshOverview}
				>
					<PeerOverviewSyncBridge />
					{children}
				</PeerManagerProvider>
			</LedgerDeskProvider>
		</LedgerScreenContext.Provider>
	);
}

/**
 * Access the stable `LedgerScreenStore` instance for calling commands
 * (`openNewEntry`, `toggleTheme`, `signOut`, etc.) without subscribing to state re-renders.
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
