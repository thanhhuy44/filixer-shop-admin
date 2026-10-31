import { describe, expect, it } from "vitest";

import { INVENTORY_REASONS } from "@/db/schema";
import { LOW_STOCK_THRESHOLD as SERVER_THRESHOLD } from "@/orpc/schema/inventory";

import {
  inventoryErrorKey,
  LOW_STOCK_THRESHOLD,
  MANUAL_ADJUSTMENT_REASONS,
  stockLevelOf,
} from "../model";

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

describe("manual adjustment reasons", () => {
  it("offers exactly the server reasons minus the two the system assigns", () => {
    // `fulfillment` comes from the order pipeline and `transfer` from the
    // transfer modal. If the server enum grows, this fails and someone decides
    // whether the new reason belongs in the manual dialog - rather than it being
    // silently unavailable, or silently selectable when it should not be.
    const systemOnly: readonly string[] = ["fulfillment", "transfer"];
    const expected = INVENTORY_REASONS.filter(
      (reason: string) => !systemOnly.includes(reason),
    );

    expect([...MANUAL_ADJUSTMENT_REASONS].sort()).toEqual([...expected].sort());
  });
});

describe("inventoryErrorKey", () => {
  it("maps the procedure's INSUFFICIENT_STOCK code, which lives in data.code", () => {
    // src/orpc/router/inventory.ts throws ORPCError("BAD_REQUEST", { data: {
    // code: "INSUFFICIENT_STOCK" } }); the raw message must never reach the UI.
    expect(
      inventoryErrorKey({
        message: "quantity would go negative",
        data: { code: "INSUFFICIENT_STOCK" },
      }),
    ).toBe("inventory.error_insufficient");
  });

  it("falls back to a generic message instead of showing a Postgres string", () => {
    expect(inventoryErrorKey(new Error("23514 check violation"))).toBe(
      "inventory.error_generic",
    );
    expect(inventoryErrorKey({ data: { code: "OTHER" } })).toBe(
      "inventory.error_generic",
    );
    expect(inventoryErrorKey(null)).toBe("inventory.error_generic");
  });
});
