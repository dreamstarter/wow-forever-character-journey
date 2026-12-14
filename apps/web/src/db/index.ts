import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

let cachedDb: PostgresJsDatabase<typeof schema> | null = null;

/**
 * Returns a singleton Drizzle database client configured for Supabase Transaction Pooler
 * (`prepare: false`). Throws cleanly only when database access is invoked without DATABASE_URL.
 */
export function getDb(): PostgresJsDatabase<typeof schema> {
  if (cachedDb) {
    return cachedDb;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured. Copy .env.example to .env.local.");
  }

  const client = postgres(connectionString, { prepare: false });
  cachedDb = drizzle(client, { schema });
  return cachedDb;
}

export { schema };
