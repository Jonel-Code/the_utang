import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./orm/schema.ts";

export type Database = NeonHttpDatabase<typeof schema>;

let sqlClient: ReturnType<typeof neon> | undefined;
let dbInstance: Database | undefined;

export function getClient() {
	if (!process.env.DATABASE_URL) {
		return undefined;
	}
	if (!sqlClient) {
		// Tests and CI run plain Postgres behind a local Neon HTTP proxy
		// (docker-compose.test.yml); unset everywhere else.
		const fetchEndpoint = process.env.NEON_FETCH_ENDPOINT?.trim();
		if (fetchEndpoint) {
			neonConfig.fetchEndpoint = fetchEndpoint;
		}
		sqlClient = neon(process.env.DATABASE_URL);
	}
	return sqlClient;
}

export function getDb(): Database {
	if (!dbInstance) {
		const client = getClient();
		if (!client) {
			throw new Error(
				"DATABASE_URL is not set. Add it to your .env file before querying the database.",
			);
		}
		dbInstance = drizzle({ client, schema });
	}
	return dbInstance;
}

/**
 * Override the active Drizzle database instance (useful for testing or custom clients).
 */
export function setDb(instance: Database | undefined) {
	dbInstance = instance;
	if (instance === undefined) {
		sqlClient = undefined;
	}
}

export * from "./orm/schema.ts";
