/**
 * Shared text-search expressions (TASK-15.1).
 *
 * Vietnamese data is typed with diacritics (`Áo Dài`) while operators often
 * search without them (`ao`), so plain `ILIKE` misses. `unaccent()` normalises
 * both sides; `ILIKE` still makes it case-insensitive.
 *
 * The `unaccent` extension is installed by migration `0018_enable-unaccent`.
 * It is a STABLE function, so it cannot back a plain expression index — search
 * is a sequential scan by design at the current catalog size. If these tables
 * grow, add an IMMUTABLE wrapper function plus an expression/trigram index.
 */
import { sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

export const unaccentIlike = (expression: SQLWrapper, pattern: string): SQL =>
  sql`unaccent(${expression}) ILIKE unaccent(${pattern})`;
