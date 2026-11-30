import { setResponseStatus } from "@tanstack/react-start/server";
import { ModelNotFoundError } from "#/orm/model.ts";
import { ServiceError } from "../errors.ts";

/**
 * Maps domain errors thrown by services to their HTTP status codes before rethrowing.
 * Every server function handler should wrap its service call with this helper so
 * `ServiceError` (400/401/403/404/409/410) and `ModelNotFoundError` (404) do not
 * leak as HTTP 500s.
 */
export async function withServiceErrorStatus<T>(
	fn: () => Promise<T>,
): Promise<T> {
	try {
		return await fn();
	} catch (err) {
		if (err instanceof ServiceError) {
			setResponseStatus(err.status);
		} else if (err instanceof ModelNotFoundError) {
			setResponseStatus(404);
		}
		throw err;
	}
}
