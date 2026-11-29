export type ServiceErrorCode =
	| "VALIDATION"
	| "UNAUTHORIZED"
	| "NOT_FOUND"
	| "CONFLICT"
	| "FORBIDDEN"
	| "GONE";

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
			case "UNAUTHORIZED":
				return 401;
			case "FORBIDDEN":
				return 403;
			case "NOT_FOUND":
				return 404;
			case "CONFLICT":
				return 409;
			case "GONE":
				return 410;
		}
	}
}
