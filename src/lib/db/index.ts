import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { logger } from "@/lib/obs/logger";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  logger.warn(
    "DATABASE_URL not set — knowledge base features will be unavailable",
  );
}

const client = connectionString
  ? postgres(connectionString, { max: 10 })
  : null;

export const db = client ? drizzle(client, { schema }) : null;

/**
 * Get the database instance, throwing if not available.
 */
export function getDb() {
  if (!db) {
    throw new Error("Database not configured. Set DATABASE_URL in .env.local");
  }
  return db;
}
