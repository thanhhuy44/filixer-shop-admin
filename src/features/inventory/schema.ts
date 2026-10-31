import { z } from "zod";

/**
 * URL contract for `/admin/inventory` — Screen 11 in
 * `.claude/specs/shop-admin-design.md` §4.11: `?locationId=&q=&stockStatus=&page=&pageSize=`.
 *
 * Written with zod, unlike the older list features: design spec §5.1 fixes the
 * table standard as zod-validated search params, and this feature is new code,
 * so it starts on the pattern the rest of the app is migrating to.
 *
 * Every field **defaults** instead of throwing (`.catch`), so a hand-crafted
 * URL degrades to the unfiltered view rather than breaking navigation.
 * `z.coerce` is required, not cosmetic: router search params arrive as strings
 * and `z.number()` rejects `"2"` — verified against the installed zod 4.3.6.
 */

/** Tabs of the stock-status filter. `all` is the default; the rest are derived server-side. */
export const INVENTORY_STOCK_STATUSES = ["all", "low", "out", "in"] as const;

export type InventoryStockStatus = (typeof INVENTORY_STOCK_STATUSES)[number];

/** Page sizes the spec allows; anything else falls back to 20. */
export const INVENTORY_PAGE_SIZES = [20, 50, 100] as const;

export const inventorySearchSchema = z.object({
  q: z.string().catch(""),
  // Absent means "All locations" on purpose: the spec has no `all` sentinel for
  // a UUID field, and an optional param keeps the URL clean.
  locationId: z.uuid().optional().catch(undefined),
  stockStatus: z.enum(INVENTORY_STOCK_STATUSES).catch("all"),
  page: z.coerce.number().int().positive().catch(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((value) => INVENTORY_PAGE_SIZES.includes(value as 20 | 50 | 100), {
      message: "pageSize must be 20, 50 or 100",
    })
    .catch(20),
});

export type InventorySearch = z.infer<typeof inventorySearchSchema>;

/**
 * The defaults `inventorySearchSchema` resolves an empty URL to, in the shape
 * `stripSearchParams` needs. Exported so the route can strip them and so a test
 * can fail if the two ever drift — a stale default here would leave
 * `?page=1` (or worse, a filter) permanently in every shared link.
 */
export const INVENTORY_SEARCH_DEFAULTS = {
  q: "",
  stockStatus: "all",
  page: 1,
  pageSize: 20,
} as const satisfies Omit<InventorySearch, "locationId">;

export const inventorySearchFrom = (
  search: Record<string, unknown>,
): InventorySearch => inventorySearchSchema.parse(search);
