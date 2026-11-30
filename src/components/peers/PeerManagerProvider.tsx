import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";
import {
	shallowEqual,
	useAppRoutes,
	useStoreSelector,
} from "#/components/shared";
import type { PeerOverviewData } from "#/server/services/peer.service";
import {
	defaultPeerManagerGateway,
	type PeerManagerGateway,
} from "./peerManager.gateway";
import {
	createPeerManagerStore,
	type PeerManagerState,
	type PeerManagerStore,
} from "./peerManager.store";

const PeerManagerContext = createContext<PeerManagerStore | null>(null);

export interface PeerManagerProviderProps {
	loaderData: PeerOverviewData;
	gateway?: PeerManagerGateway;
	onPeersChanged?: () => void | Promise<void>;
	children: ReactNode;
}

/**
 * Scoped Store Provider for `/app/peers` and `/app` peer widgets
 * (Context DI + `useSyncExternalStore`).
 */
export function PeerManagerProvider({
	loaderData,
	gateway = defaultPeerManagerGateway,
	onPeersChanged,
	children,
}: PeerManagerProviderProps) {
	const { inviteBasePath } = useAppRoutes();
	const [manager] = useState(() =>
		createPeerManagerStore({
			initialOverview: loaderData,
			gateway,
			inviteBasePath,
			onPeersChanged,
		}),
	);

	useEffect(() => {
		manager.setPeersChangedHandler(onPeersChanged);
	}, [manager, onPeersChanged]);

	useEffect(() => {
		manager.syncFromLoader(loaderData);
	}, [manager, loaderData]);

	useEffect(() => {
		return () => {
			manager.dispose();
		};
	}, [manager]);

	return (
		<PeerManagerContext.Provider value={manager}>
			{children}
		</PeerManagerContext.Provider>
	);
}

export function useOptionalPeerManager(): PeerManagerStore | null {
	return useContext(PeerManagerContext);
}

export function usePeerManager(): PeerManagerStore {
	const manager = useContext(PeerManagerContext);
	if (!manager) {
		throw new Error(
			"usePeerManager must be used inside a <PeerManagerProvider>.",
		);
	}
	return manager;
}

export function usePeerManagerSelector<TSlice>(
	selector: (state: PeerManagerState) => TSlice,
	isEqual: (a: TSlice, b: TSlice) => boolean = Object.is,
): TSlice {
	const manager = usePeerManager();
	return useStoreSelector(manager.store, selector, isEqual);
}

export function usePeerManagerShallow<TSlice>(
	selector: (state: PeerManagerState) => TSlice,
): TSlice {
	return usePeerManagerSelector(selector, shallowEqual);
}
