import type {
  OrderFinancialStatus,
  OrderFulfillmentStatus,
  OrderStatus,
} from "@/orpc/schema/order";

/**
 * Order domain model (Screen 16 §4.16, Screen 5 §4.5). Pure helpers only.
 *
 * The three tone maps are typed as `Record<Enum, string>`, so a status added to
 * the contract without a badge is a **compile error** rather than a badge that
 * renders unstyled — and a status the contract does not have (`authorized`,
 * `voided`) cannot be invented here at all.
 */

export const STATUS_TONE: Record<OrderStatus, string> = {
  open: "bg-surface-raised text-fg-secondary",
  archived: "bg-muted text-muted-foreground",
  cancelled: "bg-destructive/10 text-destructive",
};

export const FINANCIAL_TONE: Record<OrderFinancialStatus, string> = {
  pending: "bg-warning-soft text-warning",
  paid: "bg-success-soft text-success",
  partially_refunded: "bg-warning-soft text-warning",
  refunded: "bg-muted text-muted-foreground",
};

export const FULFILLMENT_TONE: Record<OrderFulfillmentStatus, string> = {
  unfulfilled: "bg-surface-raised text-fg-secondary",
  partially_fulfilled: "bg-accent-soft text-accent",
  fulfilled: "bg-success-soft text-success",
};

export const statusLabelKey = (status: OrderStatus): string =>
  `orders.status.${status}`;
export const financialLabelKey = (status: OrderFinancialStatus): string =>
  `orders.financial.${status}`;
export const fulfillmentLabelKey = (status: OrderFulfillmentStatus): string =>
  `orders.fulfillment.${status}`;

/** Money columns: the procedure returns numeric strings ("420000.00"). */
export const formatMoney = (value: string, locale: string): string => {
  const parsed = Number.parseFloat(value);
  const safe = Number.isFinite(parsed) ? parsed : 0;

  return `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(safe)} ₫`;
};

/** §4.16 col 2: "01/11/2026, 14:30" — date and time, local to the operator. */
export const formatOrderDate = (iso: string, locale: string): string => {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) return "—";

  const formatter = new Intl.DateTimeFormat(
    locale === "vi" ? "vi-VN" : "en-US",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
  );

  return formatter.format(date);
};

/**
 * §4.16 col 6: `itemCount` is the **sum of quantities** the procedure returns
 * (an order with 2 lines, one of them quantity 2, reads "3"), so this only
 * formats the number it is given — it never re-counts lines.
 */
export const formatItemCount = (count: number, unit: string): string =>
  `${count} ${unit}`;

/** Remaining refundable amount: total − everything already refunded. */
export const refundableOf = (
  totalPrice: string,
  refunds: readonly { readonly amount: string }[],
): number => {
  const total = Number.parseFloat(totalPrice) || 0;
  const refunded = refunds.reduce(
    (sum, refund) => sum + (Number.parseFloat(refund.amount) || 0),
    0,
  );

  return Math.max(0, total - refunded);
};

/** §4.16 / §4.5: cancel is only offered while nothing has shipped. */
export const canCancel = (status: string, fulfillment: string): boolean =>
  status === "open" && fulfillment === "unfulfilled";
