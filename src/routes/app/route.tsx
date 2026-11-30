import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { redirectToSandboxInDemoBuild } from "#/lib/demoBuild.ts";
import { getCachedSession } from "#/lib/sessionCache.ts";
import { getSessionFn } from "#/server/index.ts";

export const Route = createFileRoute("/app")({
	beforeLoad: async ({ location }) => {
		redirectToSandboxInDemoBuild(
			location.pathname.startsWith("/app/peers") ? "/try/peers" : "/try",
		);
		const { user } = await getCachedSession(() => getSessionFn());
		if (!user) {
			throw redirect({
				to: "/login",
				search: {
					redirect: location.href,
				},
			});
		}
		return { authUser: user };
	},
	component: AppLayout,
});

function AppLayout() {
	return <Outlet />;
}
