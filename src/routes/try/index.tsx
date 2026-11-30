import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useSyncExternalStore } from "react";
import {
	AppDeskHeader,
	AppLedgerDesk,
	AppLedgerDialogs,
	AppStatusBar,
	LedgerScreenProvider,
} from "#/components/app";
import { LedgerPageSkeleton } from "#/components/app/RouteSkeletons";
import { getTryModeBackend } from "#/lib/tryMode";

export const Route = createFileRoute("/try/")({
	ssr: false,
	pendingComponent: LedgerPageSkeleton,
	component: TryLedgerPage,
});

function TryLedgerPage() {
	const navigate = useNavigate();
	const backend = getTryModeBackend();
	const version = useSyncExternalStore(
		backend.subscribe,
		backend.getVersion,
		() => 0,
	);

	const ledger = backend.getLedgerOverviewSync();
	const peers = backend.getPeerOverviewSync();

	const handleExitDemo = useCallback(() => {
		void navigate({ to: "/", replace: true });
	}, [navigate]);

	return (
		<LedgerScreenProvider
			key={`${ledger.activeUser.id}-${version}`}
			loaderData={ledger}
			peerLoaderData={peers}
			isRouteLoading={false}
			gateway={backend.ledgerGateway}
			peerGateway={backend.peerGateway}
			onSignedOut={handleExitDemo}
		>
			<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
				<AppStatusBar />

				<main className="page-stage mx-auto max-w-xl space-y-5 px-4 py-7 sm:py-10">
					<AppDeskHeader />
					<AppLedgerDesk />
				</main>

				<AppLedgerDialogs />
			</div>
		</LedgerScreenProvider>
	);
}
