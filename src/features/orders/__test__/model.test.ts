import { describe, expect, it } from "vitest";

import {
  canCancel,
  FINANCIAL_TONE,
  formatItemCount,
  formatMoney,
  formatOrderDate,
  FULFILLMENT_TONE,
  refundableOf,
  STATUS_TONE,
} from "../model";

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
