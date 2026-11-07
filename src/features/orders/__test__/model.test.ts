import { describe, expect, it } from "vitest";

import type {
  OrderDetail,
  OrderFulfillmentDetail,
  OrderItemDetail,
} from "@/orpc/schema/order";

import {
  archiveErrorKey,
  canArchive,
  canCancel,
  cancelErrorKey,
  cancelNeedsRefund,
  cancelReasonLabel,
  canFulfill,
  canRefund,
  EMPTY_REFUND_DRAFT,
  FINANCIAL_TONE,
  formatItemCount,
  formatMoney,
  formatOrderDate,
  fulfillableLines,
  fulfillErrorKey,
  fulfillItemsOf,
  FULFILLMENT_TONE,
  refundableOf,
  refundErrorKey,
  refundReasonLabel,
  refundRestockOf,
  remainingRefundOf,
  restockableLines,
  resultingFinancialStatus,
  resultingFulfillmentStatus,
  shipmentLinesOf,
  shipmentQuantityOf,
  shipmentsOf,
  STATUS_TONE,
  validateFulfillDraft,
  validateRefundDraft,
} from "../model";
import type { FulfillDraft } from "../model";

const t = (key: string): string => key;

describe("order model", () => {
  it("has a tone for every status the contract can produce, and no others", () => {
    // The maps are `Record<Enum, string>`, so a missing key is a type error; this
    // asserts the runtime shape matches the BRD's enum sizes.
    expect(Object.keys(FINANCIAL_TONE).sort()).toEqual([
      "paid",
      "partially_refunded",
      "pending",
      "refunded",
    ]);
    expect(Object.keys(FULFILLMENT_TONE).sort()).toEqual([
      "fulfilled",
      "partially_fulfilled",
      "unfulfilled",
    ]);
    expect(Object.keys(STATUS_TONE).sort()).toEqual([
      "archived",
      "cancelled",
      "open",
    ]);
  });

  it("formats money from the procedure's numeric string", () => {
    expect(formatMoney("420000.00", "vi")).toBe("420.000 ₫");
    expect(formatMoney("not-a-number", "vi")).toBe("0 ₫");
  });

  it("formats the placed-at date with time, and survives a bad value", () => {
    expect(formatOrderDate("2026-11-01T07:30:00.000Z", "vi")).toMatch(
      /01\/11\/2026/,
    );
    expect(formatOrderDate("nope", "vi")).toBe("—");
  });

  it("formats the item count it is given instead of recounting lines", () => {
    // `itemCount` is sum(quantity) from the procedure: 2 lines, one of them
    // quantity 2, is "3 items" — the model must not recompute it.
    expect(formatItemCount(3, "món")).toBe("3 món");
  });

  it("computes the refundable remainder from the refunds already made", () => {
    expect(refundableOf("420000.00", [])).toBe(420000);
    expect(
      refundableOf("420000.00", [
        { amount: "20000.00" },
        { amount: "10000.00" },
      ]),
    ).toBe(390000);
    // Never negative, even if the data is inconsistent.
    expect(refundableOf("1000.00", [{ amount: "5000.00" }])).toBe(0);
  });

  it("only offers cancel while nothing has shipped", () => {
    expect(canCancel("open", "unfulfilled")).toBe(true);
    expect(canCancel("open", "partially_fulfilled")).toBe(false);
    expect(canCancel("cancelled", "unfulfilled")).toBe(false);
    expect(canCancel("archived", "unfulfilled")).toBe(false);
  });
});

const ORDER_ID = "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0";
const LINE_A = "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1";
const LINE_B = "3e4f5a6b-7c80-4382-8596-d7e8f9a0b1c2";
const LOCATION_ID = "53fc427c-1d2e-4b3a-8c4d-9e0f1a2b3c4d";

const item = (
  overrides: Partial<OrderItemDetail> & Pick<OrderItemDetail, "id">,
): OrderItemDetail => ({
  orderId: ORDER_ID,
  variantId: "4f5a6b7c-8d90-4393-8a07-e8f9a0b1c2d3",
  productTitle: "Áo thun Cotton",
  variantTitle: "S",
  sku: "AT-001-S",
  unitPrice: "140000.00",
  quantity: 3,
  fulfilledQuantity: 0,
  totalDiscount: "0.00",
  createdAt: "2026-11-01T07:30:00.000Z",
  ...overrides,
});

