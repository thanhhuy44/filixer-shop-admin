import { drizzle } from "drizzle-orm/node-postgres";

import { serverEnv } from "@/env/server.ts";

import * as schema from "./schema.ts";

/**
 * Drizzle client.
 *
 * The connection string comes from the validated server env contract, so a
 * missing or malformed DATABASE_URL fails here with a Zod error at boot
 * instead of surfacing later as an undefined driver connection.
 */
export const db = drizzle(serverEnv.DATABASE_URL, { schema });
