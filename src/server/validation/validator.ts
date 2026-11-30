import type { z } from "zod";
import { ServiceError } from "../errors.ts";

/**
 * Extracts a concise, user-facing validation message from a `ZodError`.
 */
export function formatValidationError(error: z.ZodError): string {
	const firstIssue = error.issues[0];
	if (!firstIssue || !firstIssue.message) {
		return "Invalid input.";
	}
	return firstIssue.message;
}

/**
 * Validates and normalizes `input` against `schema`, throwing a typed
 * `ServiceError("VALIDATION", ...)` (HTTP 400) on failure.
 */
export function parseInput<TSchema extends z.ZodType>(
	schema: TSchema,
	input: unknown,
): z.output<TSchema> {
	const result = schema.safeParse(input);
	if (!result.success) {
		throw new ServiceError("VALIDATION", formatValidationError(result.error));
	}
	return result.data;
}

/**
 * Adapts a Zod schema for TanStack Start `.validator(...)` handlers so HTTP
 * request validation uses the exact same schemas and `ServiceError` formatting
 * as the service validation layer.
 */
export function createRequestValidator<TSchema extends z.ZodType>(
	schema: TSchema,
): (data: unknown) => z.output<TSchema> {
	return (data: unknown) => parseInput(schema, data);
}

type ValidatedSingleArgFn<TSchema extends z.ZodType, TResult> =
	undefined extends z.input<TSchema>
		? (input?: z.input<TSchema>) => TResult
		: (input: z.input<TSchema>) => TResult;

/**
 * Wraps a single-argument service method with schema validation & normalization
 * at the service boundary so the service implementation receives guaranteed
 * valid, normalized data without performing any input validation itself.
 */
export function withValidation<TSchema extends z.ZodType, TResult>(
	schema: TSchema,
	handler: (input: z.output<TSchema>) => TResult,
): ValidatedSingleArgFn<TSchema, TResult> {
	return ((input?: unknown) =>
		handler(parseInput(schema, input))) as ValidatedSingleArgFn<
		TSchema,
		TResult
	>;
}

/**
 * Wraps a multi-argument service method with tuple schema validation &
 * normalization (including cross-argument refinements) at the service boundary.
 */
export function withArgsValidation<
	TSchema extends z.ZodType<readonly unknown[], readonly unknown[]>,
	TResult,
>(
	schema: TSchema,
	handler: (...args: z.output<TSchema>) => TResult,
): (...args: z.input<TSchema>) => TResult {
	return (...args: z.input<TSchema>) => {
		const parsed = parseInput(schema, args);
		return handler(...parsed);
	};
}