const ITEMS: readonly OrderItemDetail[] = [
  item({ id: LINE_A }),
  item({
    id: LINE_B,
    productTitle: "Ly sứ",
    variantTitle: null,
    sku: "LY-002",
    quantity: 2,
    fulfilledQuantity: 2,
  }),
];

const draft = (overrides: Partial<FulfillDraft> = {}): FulfillDraft => ({
  locationId: LOCATION_ID,
  trackingCompany: "GHN",
  trackingNumber: "GHN-9911",
  quantities: {},
  ...overrides,
});

describe("fulfil model", () => {
  it("keeps only the lines with something left, with the server's ceiling", () => {
    expect(fulfillableLines(ITEMS)).toEqual([
      {
        orderItemId: LINE_A,
        productTitle: "Áo thun Cotton",
        variantTitle: "S",
        sku: "AT-001-S",
        ordered: 3,
        fulfilled: 0,
        remaining: 3,
      },
    ]);
  });

  it("never reports a negative remaining for inconsistent data", () => {
    const lines = fulfillableLines([
      item({ id: LINE_A, quantity: 2, fulfilledQuantity: 5 }),
    ]);

    expect(lines).toEqual([]);
  });

  it("asks for the first thing missing, in the order the form shows it", () => {
    const lines = fulfillableLines(ITEMS);

    expect(validateFulfillDraft(draft({ locationId: "" }), lines)).toBe(
      "location_required",
    );
    expect(validateFulfillDraft(draft({ trackingCompany: "   " }), lines)).toBe(
      "carrier_required",
    );
    expect(validateFulfillDraft(draft({ trackingNumber: "" }), lines)).toBe(
      "tracking_required",
    );
    expect(validateFulfillDraft(draft(), lines)).toBe("no_items");
    expect(
      validateFulfillDraft(draft({ quantities: { [LINE_A]: 1.5 } }), lines),
    ).toBe("not_whole");
    expect(
      validateFulfillDraft(draft({ quantities: { [LINE_A]: 4 } }), lines),
    ).toBe("over_remaining");
  });

  it("accepts the exact remaining quantity, which the procedure also accepts", () => {
    const lines = fulfillableLines(ITEMS);

    expect(
      validateFulfillDraft(draft({ quantities: { [LINE_A]: 3 } }), lines),
    ).toBeNull();
  });

  it("sends only the lines with a quantity", () => {
    const lines = fulfillableLines(ITEMS);

    expect(
      fulfillItemsOf(
        draft({ quantities: { [LINE_A]: 2, [LINE_B]: 0 } }),
        lines,
      ),
    ).toEqual([{ orderItemId: LINE_A, quantity: 2 }]);
    expect(
      shipmentQuantityOf(draft({ quantities: { [LINE_A]: 2 } }), lines),
    ).toBe(2);
  });

  it("predicts the fulfilment status from the totals, like the procedure does", () => {
    // 1 of 3 pieces out: the order stays partially fulfilled.
    expect(
      resultingFulfillmentStatus(ITEMS, draft({ quantities: { [LINE_A]: 1 } })),
    ).toBe("partially_fulfilled");
    // Every line out: fulfilled. Line B is already at 2/2 and counts.
    expect(
      resultingFulfillmentStatus(ITEMS, draft({ quantities: { [LINE_A]: 3 } })),
    ).toBe("fulfilled");
  });

  it("resolves shipment lines against the order's own snapshots", () => {
    const fulfillment: OrderFulfillmentDetail = {
      id: "7bcd6f9e-4a5b-4d6c-8e7f-1a2b3c4d5e6f",
      status: "success",
      trackingCompany: "GHN",
      trackingNumber: "GHN-9911",
      locationId: LOCATION_ID,
      locationName: "Kho HCM",
      createdAt: "2026-11-01T09:00:00.000Z",
      items: [{ orderItemId: LINE_A, quantity: 1 }],
    };

    expect(shipmentLinesOf(fulfillment, ITEMS)).toEqual([
      {
        orderItemId: LINE_A,
        productTitle: "Áo thun Cotton",
        variantTitle: "S",
        sku: "AT-001-S",
        quantity: 1,
      },
    ]);
  });

  it("keeps a shipment line whose item is missing instead of dropping it", () => {
    const fulfillment: OrderFulfillmentDetail = {
      id: "7bcd6f9e-4a5b-4d6c-8e7f-1a2b3c4d5e6f",
      status: "success",
      trackingCompany: "GHN",
      trackingNumber: "GHN-9911",
      locationId: LOCATION_ID,
      locationName: "Kho HCM",
      createdAt: "2026-11-01T09:00:00.000Z",
      items: [
        { orderItemId: "9def81bf-6c7d-4f8e-a091-3b4c5d6e7f80", quantity: 1 },
      ],
    };

    expect(shipmentLinesOf(fulfillment, ITEMS)[0]).toMatchObject({
      sku: "—",
      quantity: 1,
    });
  });

  it("lists shipments newest first", () => {
    const base: OrderFulfillmentDetail = {
      id: "7bcd6f9e-4a5b-4d6c-8e7f-1a2b3c4d5e6f",
      status: "success",
      trackingCompany: "GHN",
      trackingNumber: "GHN-1",
      locationId: LOCATION_ID,
      locationName: "Kho HCM",
      createdAt: "2026-11-01T09:00:00.000Z",
      items: [],
    };

    const ordered = shipmentsOf({
      fulfillments: [
        base,
        {
          ...base,
          id: "8cde70af-5b6c-4e7d-9f80-2a3b4c5d6e7f",
          trackingNumber: "GHN-2",
          createdAt: "2026-11-03T09:00:00.000Z",
        },
      ],
    });

    expect(ordered.map((shipment) => shipment.trackingNumber)).toEqual([
      "GHN-2",
      "GHN-1",
    ]);
  });

  it("offers fulfil while the order is open with something left to ship", () => {
    expect(canFulfill("open", "unfulfilled")).toBe(true);
    expect(canFulfill("open", "partially_fulfilled")).toBe(true);
    expect(canFulfill("open", "fulfilled")).toBe(false);
    expect(canFulfill("cancelled", "partially_fulfilled")).toBe(false);
    expect(canFulfill("archived", "unfulfilled")).toBe(false);
  });

  it("maps each server refusal to its own message", () => {
    expect(fulfillErrorKey({ data: { code: "INSUFFICIENT_STOCK" } })).toBe(
      "orders.fulfill.error_insufficient",
    );
    expect(
      fulfillErrorKey({ data: { code: "INVALID_STATE_TRANSITION" } }),
    ).toBe("orders.fulfill.error_state");
    expect(fulfillErrorKey({ data: { code: "NOT_FOUND" } })).toBe(
      "orders.fulfill.error_not_found",
    );
    expect(fulfillErrorKey(new Error("boom"))).toBe(
      "orders.fulfill.error_generic",
    );
    expect(fulfillErrorKey(null)).toBe("orders.fulfill.error_generic");
  });
});

