import { z } from "zod";

/**
 * §4.18 URL contract for `/admin/audit-logs`.
 *
 * Every field **defaults instead of throwing** (`.catch`), the same way the
 * inventory and orders contracts do: a hand-edited or stale link must open the
 * screen, not a router error page.
 *
 * `AUDIT_ACTIONS` and `AUDIT_ENTITY_TYPES` mirror what the server actually
 * writes (`src/orpc/router/{products,inventory,orders,discounts}.ts`, string
 * literals at the call sites — there is no exported constant to import). They
 * are used for the filter menus only; an action the list does not know still
 * renders, with a neutral badge, because the table must show what the DB holds
 * rather than what this file predicted.
 */

export const AUDIT_ACTIONS = [
  "product.create",
  "product.update",
  "product.archive",
  "product.delete",
  "inventory.adjust",
  "inventory.transfer",
  "order.create",
  "order.fulfill",
  "order.mark_paid",
  "order.cancel",
  "order.refund",
  "order.archive",
  "discount.create",
  "discount.update",
  "discount.delete",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITY_TYPES = [
  "product",
  "inventory_level",
  "order",
  "discount",
] as const;

export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const AUDIT_PAGE_SIZES = [20, 50, 100] as const;

export const AUDIT_SEARCH_DEFAULTS = {
  q: "",
  action: "all",
  entityType: "all",
  page: 1,
  pageSize: 50,
} as const;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const auditSearchSchema = z.object({
  q: z.string().catch(""),
  action: z.enum([...AUDIT_ACTIONS, "all"]).catch("all"),
  entityType: z.enum([...AUDIT_ENTITY_TYPES, "all"]).catch("all"),
  // Accepted from a deep link (`?actorId=…`) but never offered as a control:
  // the backend has no staff-directory procedure to build a picker from, and a
  // select that can only be filled by guessing a UUID is dead UI. `q` already
  // matches the actor's name and email.
  actorId: z.uuid().optional().catch(undefined),
  from: z.string().regex(DATE_PATTERN).optional().catch(undefined),
  to: z.string().regex(DATE_PATTERN).optional().catch(undefined),
  page: z.coerce.number().int().positive().catch(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((value) => AUDIT_PAGE_SIZES.includes(value as 20 | 50 | 100), {
      message: "pageSize must be 20, 50 or 100",
    })
    .catch(50),
});

export type AuditSearch = z.infer<typeof auditSearchSchema>;

/**
 * The route's `validateSearch`.
 *
 * The date pair is checked here as well as on the server: an inverted or
 * over-wide range would be a 400 the table would render as an outage, when the
 * honest reading is "the window you typed does not exist, here is everything".
 * Only the invalid pair is dropped — the other filters survive.
 */
export const auditSearchFrom = (
  search: Record<string, unknown>,
): AuditSearch => {
  const parsed = auditSearchSchema.parse(search);

  if (parsed.from !== undefined && parsed.to !== undefined) {
    if (parsed.from > parsed.to) {
      return { ...parsed, from: undefined, to: undefined };
    }

    const fromDate = new Date(`${parsed.from}T00:00:00Z`);
    const toDate = new Date(`${parsed.to}T00:00:00Z`);
    const diffDays = Math.round(
      (toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24),
    );

    if (diffDays > 366) {
      return { ...parsed, from: undefined, to: undefined };
    }
  }

  return parsed;
};
