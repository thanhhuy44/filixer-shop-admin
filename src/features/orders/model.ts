import type {
  OrderDetail,
  OrderFinancialStatus,
  OrderFulfillmentDetail,
  OrderFulfillmentStatus,
  OrderItemDetail,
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

/**
 * §4.5: fulfil is offered while the order is open and something is still
 * unshipped. The server refuses the same two states with `INVALID_STATE_TRANSITION`,
 * so the button and the guard cannot drift apart.
 */
export const canFulfill = (status: string, fulfillment: string): boolean =>
  status === "open" && fulfillment !== "fulfilled";

/** One order line the operator can still put in a shipment. */
export interface FulfillableLine {
  readonly orderItemId: string;
  readonly productTitle: string;
  readonly variantTitle: string | null;
  readonly sku: string;
  readonly ordered: number;
  readonly fulfilled: number;
  readonly remaining: number;
}

/**
 * Lines with something left to ship. `remaining` is the server's own arithmetic
 * (`quantity - fulfilled_quantity`), shown so the operator sees the ceiling the
 * procedure will enforce instead of discovering it on submit.
 */
export const fulfillableLines = (
  items: readonly OrderItemDetail[],
): readonly FulfillableLine[] =>
  items
    .map((item) => ({
      orderItemId: item.id,
      productTitle: item.productTitle,
      variantTitle: item.variantTitle,
      sku: item.sku,
      ordered: item.quantity,
      fulfilled: item.fulfilledQuantity,
      remaining: Math.max(0, item.quantity - item.fulfilledQuantity),
    }))
    .filter((line) => line.remaining > 0);

export interface FulfillDraft {
  readonly locationId: string;
  readonly trackingCompany: string;
  readonly trackingNumber: string;
  /** orderItemId → quantity in this shipment; absent or 0 means "not shipped". */
  readonly quantities: Readonly<Record<string, number>>;
}

export const EMPTY_FULFILL_DRAFT: FulfillDraft = {
  locationId: "",
  trackingCompany: "",
  trackingNumber: "",
  quantities: {},
};

/**
 * First thing the operator must fix, or `null` when the draft may be sent. These
 * mirror the Zod contract and the `quantity - fulfilled` ceiling; the server
 * stays the authority (it also checks stock at the chosen location, which this
 * cannot know), so a rejection here is a faster message, never a substitute.
 */
export type FulfillDraftError =
  | "location_required"
  | "carrier_required"
  | "tracking_required"
  | "no_items"
  | "over_remaining"
  | "not_whole";

const quantityOf = (draft: FulfillDraft, orderItemId: string): number =>
  draft.quantities[orderItemId] ?? 0;

export const validateFulfillDraft = (
  draft: FulfillDraft,
  lines: readonly FulfillableLine[],
): FulfillDraftError | null => {
  if (draft.locationId === "") return "location_required";
  if (draft.trackingCompany.trim() === "") return "carrier_required";
  if (draft.trackingNumber.trim() === "") return "tracking_required";

  const chosen = lines.filter(
    (line) => quantityOf(draft, line.orderItemId) > 0,
  );

  if (chosen.length === 0) return "no_items";

  const notWhole = chosen.some(
    (line) => !Number.isInteger(quantityOf(draft, line.orderItemId)),
  );
  if (notWhole) return "not_whole";

  const over = chosen.some(
    (line) => quantityOf(draft, line.orderItemId) > line.remaining,
  );
  if (over) return "over_remaining";

  return null;
};

/** The `items[]` body of `orders.fulfill`: only lines with a quantity. */
export const fulfillItemsOf = (
  draft: FulfillDraft,
  lines: readonly FulfillableLine[],
): { readonly orderItemId: string; readonly quantity: number }[] =>
  lines
    .map((line) => ({
      orderItemId: line.orderItemId,
      quantity: quantityOf(draft, line.orderItemId),
    }))
    .filter((line) => line.quantity > 0);

/** Total pieces in this shipment — the number the impact summary shows. */
export const shipmentQuantityOf = (
  draft: FulfillDraft,
  lines: readonly FulfillableLine[],
): number =>
  lines.reduce((sum, line) => sum + quantityOf(draft, line.orderItemId), 0);

/**
 * What `fulfillment_status` becomes after this shipment, computed the same way
 * the procedure does it: compare the **totals**, not the per-line flags.
 */
export const resultingFulfillmentStatus = (
  items: readonly OrderItemDetail[],
  draft: FulfillDraft,
): OrderFulfillmentStatus => {
  const ordered = items.reduce((sum, item) => sum + item.quantity, 0);
  const shipped = items.reduce(
    (sum, item) =>
      sum + item.fulfilledQuantity + (draft.quantities[item.id] ?? 0),
    0,
  );

  return shipped >= ordered ? "fulfilled" : "partially_fulfilled";
};

/** A shipment line resolved against the order's own item snapshots. */
export interface ShipmentLine {
  readonly orderItemId: string;
  readonly productTitle: string;
  readonly variantTitle: string | null;
  readonly sku: string;
  readonly quantity: number;
}

/**
 * Resolves `fulfillments[].items[]` against `items[]` from the **same**
 * `orders.get` payload (`orderItemId` ↔ `items[].id`), so rendering shipments
 * never costs a second request. A line whose item is missing keeps its id and
 * shows a placeholder rather than disappearing — a shipment with an unreadable
 * line is still a shipment that happened.
 */
export const shipmentLinesOf = (
  fulfillment: OrderFulfillmentDetail,
  items: readonly OrderItemDetail[],
): readonly ShipmentLine[] =>
  fulfillment.items.map((line) => {
    const item = items.find((candidate) => candidate.id === line.orderItemId);

    return {
      orderItemId: line.orderItemId,
      productTitle: item?.productTitle ?? line.orderItemId,
      variantTitle: item?.variantTitle ?? null,
      sku: item?.sku ?? "—",
      quantity: line.quantity,
    };
  });

/** One row per shipment, newest first (shipments are appended chronologically). */
export const shipmentsOf = (
  order: Pick<OrderDetail, "fulfillments">,
): readonly OrderFulfillmentDetail[] =>
  [...order.fulfillments].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

/**
 * Server refusal → message key. The three codes `orders.fulfill` can actually
 * return: `INSUFFICIENT_STOCK` (warehouse too low, line 744), `INVALID_STATE_TRANSITION`
 * (over-remaining or already shipped), and `NOT_FOUND` (inactive location or an
 * item that is not on this order). Anything else is the generic backend card.
 */
export const fulfillErrorKey = (error: unknown): string => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const code = (error as { data?: { code?: unknown } }).data?.code;

    if (code === "INSUFFICIENT_STOCK")
      return "orders.fulfill.error_insufficient";
    if (code === "INVALID_STATE_TRANSITION")
      return "orders.fulfill.error_state";
    if (code === "NOT_FOUND") return "orders.fulfill.error_not_found";
  }

  return "orders.fulfill.error_generic";
};
