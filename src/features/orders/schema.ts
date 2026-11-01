import { z } from "zod";

import {
  OrderFinancialStatusSchema,
  OrderFulfillmentStatusSchema,
  OrderStatusSchema,
} from "@/orpc/schema/order";

/**
 * URL contract for `/admin/orders` — Screen 16 in
 * `.claude/specs/shop-admin-design.md` §4.16: `?q=&status=&financialStatus=&fulfillmentStatus=&page=&pageSize=`.
 *
 * Same conventions as the customers and discounts contracts: zod with `.catch`
 * on every field so a hand-crafted URL degrades to the unfiltered view, and
 * `z.coerce` because router search params arrive as strings. The three status
 * axes stay **separate** — collapsing them into one "status" is what the BRD
 * forbids, and the screen shows one badge per axis.
 */

export const ORDER_PAGE_SIZES = [20, 50, 100] as const;

export const ORDER_STATUSES = OrderStatusSchema.options;
export const ORDER_FINANCIAL_STATUSES = OrderFinancialStatusSchema.options;
export const ORDER_FULFILLMENT_STATUSES = OrderFulfillmentStatusSchema.options;

export const orderSearchSchema = z.object({
  q: z.string().catch(""),
  status: z.union([OrderStatusSchema, z.literal("")]).catch(""),
  financialStatus: z
    .union([OrderFinancialStatusSchema, z.literal("")])
    .catch(""),
  fulfillmentStatus: z
    .union([OrderFulfillmentStatusSchema, z.literal("")])
    .catch(""),
  page: z.coerce.number().int().positive().catch(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((value) => ORDER_PAGE_SIZES.includes(value as 20 | 50 | 100), {
      message: "pageSize must be 20, 50 or 100",
    })
    .catch(50),
});

export type OrderSearch = z.infer<typeof orderSearchSchema>;
export type OrderStatusFilter = OrderSearch["status"];
export type OrderFinancialFilter = OrderSearch["financialStatus"];
export type OrderFulfillmentFilter = OrderSearch["fulfillmentStatus"];

/**
 * The defaults `orderSearchSchema` resolves an empty URL to, in the shape
 * `stripSearchParams` needs. Exported once and asserted against the schema by a
 * test, so the two cannot drift and leave `?page=1` in every shared link.
 */
export const ORDER_SEARCH_DEFAULTS = {
  q: "",
  status: "",
  financialStatus: "",
  fulfillmentStatus: "",
  page: 1,
  // Chief's ruling: 50 matches `customers.list` / `discounts.list` defaults.
  pageSize: 50,
} as const satisfies OrderSearch;

export const orderSearchFrom = (search: Record<string, unknown>): OrderSearch =>
  orderSearchSchema.parse(search);
