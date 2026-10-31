/**
 * Inventory overview domain model (Screen 11, TASK-4.2). Pure data + pure
 * helpers only, so the table and its tests never touch oRPC or the router.
 *
 * Why the threshold is repeated here instead of imported from
 * `@/orpc/schema/inventory`: that module imports `INVENTORY_REASONS` from
 * `@/db/schema.ts`, which imports `drizzle-orm`. A client component importing
 * it would drag the ORM toward the browser bundle, and the repo has a boundary
 * check that exists precisely to stop that. The server-side constant stays the
 * source of truth, and `__test__/model.test.ts` asserts the two are equal —
 * drift becomes a red test instead of a badge that disagrees with the filter.
 *
 * Phase 7 note: the server buckets `stockStatus` on `quantity`; once orders
 * exist, both the filter and this badge must move to `available` together.
 */

/** Must equal `LOW_STOCK_THRESHOLD` in `src/orpc/schema/inventory.ts`. */
export const LOW_STOCK_THRESHOLD = 5;

export type StockLevel = "in" | "low" | "out" | "negative";

/**
 * `available <= 0` is out, `0 < available <= threshold` is low, above that is
 * in. Negative availability is its own level: it means the data disagrees with
 * the ledger, and it must not look like a plain zero.
 */
export const stockLevelOf = (available: number): StockLevel => {
  if (available < 0) return "negative";
  if (available === 0) return "out";
  if (available <= LOW_STOCK_THRESHOLD) return "low";

  return "in";
};

/**
 * Badge classes per level, system tokens only (no raw palette — spec §4.11).
 * `in` is `null` because a normal row is plain text, not a badge.
 */
export const STOCK_LEVEL_TONE: Readonly<Record<StockLevel, string | null>> = {
  in: null,
  low: "border-warning/40 bg-warning-soft text-warning",
  out: "border-destructive/40 bg-destructive-soft text-destructive",
  negative: "bg-destructive text-destructive-foreground",
};

/**
 * Reasons a human may attach to a manual adjustment. `fulfillment` and
 * `transfer` are assigned by the order pipeline and the transfer modal; letting
 * someone file a manual adjustment under them would corrupt the only query that
 * answers "how much moved between these two warehouses". The full server enum is
 * `INVENTORY_REASONS` (6 values) — `__test__/model.test.ts` asserts this list is
 * the remainder of it, so a new enum value cannot be silently forgotten.
 */
export const MANUAL_ADJUSTMENT_REASONS = [
  "received",
  "inventory_count",
  "damaged",
  "correction",
] as const;

export type AdjustmentReason = (typeof MANUAL_ADJUSTMENT_REASONS)[number];

/**
 * Turns a failed inventory mutation into a message key.
 *
 * The procedures throw `ORPCError("BAD_REQUEST", { data: { code:
 * "INSUFFICIENT_STOCK" } })` (src/orpc/router/inventory.ts), so the code lives in
 * `data.code`, not in `error.message` — a raw Postgres message must never reach
 * the screen. Two people editing the same row is the everyday way to hit this,
 * and a Save button that appears to do nothing is the one outcome we cannot ship.
 */
export const inventoryErrorKey = (error: unknown): string => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = (error as { data?: { code?: unknown } }).data;

    if (data?.code === "INSUFFICIENT_STOCK") {
      return "inventory.error_insufficient";
    }
  }

  return "inventory.error_generic";
};
