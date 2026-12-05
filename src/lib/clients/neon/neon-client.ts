import "server-only";

import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";

import { env } from "@/lib/config/env";
import { logger } from "@/lib/observability";

import * as schema from "./schema";

export type Database = NeonDatabase<typeof schema>;

let pool: Pool | undefined;
let database: Database | undefined;

function databaseUrl(): string {
  const url = env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Connect Neon on Vercel and run vercel env pull.",
    );
  }
  return url;
}

function getNeonPool(): Pool {
  if (!pool) {
    if (typeof WebSocket !== "undefined") {
      neonConfig.webSocketConstructor = WebSocket;
    }
    const created = new Pool({
      connectionString: databaseUrl(),
      max: 1,
      idleTimeoutMillis: 10_000,
    });
    created.on("error", (error: Error) => {
      logger.error("neon.pool.error", {
        error: { name: error.name, message: error.message },
      });
    });
    pool = created;
  }
  return pool;
}

/** Shared Drizzle client. One pool per server instance. */
export function getDb(): Database {
  database ??= drizzle(getNeonPool(), { schema });
  return database;
}
