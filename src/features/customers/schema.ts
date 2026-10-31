import { z } from "zod";

/**
 * URL contract for `/admin/customers` — Screen 13 in
 * `.claude/specs/shop-admin-design.md` §4.13, on the table standard from §5.1:
 * `?q=&tag=&page=&pageSize=`.
 *
 * Same conventions as the inventory contract: zod (the standard §5.1 fixes for
 * tables), `.catch` on every field so a hand-crafted URL degrades to the
 * unfiltered view instead of breaking navigation, and `z.coerce` because router
 * search params arrive as strings — `z.number()` would reject `"2"` and every
 * numeric param would silently fall back to its default.
 */

export const CUSTOMER_PAGE_SIZES = [20, 50, 100] as const;

export const customerSearchSchema = z.object({
  q: z.string().catch(""),
  // A single tag is enough for the directory filter; multi-select would push
  // array parsing into a screen that has no design for it yet.
  tag: z.string().catch(""),
  page: z.coerce.number().int().positive().catch(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((value) => CUSTOMER_PAGE_SIZES.includes(value as 20 | 50 | 100), {
      message: "pageSize must be 20, 50 or 100",
    })
    .catch(50),
});

export type CustomerSearch = z.infer<typeof customerSearchSchema>;

/**
 * The defaults `customerSearchSchema` resolves an empty URL to, in the shape
 * `stripSearchParams` needs. Exported once and asserted against the schema by a
 * test, so the two cannot drift and leave `?page=1` in every shared link.
 */
export const CUSTOMER_SEARCH_DEFAULTS = {
  q: "",
  tag: "",
  page: 1,
  // Screen 13 §4.13: "20/50/100 bản ghi mỗi trang, mặc định 50" — which also
  // matches the contract's own default limit.
  pageSize: 50,
} as const satisfies CustomerSearch;

export const customerSearchFrom = (
  search: Record<string, unknown>,
): CustomerSearch => customerSearchSchema.parse(search);
