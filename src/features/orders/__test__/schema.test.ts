import { describe, expect, it } from "vitest";

import {
  ORDER_FINANCIAL_STATUSES,
  ORDER_FULFILLMENT_STATUSES,
  ORDER_SEARCH_DEFAULTS,
  ORDER_STATUSES,
  orderSearchFrom,
  orderSearchSchema,
} from "../schema";

describe("order search contract", () => {
  it("resolves an empty URL to the defaults stripSearchParams needs", () => {
    expect(orderSearchSchema.parse({})).toEqual(ORDER_SEARCH_DEFAULTS);
  });

  it("keeps a hand-crafted URL from breaking navigation", () => {
    expect(
      orderSearchFrom({ page: "-1", pageSize: "77", status: "nope" }),
    ).toEqual(ORDER_SEARCH_DEFAULTS);
  });

  it("coerces the string params a router hands over", () => {
    expect(orderSearchFrom({ page: "3", pageSize: "20" })).toMatchObject({
      page: 3,
      pageSize: 20,
    });
  });

  it("keeps the three status axes separate and accepts their enum values", () => {
    for (const status of ORDER_STATUSES) {
      expect(orderSearchFrom({ status }).status).toBe(status);
    }
    for (const financial of ORDER_FINANCIAL_STATUSES) {
      expect(
        orderSearchFrom({ financialStatus: financial }).financialStatus,
      ).toBe(financial);
    }
    for (const fulfillment of ORDER_FULFILLMENT_STATUSES) {
      expect(
        orderSearchFrom({ fulfillmentStatus: fulfillment }).fulfillmentStatus,
      ).toBe(fulfillment);
    }

    // The BRD's 4 financial values — `authorized` / `voided` must not exist.
    expect([...ORDER_FINANCIAL_STATUSES].sort()).toEqual([
      "paid",
      "partially_refunded",
      "pending",
      "refunded",
    ]);
  });
});
