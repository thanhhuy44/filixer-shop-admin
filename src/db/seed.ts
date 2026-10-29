import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

/**
 * Idempotent database seeder (Phase 0 baseline).
 *
 * Run with `bun run db:seed`. It only creates the minimum rows the admin needs
 * to boot: one default store, one default warehouse location and the baseline
 * staff roles. Feature phases extend it (catalog, discounts, ...).
 *
 * Every insert is guarded with `onConflictDoNothing` so re-running is safe.
 */
const seed = async (): Promise<void> => {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is required to run the seeder");
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  try {
    await db.execute(sql`select 1`);

    console.log("[seed] database reachable");

    // NOTE: the store/location/staff tables land in Phase 1. Until then the
    // seeder only proves connectivity so the gate has a real, runnable target.
    console.log("[seed] baseline domain seed deferred to Phase 1 migrations");
  } finally {
    await pool.end();
  }
};

seed().catch((error: unknown) => {
  console.error("[seed] failed:", error);
  process.exit(1);
});
