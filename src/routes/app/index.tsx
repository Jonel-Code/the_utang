import {
	createFileRoute,
	useNavigate,
	useRouter,
	useRouterState,
} from "@tanstack/react-router";
import { useCallback } from "react";
import {
	AppDeskHeader,
	AppLedgerDesk,
	AppLedgerDialogs,
	AppStatusBar,
	LedgerScreenProvider,
} from "#/components/app";
import { LedgerPageSkeleton } from "#/components/app/RouteSkeletons";
import { clearCachedSession } from "#/lib/sessionCache.ts";
import { getLedgerOverviewFn, listPeersFn } from "#/server/index.ts";

export const Route = createFileRoute("/app/")({
	staleTime: 0,
	loader: async () => {
		const [ledger, peers] = await Promise.all([
			getLedgerOverviewFn(),
			listPeersFn(),
		]);
		return { ledger, peers };
	},
	pendingComponent: LedgerPageSkeleton,
	component: AppLedgerPage,
});

function AppLedgerPage() {
	const { ledger, peers } = Route.useLoaderData();
	const router = useRouter();
	const navigate = useNavigate();
	const isRouteLoading = useRouterState({ select: (s) => s.isLoading });

	const handleSignedOut = useCallback(() => {
		clearCachedSession();
		router.clearCache();
		void navigate({ to: "/login", replace: true });
	}, [navigate, router]);

	return (
		<LedgerScreenProvider
			loaderData={ledger}
			peerLoaderData={peers}
			isRouteLoading={isRouteLoading}
			onSignedOut={handleSignedOut}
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
