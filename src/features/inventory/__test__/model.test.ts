import { describe, expect, it } from "vitest";

import { LOW_STOCK_THRESHOLD as SERVER_THRESHOLD } from "@/orpc/schema/inventory";

import { LOW_STOCK_THRESHOLD, stockLevelOf } from "../model";

describe("inventory stock levels", () => {
  it("keeps the client threshold equal to the server's", () => {
    // The badge and the server-side `low` filter must bucket at the same
    // number; a client copy that drifts means a row is badged "low" while the
    // Low stock tab does not list it.
    expect(LOW_STOCK_THRESHOLD).toBe(SERVER_THRESHOLD);
  });

  it("buckets availability the same way the server filter does", () => {
    expect(stockLevelOf(0)).toBe("out");
    expect(stockLevelOf(1)).toBe("low");
    expect(stockLevelOf(LOW_STOCK_THRESHOLD)).toBe("low");
    expect(stockLevelOf(LOW_STOCK_THRESHOLD + 1)).toBe("in");
    expect(stockLevelOf(120)).toBe("in");
  });

  it("treats negative availability as its own level, not as out of stock", () => {
    // Negative means the ledger disagrees with the warehouse; it must not look
    // like an ordinary zero.
    expect(stockLevelOf(-1)).toBe("negative");
    expect(stockLevelOf(-99)).toBe("negative");
  });
});
