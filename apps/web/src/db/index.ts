import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getDatabaseUrl } from "@/lib/env";
import * as schema from "./schema";

let cachedDb: PostgresJsDatabase<typeof schema> | null = null;

/**
 * Returns a singleton Drizzle database client configured for Supabase Transaction Pooler
 * (`prepare: false`). Throws cleanly if DATABASE_URL is missing or still a placeholder.
 */
export function getDb(): PostgresJsDatabase<typeof schema> {
  if (cachedDb) {
    return cachedDb;
  }

  const connectionString = getDatabaseUrl();
  const client = postgres(connectionString, { prepare: false });
  cachedDb = drizzle(client, { schema });
  return cachedDb;
}

export { schema };
