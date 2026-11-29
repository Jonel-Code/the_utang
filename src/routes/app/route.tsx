import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getSessionFn } from "#/server/index.ts";

export const Route = createFileRoute("/app")({
	beforeLoad: async ({ location }) => {
		const { user } = await getSessionFn();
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
