import { describe, expect, it } from "vitest";

import { canViewFinancials, STAFF_ROLES } from "@/orpc/rbac";
import type { DashboardLowStockItem } from "@/orpc/schema/dashboard";

import {
  activeDashboardQuery,
  dashboardQueryFlags,
  dashboardUsesFinancials,
  financialLabel,
  financialTone,
  formatMoney,
  formatOrderDate,
  fulfillmentLabel,
  fulfillmentTone,
  scaleBars,
  stockLabelKey,
  stockTone,
  variantLabel,
} from "../model";

const t = (key: string): string => key;

const lowStock = (
  overrides: Partial<DashboardLowStockItem> = {},
): DashboardLowStockItem => ({
  variantId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  productId: "1c2d3e4f-5061-4273-8495-a6b7c8d9e0f1",
  productTitle: "Áo Thun Basic",
  variantTitle: "Trắng / M",
  sku: "AT-WHT-M",
  inventoryQuantity: 0,
  locationName: "Kho Quận 1",
  locationId: "2d3e4f50-6172-4384-8596-b7c8d9e0f1a2",
  imageUrl: null,
  ...overrides,
});

describe("dashboardUsesFinancials", () => {
  it("agrees with the server guard for every role", () => {
    // Imported, not re-written: `requireFinancialView` reads exactly this
    // function, so the client cannot ask for money on behalf of a role the
    // server would 403.
    for (const role of STAFF_ROLES) {
      expect(dashboardUsesFinancials(role)).toBe(canViewFinancials(role));
    }
  });

  it("gives financials to owner and manager only", () => {
    expect(dashboardUsesFinancials("owner")).toBe(true);
    expect(dashboardUsesFinancials("manager")).toBe(true);
    expect(dashboardUsesFinancials("fulfillment")).toBe(false);
    expect(dashboardUsesFinancials("marketing")).toBe(false);
  });
});

describe("dashboardQueryFlags", () => {
  it("enables exactly one procedure for every role", () => {
    // The route no longer derives the second flag with `!financial`, so this is
    // the assertion that replaces the end-to-end run: never both, never
    // neither.
    for (const role of STAFF_ROLES) {
      const flags = dashboardQueryFlags(role);
      const enabled = [flags.summary, flags.opsSummary].filter(Boolean);

      expect(enabled).toHaveLength(1);
    }
  });

  it("never enables revenue for a role the server would 403", () => {
    for (const role of STAFF_ROLES) {
      expect(dashboardQueryFlags(role).summary).toBe(canViewFinancials(role));
    }
  });

  it("pins the pair per role", () => {
    expect(dashboardQueryFlags("owner")).toEqual({
      summary: true,
      opsSummary: false,
    });
    expect(dashboardQueryFlags("manager")).toEqual({
      summary: true,
      opsSummary: false,
    });
    expect(dashboardQueryFlags("fulfillment")).toEqual({
      summary: false,
      opsSummary: true,
    });
    expect(dashboardQueryFlags("marketing")).toEqual({
      summary: false,
      opsSummary: true,
    });
  });
});

describe("activeDashboardQuery", () => {
  // Two distinct objects, compared by identity: the assertion is about which
  // one was returned, not about a field both could share.
  const summaryResult = { source: "summary" };
  const opsResult = { source: "ops" };

  it("returns the summary result itself for owner and manager", () => {
    for (const role of ["owner", "manager"] as const) {
      expect(
        activeDashboardQuery(dashboardQueryFlags(role), {
          summary: summaryResult,
          ops: opsResult,
        }),
      ).toBe(summaryResult);
    }
  });

  it("returns the ops result itself for fulfillment and marketing", () => {
    for (const role of ["fulfillment", "marketing"] as const) {
      expect(
        activeDashboardQuery(dashboardQueryFlags(role), {
          summary: summaryResult,
          ops: opsResult,
        }),
      ).toBe(opsResult);
    }
  });
});

describe("formatMoney", () => {
  it("groups a number the way the locale does and appends the unit", () => {
    expect(formatMoney(128450000, "vi")).toBe("128.450.000 ₫");
    expect(formatMoney(128450000, "en")).toBe("128,450,000 ₫");
  });

  it("formats the contract's numeric strings the same way", () => {
    expect(formatMoney("420000.00", "vi")).toBe("420.000 ₫");
  });

  it("renders zero instead of NaN for an unparsable value", () => {
    expect(formatMoney("abc", "vi")).toBe("0 ₫");
  });

  it("falls back to the vi format for an unknown locale", () => {
    expect(formatMoney(1000, "fr")).toBe("1.000 ₫");
  });
});

describe("formatOrderDate", () => {
  it("renders the year of a valid ISO timestamp", () => {
    // The exact clock depends on the machine's timezone, so this pins the
    // wiring (a real date, not the fallback) without pinning a TZ.
    const formatted = formatOrderDate("2026-11-01T07:30:00.000Z", "vi");

    expect(formatted).toContain("2026");
    expect(formatted).not.toBe("—");
  });

  it("falls back to a dash for an unparsable timestamp", () => {
    expect(formatOrderDate("not-a-date", "vi")).toBe("—");
  });
});

describe("scaleBars", () => {
  it("scales the largest value to the plot height", () => {
    expect(scaleBars([0, 50, 100], 200)).toEqual([0, 100, 200]);
  });

  it("keeps a tiny non-zero bucket visible", () => {
    // 1 next to 10 000 would round to 0px and read as "no sales".
    expect(scaleBars([1, 10000], 200)).toEqual([2, 200]);
  });

  it("renders every bucket flat when there is nothing to show", () => {
    expect(scaleBars([0, 0, 0], 200)).toEqual([0, 0, 0]);
    expect(scaleBars([], 200)).toEqual([]);
  });
});

describe("stock helpers", () => {
  it("splits out-of-stock from below-minimum", () => {
    expect(stockTone(0)).toBe("out");
    expect(stockTone(-1)).toBe("out");
    expect(stockTone(4)).toBe("low");
    expect(stockLabelKey(0)).toBe("dashboard.stock_out");
    expect(stockLabelKey(4)).toBe("dashboard.stock_low");
  });

  it("labels a variant, and does not leave a dangling separator without one", () => {
    expect(variantLabel(lowStock())).toBe("Áo Thun Basic — Trắng / M");
    expect(variantLabel(lowStock({ variantTitle: null }))).toBe(
      "Áo Thun Basic",
    );
    expect(variantLabel(lowStock({ variantTitle: "" }))).toBe("Áo Thun Basic");
  });
});

describe("order badges", () => {
  it("translates the statuses the contract can return", () => {
    expect(financialLabel("paid", t)).toBe("dashboard.financial.paid");
    expect(fulfillmentLabel("partially_fulfilled", t)).toBe(
      "dashboard.fulfillment.partially_fulfilled",
    );
  });

  it("shows an unknown status as-is instead of a missing key", () => {
    expect(financialLabel("voided", t)).toBe("voided");
    expect(fulfillmentLabel("on_hold", t)).toBe("on_hold");
  });

  it("tones known statuses and keeps an unknown one neutral", () => {
    expect(financialTone("paid")).toContain("success");
    expect(financialTone("pending")).toContain("warning");
    expect(financialTone("voided")).toBe(financialTone("unknown"));
    expect(fulfillmentTone("fulfilled")).toContain("success");
  });
});
