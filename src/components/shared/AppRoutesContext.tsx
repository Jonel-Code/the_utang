import { createContext, type ReactNode, useContext } from "react";

export interface AppRoutesConfig {
	homeTo: "/" | "/try";
	ledgerTo: "/app" | "/try";
	peersTo: "/app/peers" | "/try/peers";
	inviteBasePath: "/invite" | "/try/invite";
	isTryMode: boolean;
}

export const DEFAULT_APP_ROUTES: AppRoutesConfig = {
	homeTo: "/",
	ledgerTo: "/app",
	peersTo: "/app/peers",
	inviteBasePath: "/invite",
	isTryMode: false,
};

export const TRY_MODE_APP_ROUTES: AppRoutesConfig = {
	homeTo: "/",
	ledgerTo: "/try",
	peersTo: "/try/peers",
	inviteBasePath: "/try/invite",
	isTryMode: true,
};

const AppRoutesContext = createContext<AppRoutesConfig>(DEFAULT_APP_ROUTES);

export interface AppRoutesProviderProps {
	value: AppRoutesConfig;
	children: ReactNode;
}

export function AppRoutesProvider({ value, children }: AppRoutesProviderProps) {
	return (
		<AppRoutesContext.Provider value={value}>
			{children}
		</AppRoutesContext.Provider>
	);
}

export function useAppRoutes(): AppRoutesConfig {
	return useContext(AppRoutesContext);
}
