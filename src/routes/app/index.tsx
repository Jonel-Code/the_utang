import {
	createFileRoute,
	useNavigate,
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
import { getLedgerOverviewFn } from "#/server/index.ts";

export const Route = createFileRoute("/app/")({
	validateSearch: (search: Record<string, unknown>): { as?: string } => ({
		as:
			typeof search.as === "string" && search.as.trim() ? search.as : undefined,
	}),
	loaderDeps: ({ search }) => ({ as: search.as }),
	staleTime: 0,
	gcTime: 0,
	loader: ({ deps }) => getLedgerOverviewFn({ data: { userId: deps.as } }),
	component: AppLedgerPage,
});

function AppLedgerPage() {
	const loaderData = Route.useLoaderData();
	const navigate = useNavigate({ from: "/app/" });
	const isRouteLoading = useRouterState({ select: (s) => s.isLoading });

	const handleNavigateUser = useCallback(
		(nextUserId: string) => {
			void navigate({
				search: { as: nextUserId },
				replace: true,
			});
		},
		[navigate],
	);

	return (
		<LedgerScreenProvider
			loaderData={loaderData}
			isRouteLoading={isRouteLoading}
			onNavigateUser={handleNavigateUser}
		>
			<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
				<AppStatusBar />

				<main className="mx-auto max-w-xl space-y-5 px-4 py-7 sm:py-10">
					<AppDeskHeader />
					<AppLedgerDesk />
				</main>

				<AppLedgerDialogs />
			</div>
		</LedgerScreenProvider>
	);
}