describe("cancel, refund and archive model", () => {
  it("mirrors the server guards for the three critical actions", () => {
    expect(canRefund("paid")).toBe(true);
    expect(canRefund("partially_refunded")).toBe(true);
    expect(canRefund("pending")).toBe(false);
    expect(canRefund("refunded")).toBe(false);

    expect(cancelNeedsRefund("paid")).toBe(true);
    expect(cancelNeedsRefund("pending")).toBe(false);

    expect(canArchive("open", "fulfilled", "paid")).toBe(true);
    expect(canArchive("open", "fulfilled", "refunded")).toBe(true);
    expect(canArchive("open", "partially_fulfilled", "paid")).toBe(false);
    expect(canArchive("open", "fulfilled", "pending")).toBe(false);
    expect(canArchive("cancelled", "fulfilled", "paid")).toBe(false);
  });

  it("translates a known reason code and shows anything else as written", () => {
    expect(refundReasonLabel("damaged", t)).toBe(
      "orders.refund.reason_damaged",
    );
    expect(refundReasonLabel("Hàng lỗi", t)).toBe("Hàng lỗi");
    expect(refundReasonLabel(null, t)).toBe("—");
    expect(cancelReasonLabel("fraud", t)).toBe("orders.cancel.reason_fraud");
    expect(cancelReasonLabel("", t)).toBe("—");
  });

  it("computes the remaining balance from the server's totals", () => {
    const detail = {
      totalPrice: "450000.00",
      refunds: [{ amount: "50000.00" }],
    } as unknown as OrderDetail;

    expect(remainingRefundOf(detail)).toBe(400000);
  });

  it("asks for the first thing missing in the refund form", () => {
    const refundables = restockableLines(ITEMS);

    expect(
      validateRefundDraft(
        { ...EMPTY_REFUND_DRAFT, amount: "" },
        400000,
        refundables,
      ),
    ).toBe("amount_required");
    expect(
      validateRefundDraft(
        { ...EMPTY_REFUND_DRAFT, amount: "0" },
        400000,
        refundables,
      ),
    ).toBe("amount_positive");
    expect(
      validateRefundDraft(
        { ...EMPTY_REFUND_DRAFT, amount: "400001" },
        400000,
        refundables,
      ),
    ).toBe("over_remaining");
  });

  it("will not restock without a warehouse, nor more than shipped", () => {
    const lines = restockableLines([
      item({ id: LINE_A, quantity: 3, fulfilledQuantity: 2 }),
    ]);

    expect(
      validateRefundDraft(
        {
          ...EMPTY_REFUND_DRAFT,
          amount: "100000",
          restock: true,
          restockQuantities: { [LINE_A]: 1 },
        },
        400000,
        lines,
      ),
    ).toBe("restock_location_required");

    expect(
      validateRefundDraft(
        {
          ...EMPTY_REFUND_DRAFT,
          amount: "100000",
          restock: true,
          restockLocationId: LOCATION_ID,
          restockQuantities: { [LINE_A]: 3 },
        },
        400000,
        lines,
      ),
    ).toBe("restock_over_shipped");

    expect(
      validateRefundDraft(
        {
          ...EMPTY_REFUND_DRAFT,
          amount: "400000",
          restock: true,
          restockLocationId: LOCATION_ID,
          restockQuantities: { [LINE_A]: 2 },
        },
        400000,
        lines,
      ),
    ).toBeNull();
  });

  it("only restocks lines that shipped, and only when the toggle is on", () => {
    const shipped = item({ id: LINE_A, quantity: 3, fulfilledQuantity: 2 });
    const notShipped = item({ id: LINE_B, quantity: 2, fulfilledQuantity: 0 });
    const lines = restockableLines([shipped, notShipped]);

    expect(lines.map((line) => line.orderItemId)).toEqual([LINE_A]);
    expect(lines[0].shipped).toBe(2);

    const draft = {
      ...EMPTY_REFUND_DRAFT,
      amount: "100000",
      restockLocationId: LOCATION_ID,
      restockQuantities: { [LINE_A]: 2 },
    };

    expect(
      refundRestockOf({ ...draft, restock: false }, lines),
    ).toBeUndefined();
    expect(refundRestockOf({ ...draft, restock: true }, lines)).toEqual([
      { orderItemId: LINE_A, locationId: LOCATION_ID, quantity: 2 },
    ]);
  });

  it("predicts the payment status the procedure will set", () => {
    expect(
      resultingFinancialStatus(400000, {
        ...EMPTY_REFUND_DRAFT,
        amount: "400000",
      }),
    ).toBe("refunded");
    expect(
      resultingFinancialStatus(400000, {
        ...EMPTY_REFUND_DRAFT,
        amount: "100000",
      }),
    ).toBe("partially_refunded");
  });

  it("maps each refusal to its own message per action", () => {
    expect(cancelErrorKey({ data: { code: "INVALID_STATE_TRANSITION" } })).toBe(
      "orders.cancel.error_state",
    );
    expect(cancelErrorKey({ data: { code: "FORBIDDEN" } })).toBe(
      "orders.cancel.error_forbidden",
    );
    expect(refundErrorKey({ data: { code: "UNPROCESSABLE_CONTENT" } })).toBe(
      "orders.refund.error_cap",
    );
    expect(refundErrorKey({ data: { code: "NOT_FOUND" } })).toBe(
      "orders.refund.error_not_found",
    );
    expect(
      archiveErrorKey({ data: { code: "INVALID_STATE_TRANSITION" } }),
    ).toBe("orders.archive.error_state");
    expect(archiveErrorKey("nope")).toBe("orders.archive.error_generic");
  });
});
