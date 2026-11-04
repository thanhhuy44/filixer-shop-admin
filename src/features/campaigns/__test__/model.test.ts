import { describe, expect, it } from "vitest";

import {
  formatBudget,
  formatDateRange,
  formatOrders,
  formatRevenue,
  PLACEMENT_ORDER,
  STATUS_TONE,
  statusLabelKey,
} from "../model";

const t = (key: string): string => key;

describe("campaign model", () => {
  it("has a tone for every status the contract can produce, and no others", () => {
    // `Record<CampaignStatus, string>` makes a missing badge a compile error; this
    // pins the runtime shape to the contract's four statuses, including `draft`
    // which the design spec never drew.
    expect(Object.keys(STATUS_TONE).sort()).toEqual([
      "active",
      "draft",
      "ended",
      "scheduled",
    ]);
  });

  it("covers exactly the three placements the enum allows", () => {
    expect(PLACEMENT_ORDER).toEqual([
      "home_hero",
      "category_top",
      "cart_drawer",
    ]);
  });

  it("labels a status through one key shape", () => {
    expect(statusLabelKey("draft")).toBe("campaigns.status.draft");
  });

  it("treats a missing budget as unset, not as zero", () => {
    expect(formatBudget(null, "vi")).toBe("—");
    expect(formatBudget(undefined, "vi")).toBe("—");
    expect(formatBudget("", "vi")).toBe("—");
    expect(formatBudget("0.00", "vi")).toBe("0 ₫");
    expect(formatBudget("1500000.00", "vi")).toBe("1.500.000 ₫");
  });

  it("formats the server's revenue number, defaulting a bad value to zero", () => {
    expect(formatRevenue("250000.50", "vi")).toBe("250.000,5 ₫");
    expect(formatRevenue("not-a-number", "vi")).toBe("0 ₫");
  });

  it("shows an open-ended schedule when there is no end date", () => {
    const range = formatDateRange(
      "2026-11-01T00:00:00.000Z",
      null,
      "vi",
      t("campaigns.open_ended"),
    );

    expect(range).toContain("01/11/2026");
    expect(range).toContain("campaigns.open_ended");
  });

  it("shows both ends of a closed schedule", () => {
    const range = formatDateRange(
      "2026-11-01T00:00:00.000Z",
      "2026-11-30T00:00:00.000Z",
      "vi",
      t("campaigns.open_ended"),
    );

    expect(range).toContain("01/11/2026");
    expect(range).toContain("30/11/2026");
  });

  it("still formats a Date so a coerced caller does not break", () => {
    const range = formatDateRange(
      new Date("2026-11-01T00:00:00.000Z"),
      null,
      "vi",
      t("campaigns.open_ended"),
    );

    expect(range).toContain("01/11/2026");
  });

  it("survives a bad start date instead of printing Invalid Date", () => {
    expect(formatDateRange("nope", null, "vi", "open")).toBe("—");
  });

  it("formats the attributed order count it is given", () => {
    expect(formatOrders(0, "vi")).toBe("0");
    expect(formatOrders(1250, "vi")).toBe("1.250");
  });
});
