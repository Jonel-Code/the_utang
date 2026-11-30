import { createFileRoute } from "@tanstack/react-router";
import { PeerManagerProvider, PeersDirectoryScreen } from "#/components/peers";
import { PeersPageSkeleton } from "#/components/shared/RouteSkeletons";
import { listPeersFn } from "#/server/index.ts";

export const Route = createFileRoute("/app/peers")({
	staleTime: 0,
	loader: () => listPeersFn(),
	pendingComponent: PeersPageSkeleton,
	component: AppPeersPage,
});

function AppPeersPage() {
	const loaderData = Route.useLoaderData();

	return (
		<PeerManagerProvider loaderData={loaderData}>
			<PeersDirectoryScreen />
		</PeerManagerProvider>
	);
}
