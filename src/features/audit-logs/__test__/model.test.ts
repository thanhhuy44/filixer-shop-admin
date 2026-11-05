import { describe, expect, it } from "vitest";

import {
  actionLabelKey,
  actionTone,
  actorInitials,
  clientLabel,
  diffRows,
  EMPTY_VALUE,
  entityLabelKey,
  fieldLabel,
  formatAuditTimestamp,
  formatValue,
  shortId,
  summarizeChange,
} from "../model";

/**
 * Pure helpers of the audit screen. The two rules worth locking: a `null` in
 * the ledger never renders as the word "null", and the diff is the union of
 * both sides — a key that only exists on one side is exactly the change the
 * reader came for.
 */

describe("formatValue", () => {
  it("renders an absent value as a dash, never as the word null", () => {
    expect(formatValue(null)).toBe(EMPTY_VALUE);
    expect(formatValue(undefined)).toBe(EMPTY_VALUE);
    expect(formatValue("")).toBe(EMPTY_VALUE);
  });

  it("renders primitives and objects", () => {
    expect(formatValue(290000)).toBe("290000");
    expect(formatValue(false)).toBe("false");
    expect(formatValue("archived")).toBe("archived");
    expect(formatValue({ sku: "AT-WHT-M" })).toBe('{"sku":"AT-WHT-M"}');
  });

  it("renders a value that cannot be serialised as a dash", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    expect(formatValue(circular)).toBe(EMPTY_VALUE);
  });
});

describe("diffRows", () => {
  it("shows the union of both sides and marks what changed", () => {
    const rows = diffRows(
      { price: 250000, status: "active" },
      { price: 290000, stock: 5 },
    );

    expect(rows.map((row) => row.key)).toEqual(["price", "status", "stock"]);
    expect(rows[0]).toEqual({
      key: "price",
      before: "250000",
      after: "290000",
      changed: true,
    });
    // A key that disappeared keeps its row, with a dash on the new side.
    expect(rows[1]).toMatchObject({ before: "active", after: EMPTY_VALUE });
    expect(rows[2]).toMatchObject({ before: EMPTY_VALUE, after: "5" });
  });

  it("treats a missing side as empty rather than throwing", () => {
    expect(diffRows(null, { price: 1 })).toEqual([
      { key: "price", before: EMPTY_VALUE, after: "1", changed: true },
    ]);
    expect(diffRows(null, null)).toEqual([]);
  });

  it("does not mark an unchanged value", () => {
    expect(diffRows({ price: 1 }, { price: 1 })[0]?.changed).toBe(false);
  });
});

describe("summarizeChange", () => {
  it("lists only the keys that changed, capped for a one-line row", () => {
    const summary = summarizeChange(
      {
        oldValues: { price: 250000, status: "active", title: "Cũ" },
        newValues: { price: 290000, status: "active", title: "Mới" },
      },
      1,
    );

    expect(summary).toEqual(["price: 250000 → 290000"]);
  });

  it("returns nothing when the payload has no diff", () => {
    expect(summarizeChange({ oldValues: null, newValues: null })).toEqual([]);
  });
});

describe("labels and tones", () => {
  it("maps an action to a flat i18n key", () => {
    // The dictionaries are flattened on dots, so a key containing one would
    // nest a level nobody declared.
    expect(actionLabelKey("product.update_price")).toBe(
      "audit.action.product_update_price",
    );
    expect(entityLabelKey("inventory_level")).toBe(
      "audit.entity.inventory_level",
    );
  });

  it("tones known actions and keeps an unknown one neutral", () => {
    expect(actionTone("order.cancel")).toContain("destructive");
    expect(actionTone("order.fulfill")).toContain("success");
    expect(actionTone("staff.change_role")).toBe(actionTone("unknown.action"));
  });

  it("reads a snake_case field as words", () => {
    expect(fieldLabel("financial_status")).toBe("financial status");
  });
});

describe("actorInitials", () => {
  it("takes the first letters of the first and last name", () => {
    expect(actorInitials("Nguyễn Văn An")).toBe("NA");
    expect(actorInitials("alice")).toBe("A");
    expect(actorInitials("   ")).toBe("?");
  });
});

describe("clientLabel", () => {
  const chromeMac =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

  it("reads the browser and platform out of the user agent", () => {
    expect(clientLabel("113.161.45.12", chromeMac)).toBe(
      "113.161.45.12 • Chrome/macOS",
    );
  });

  it("does not mistake Chrome for Safari", () => {
    expect(clientLabel("1.1.1.1", chromeMac)).not.toContain("Safari");
  });

  it("degrades to the address, then to a dash", () => {
    expect(clientLabel("1.1.1.1", null)).toBe("1.1.1.1");
    expect(clientLabel(null, null)).toBe(EMPTY_VALUE);
  });
});

describe("formatAuditTimestamp", () => {
  it("renders the date to the second in the operator's locale", () => {
    expect(formatAuditTimestamp("2026-11-05T03:45:12.000Z", "vi")).toMatch(
      /^\d{2}:\d{2}:\d{2} \d{2}\/\d{2}\/\d{4}$/,
    );
    expect(formatAuditTimestamp("2026-11-05T03:45:12.000Z", "en")).toContain(
      "2026",
    );
  });

  it("renders an unparsable timestamp as a dash", () => {
    expect(formatAuditTimestamp("not-a-date", "vi")).toBe(EMPTY_VALUE);
  });
});

describe("shortId", () => {
  it("shortens a uuid and dashes an absent one", () => {
    expect(shortId("0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0")).toBe("0b1c2d3e");
    expect(shortId(null)).toBe(EMPTY_VALUE);
  });
});
