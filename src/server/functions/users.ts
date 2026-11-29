import { createServerFn } from "@tanstack/react-start";
import { requireAuthMiddleware } from "../middleware/auth.ts";
import type { AuthUser } from "../services/auth.service.ts";

/**
 * Returns the authenticated caller's own profile.
 * Public user enumeration and unauthenticated CRUD have been removed.
 */
export const getMeFn = createServerFn({ method: "GET" })
	.middleware([requireAuthMiddleware])
	.handler(({ context }): AuthUser => context.user);
