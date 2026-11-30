import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppRoutesProvider, TRY_MODE_APP_ROUTES } from "#/components/shared";
import { TryModeBanner } from "#/components/try/TryModeBanner";

export const Route = createFileRoute("/try")({
	ssr: false,
	component: TryModeLayout,
});

function TryModeLayout() {
	return (
		<AppRoutesProvider value={TRY_MODE_APP_ROUTES}>
			<TryModeBanner />
			<Outlet />
		</AppRoutesProvider>
	);
}
