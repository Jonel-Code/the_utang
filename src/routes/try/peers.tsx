import { createFileRoute } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";
import { PeerManagerProvider, PeersDirectoryScreen } from "#/components/peers";
import { PeersPageSkeleton } from "#/components/shared/RouteSkeletons";
import { getTryModeBackend } from "#/lib/tryMode";

export const Route = createFileRoute("/try/peers")({
	ssr: false,
	pendingComponent: PeersPageSkeleton,
	component: TryPeersPage,
});

function TryPeersPage() {
	const backend = getTryModeBackend();
	const version = useSyncExternalStore(
		backend.subscribe,
		backend.getVersion,
		() => 0,
	);

	const activeUser = backend.getActiveUser();
	const loaderData = backend.getPeerOverviewSync();

	return (
		<PeerManagerProvider
			key={`${activeUser.id}-${version}`}
			loaderData={loaderData}
			gateway={backend.peerGateway}
		>
			<PeersDirectoryScreen />
		</PeerManagerProvider>
	);
}
