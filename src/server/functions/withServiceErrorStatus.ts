import { setResponseStatus } from "@tanstack/react-start/server";
import { ServiceError } from "../errors.ts";

export async function withServiceErrorStatus<T>(
	fn: () => Promise<T>,
): Promise<T> {
	try {
		return await fn();
	} catch (err) {
		if (err instanceof ServiceError) {
			setResponseStatus(err.status);
		}
		throw err;
	}
}
