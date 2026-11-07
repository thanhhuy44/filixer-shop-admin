import { describe, expect, it } from "vitest";

import type { DiscountItem } from "@/orpc/schema/discount";

import {
  formatDiscountValue,
  formatMinRequirement,
  formatUsed,
  formatWindow,
  isExhausted,
  STATUS_TONE,
  statusLabelKey,
} from "../model";

const base: DiscountItem = {
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  title: "Flash sale",
  code: "FLASH20",
  isAutomatic: false,
  type: "percentage",
  value: "20",
  appliesTo: "all_products",
  targetIds: [],
  minRequirementType: "none",
  minRequirementValue: null,
  usageLimitTotal: null,
  usageLimitPerCustomer: null,
  isActive: true,
  status: "active",
  timesUsed: 0,
  startDate: "2026-11-01T00:00:00.000Z",
  endDate: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

describe("discount model", () => {
  it("formats the three discount types", () => {
    expect(formatDiscountValue(base, "vi", "Miễn phí vận chuyển")).toBe("-20%");
    expect(
      formatDiscountValue(
        { type: "fixed_amount", value: "50000" },
        "vi",
        "Miễn phí vận chuyển",
      ),
    ).toBe("-50.000 ₫");
    expect(
      formatDiscountValue(
        { type: "free_shipping", value: "0" },
        "vi",
        "Miễn phí vận chuyển",
      ),
    ).toBe("Miễn phí vận chuyển");
  });

  it("survives a value the procedure could not have sent", () => {
    expect(
      formatDiscountValue(
        { type: "fixed_amount", value: "not-a-number" },
        "vi",
        "x",
      ),
    ).toBe("-0 ₫");
  });

  it("describes the minimum requirement", () => {
    const labels = {
      none: "Không điều kiện",
      amount: (value: string) => `Đơn từ ${value}`,
    };

    expect(formatMinRequirement(base, "vi", labels)).toBe("Không điều kiện");
    expect(
      formatMinRequirement(
        {
          minRequirementType: "minimum_amount",
          minRequirementValue: "200000",
        },
        "vi",
        labels,
      ),
    ).toBe("Đơn từ 200.000 ₫");
    expect(
      formatMinRequirement(
        { minRequirementType: "minimum_quantity", minRequirementValue: "3" },
        "vi",
        labels,
      ),
    ).toBe("3");
  });

  it("renders the usage column and the unlimited case", () => {
    // null is "no limit", not "zero allowed" — the comparison the backend had to
    // get right, asserted here so the column cannot regress to `0 / null`.
    expect(formatUsed({ timesUsed: 7, usageLimitTotal: 100 }, "∞")).toBe(
      "7 / 100",
    );
    expect(formatUsed({ timesUsed: 50, usageLimitTotal: null }, "∞")).toBe(
      "50 / ∞",
    );
  });

  it("flags an exhausted discount but never an unlimited one", () => {
    expect(isExhausted({ timesUsed: 100, usageLimitTotal: 100 })).toBe(true);
    expect(isExhausted({ timesUsed: 99, usageLimitTotal: 100 })).toBe(false);
    expect(isExhausted({ timesUsed: 500, usageLimitTotal: null })).toBe(false);
  });

  it("formats the validity window, including the open-ended case", () => {
    // Open-ended: the label marks a window with no end date.
    expect(formatWindow(base, "vi", "Từ")).toBe("Từ 01/11/2026");
    expect(
      formatWindow(
        {
          startDate: "2026-11-01T00:00:00.000Z",
          // 23:59:59.999 on 30/11 in Asia/Ho_Chi_Minh — the instant the backend
          // stores for a date-only `endDate`. In UTC it is still 30/11, so the
          // column must render local time and still read "30/11".
          endDate: "2026-11-30T16:59:59.999Z",
        },
        "vi",
        "Từ",
      ),
    ).toBe("01/11/2026 → 30/11/2026");
  });

  it("maps each derived status to its label key and tone", () => {
    expect(statusLabelKey("active")).toBe("discounts.status.active");
    expect(statusLabelKey("expired")).toBe("discounts.status.expired");
    // Every status the helper can return has a tone; a missing one would render
    // an unstyled badge.
    expect(Object.keys(STATUS_TONE).sort()).toEqual([
      "active",
      "disabled",
      "expired",
      "scheduled",
    ]);
  });
});
