import { STORE_TIME_ZONE } from "@/lib/datetime";
import type { DiscountItem, DiscountStatus } from "@/orpc/schema/discount";

/**
 * Discount catalog domain model (Screen 15 §4.15). Pure helpers only, so the
 * table and its tests never touch oRPC or the router.
 *
 * Two rules from the spec live here:
 * - the badge is **derived**, never a stored column — the same
 *   `discountStatusOf` the server validates with is applied at render time, so a
 *   tab left open across `end_date` stops saying "Active" on its own;
 * - `timesUsed` is a count of `discount_usage_records`, so the column renders the
 *   number the procedure returns and never a stored counter.
 */

export const statusLabelKey = (status: DiscountStatus): string =>
  `discounts.status.${status}`;

/** §4.15: Active success, Scheduled warning, Expired muted, Disabled raised. */
export const STATUS_TONE: Record<DiscountStatus, string> = {
  active: "bg-success-soft text-success",
  scheduled: "bg-warning-soft text-warning",
  expired: "bg-muted text-muted-foreground",
  disabled: "bg-surface-raised text-fg-secondary",
};

const money = (value: string, locale: string): string => {
  const parsed = Number.parseFloat(value);
  const safe = Number.isFinite(parsed) ? parsed : 0;

  return `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(safe)} ₫`;
};

/**
 * The value column: "-20%", "-50.000 ₫" or "Free shipping". `value` arrives as
 * a numeric string from the procedure, so it is parsed once here; an
 * unparseable value renders as 0 rather than "NaN".
 */
export const formatDiscountValue = (
  item: Pick<DiscountItem, "type" | "value">,
  locale: string,
  freeShippingLabel: string,
): string => {
  if (item.type === "free_shipping") return freeShippingLabel;
  if (item.type === "percentage") {
    const parsed = Number.parseFloat(item.value);
    const safe = Number.isFinite(parsed) ? parsed : 0;

    return `-${safe}%`;
  }

  return `-${money(item.value, locale)}`;
};

export const formatMinRequirement = (
  item: Pick<DiscountItem, "minRequirementType" | "minRequirementValue">,
  locale: string,
  labels: { none: string; amount: (value: string) => string },
): string => {
  if (item.minRequirementType === "none") return labels.none;
  if (item.minRequirementType === "minimum_amount") {
    return labels.amount(money(item.minRequirementValue ?? "0", locale));
  }

  return `${item.minRequirementValue ?? "0"}`;
};

/**
 * `usedCount / usageLimit` — `∞` when the limit is null. A limit of null means
 * "unlimited", not "zero allowed", which is exactly the comparison the backend
 * had to get right.
 */
export const formatUsed = (
  item: Pick<DiscountItem, "timesUsed" | "usageLimitTotal">,
  unlimitedLabel: string,
): string =>
  item.usageLimitTotal === null
    ? `${item.timesUsed} / ${unlimitedLabel}`
    : `${item.timesUsed} / ${item.usageLimitTotal}`;

/** True when the recorded usage has reached the limit (never when unlimited). */
export const isExhausted = (
  item: Pick<DiscountItem, "timesUsed" | "usageLimitTotal">,
): boolean =>
  item.usageLimitTotal !== null && item.timesUsed >= item.usageLimitTotal;

const dateFormat = (locale: string): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    timeZone: STORE_TIME_ZONE,
    // Explicit parts, not `dateStyle: "short"`: the short style renders
    // "1/11/26" in vi-VN, which is unreadable next to a 2-digit money column.
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

/** "01/11/2026 → 30/11/2026", or "from 01/11/2026" when there is no end date. */
export const formatWindow = (
  item: Pick<DiscountItem, "startDate" | "endDate">,
  locale: string,
  openEndedPrefix: string,
): string => {
  const format = dateFormat(locale);
  const start = format.format(new Date(item.startDate));

  if (!item.endDate) return `${openEndedPrefix} ${start}`;

  return `${start} → ${format.format(new Date(item.endDate))}`;
};
