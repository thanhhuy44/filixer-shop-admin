import { z } from "zod";

import {
  DiscountStatusSchema,
  DiscountTypeSchema,
} from "@/orpc/schema/discount";

/**
 * URL contract for `/admin/discounts` — Screen 15 in
 * `.claude/specs/shop-admin-design.md` §4.15, on the table standard from §5.1:
 * `?q=&type=&status=&page=&pageSize=`.
 *
 * Same conventions as the inventory and customer contracts: zod with `.catch`
 * on every field so a hand-crafted URL degrades to the unfiltered view, and
 * `z.coerce` because router search params arrive as strings. An empty string
 * means "no filter" — it is what the select controls write when "All" is
 * chosen, and `query.ts` drops it before it reaches the procedure.
 */

export const DISCOUNT_PAGE_SIZES = [20, 50, 100] as const;

export const DISCOUNT_TYPES = DiscountTypeSchema.options;
export const DISCOUNT_STATUSES = DiscountStatusSchema.options;

export const discountSearchSchema = z.object({
  q: z.string().catch(""),
  type: z.union([DiscountTypeSchema, z.literal("")]).catch(""),
  status: z.union([DiscountStatusSchema, z.literal("")]).catch(""),
  page: z.coerce.number().int().positive().catch(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((value) => DISCOUNT_PAGE_SIZES.includes(value as 20 | 50 | 100), {
      message: "pageSize must be 20, 50 or 100",
    })
    .catch(50),
});

export type DiscountSearch = z.infer<typeof discountSearchSchema>;
export type DiscountTypeFilter = DiscountSearch["type"];
export type DiscountStatusFilter = DiscountSearch["status"];

/**
 * The defaults `discountSearchSchema` resolves an empty URL to, in the shape
 * `stripSearchParams` needs. Exported once and asserted against the schema by a
 * test, so the two cannot drift and leave `?page=1` in every shared link.
 */
export const DISCOUNT_SEARCH_DEFAULTS = {
  q: "",
  type: "",
  status: "",
  page: 1,
  // Same default as the customers table (§4.13) and the procedure's own limit.
  pageSize: 50,
} as const satisfies DiscountSearch;

export const discountSearchFrom = (
  search: Record<string, unknown>,
): DiscountSearch => discountSearchSchema.parse(search);
