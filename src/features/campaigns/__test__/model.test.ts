import { describe, expect, it } from "vitest";

import {
  buildUtmUrl,
  formatBudget,
  formatDateRange,
  formatOrders,
  formatRevenue,
  PLACEMENT_ORDER,
  saveErrorKey,
  STATUS_TONE,
  statusLabelKey,
  utmLocked,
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

  describe("buildUtmUrl", () => {
    it("adds a query string when the target has none", () => {
      expect(buildUtmUrl("/collections/summer", "summer_flash_sale")).toBe(
        "/collections/summer?utm_source=shop_admin&utm_campaign=summer_flash_sale",
      );
    });

    it("appends with & when the target already has a query", () => {
      expect(buildUtmUrl("/collections/summer?ref=fb", "x")).toBe(
        "/collections/summer?ref=fb&utm_source=shop_admin&utm_campaign=x",
      );
    });

    it("keeps the fragment last instead of tagging inside it", () => {
      // The case Chief specified: a tag after `#` would be part of the fragment
      // and never reach the server.
      expect(buildUtmUrl("/collections/summer?ref=fb#top", "x")).toBe(
        "/collections/summer?ref=fb&utm_source=shop_admin&utm_campaign=x#top",
      );
      expect(buildUtmUrl("/collections/summer#top", "x")).toBe(
        "/collections/summer?utm_source=shop_admin&utm_campaign=x#top",
      );
    });

    it("does not double the separator on a dangling ? or &", () => {
      expect(buildUtmUrl("/x?", "c")).toBe(
        "/x?utm_source=shop_admin&utm_campaign=c",
      );
      expect(buildUtmUrl("/x?a=b&", "c")).toBe(
        "/x?a=b&utm_source=shop_admin&utm_campaign=c",
      );
    });

    it("returns the target untouched when the campaign has no tag", () => {
      expect(buildUtmUrl("/x?ref=fb", null)).toBe("/x?ref=fb");
      expect(buildUtmUrl("/x", "")).toBe("/x");
      expect(buildUtmUrl("/x", "   ")).toBe("/x");
    });

    it("encodes a tag that is not URL-safe", () => {
      expect(buildUtmUrl("/x", "summer sale")).toBe(
        "/x?utm_source=shop_admin&utm_campaign=summer%20sale",
      );
    });
  });

  describe("utmLocked", () => {
    it("locks only once the server has counted an attributed order", () => {
      // The server counts orders with status <> 'cancelled'; a campaign with
      // zero of them can still have its tag corrected.
      expect(utmLocked({ attributedOrders: 0 })).toBe(false);
      expect(utmLocked({ attributedOrders: 1 })).toBe(true);
      expect(utmLocked({ attributedOrders: 42 })).toBe(true);
    });
  });

  describe("saveErrorKey", () => {
    it("maps the server's stable reason codes, not its English text", () => {
      expect(saveErrorKey({ data: { reason: "invalid_datetime" } })).toBe(
        "campaigns.form.invalid_datetime",
      );
      expect(saveErrorKey({ data: { reason: "date_range_invalid" } })).toBe(
        "campaigns.form.invalid_range",
      );
    });

    it("falls back instead of staying silent on an unknown failure", () => {
      expect(saveErrorKey({ data: { reason: "something_new" } })).toBe(
        "campaigns.form.save_failed",
      );
      expect(saveErrorKey(new Error("network"))).toBe(
        "campaigns.form.save_failed",
      );
    });

    it("has nothing to show when there was no error", () => {
      expect(saveErrorKey(null)).toBeNull();
      expect(saveErrorKey(undefined)).toBeNull();
    });
  });
});
