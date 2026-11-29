export type ServiceErrorCode =
	| "VALIDATION"
	| "NOT_FOUND"
	| "CONFLICT"
	| "FORBIDDEN";

export class ServiceError extends Error {
	readonly code: ServiceErrorCode;
	readonly status: number;

	constructor(code: ServiceErrorCode, message: string, status?: number) {
		super(message);
		this.name = "ServiceError";
		this.code = code;
		this.status = status ?? ServiceError.defaultStatus(code);
	}

	private static defaultStatus(code: ServiceErrorCode): number {
		switch (code) {
			case "VALIDATION":
				return 400;
			case "FORBIDDEN":
				return 403;
			case "NOT_FOUND":
				return 404;
			case "CONFLICT":
				return 409;
		}
	}
}
