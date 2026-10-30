import { describe, expect, it } from "vitest";

import type { Collection } from "../model";
import {
  countByStatus,
  countByType,
  filterCollections,
  formatUpdatedAt,
  isSlug,
  matchesCollection,
  slugify,
  STATUS_TONE,
  statusOf,
  TYPE_TONE,
} from "../model";

const COLLECTION: Collection = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Áo thun mùa hè",
  slug: "ao-thun-mua-he",
  type: "manual",
  isPublished: true,
  productCount: 24,
  updatedAt: "2026-10-29T10:00:00.000Z",
};

const SMART: Collection = {
  ...COLLECTION,
  id: "22222222-2222-4222-8222-222222222222",
  title: "Hàng mới về",
  slug: "hang-moi-ve",
  type: "smart",
  isPublished: false,
  productCount: 3,
};

describe("collection tones", () => {
  it("uses semantic tokens only, never raw palette classes", () => {
    const classes = [
      ...Object.values(TYPE_TONE),
      ...Object.values(STATUS_TONE),
    ];

    for (const className of classes) {
      expect(className).not.toMatch(
        /(?:indigo|emerald|slate|violet|zinc|gray|red|green)-/,
      );
    }
  });

  it("gives smart and manual collections different tones", () => {
    expect(TYPE_TONE.smart).toContain("accent");
    expect(TYPE_TONE.manual).toContain("muted");
  });

  it("derives the status from isPublished", () => {
    expect(statusOf(COLLECTION)).toBe("published");
    expect(statusOf(SMART)).toBe("draft");
  });
});

describe("matchesCollection", () => {
  it("matches on title and slug, case-insensitively", () => {
    const filters = { query: "ÁO THUN", type: "all", status: "all" } as const;

    expect(matchesCollection(COLLECTION, filters)).toBe(true);
    expect(matchesCollection(SMART, filters)).toBe(false);
    expect(matchesCollection(SMART, { ...filters, query: "hang-moi" })).toBe(
      true,
    );
  });

  it("filters by type and by published state", () => {
    expect(
      matchesCollection(SMART, { query: "", type: "smart", status: "all" }),
    ).toBe(true);
    expect(
      matchesCollection(SMART, { query: "", type: "manual", status: "all" }),
    ).toBe(false);
    expect(
      matchesCollection(SMART, { query: "", type: "all", status: "draft" }),
    ).toBe(true);
    expect(
      matchesCollection(COLLECTION, {
        query: "",
        type: "all",
        status: "draft",
      }),
    ).toBe(false);
  });

  it("treats a blank query as no filter", () => {
    expect(
      matchesCollection(COLLECTION, {
        query: "   ",
        type: "all",
        status: "all",
      }),
    ).toBe(true);
  });
});

describe("filterCollections and counts", () => {
  const all = [COLLECTION, SMART];

  it("returns the rows that pass every filter", () => {
    expect(
      filterCollections(all, { query: "", type: "all", status: "published" }),
    ).toEqual([COLLECTION]);
  });

  it("counts by type over the unfiltered set", () => {
    expect(countByType(all)).toEqual({ all: 2, manual: 1, smart: 1 });
  });

  it("counts by published state", () => {
    expect(countByStatus(all)).toEqual({ all: 2, published: 1, draft: 1 });
  });
});

describe("slug helpers", () => {
  it("strips Vietnamese diacritics, including đ", () => {
    expect(slugify("Áo thun đỏ")).toBe("ao-thun-do");
    expect(slugify("Đồ mùa đông")).toBe("do-mua-dong");
  });

  it("collapses separators and trims edges", () => {
    expect(slugify("  Hàng   mới -- về  ")).toBe("hang-moi-ve");
  });

  it("validates the pattern the editor enforces", () => {
    expect(isSlug("ao-thun-do")).toBe(true);
    expect(isSlug("ao--thun")).toBe(false);
    expect(isSlug("Ao-Thun")).toBe(false);
    expect(isSlug("-ao-thun")).toBe(false);
  });
});

describe("formatUpdatedAt", () => {
  it("formats in the store timezone, not the machine one", () => {
    expect(formatUpdatedAt("2026-10-29T10:00:00.000Z")).toBe(
      "17:00 29/10/2026",
    );
  });

  it("formats in the UI locale, not only Vietnamese", () => {
    expect(formatUpdatedAt("2026-10-29T10:00:00.000Z", "en")).toBe(
      "29/10/2026, 17:00",
    );
    expect(formatUpdatedAt("2026-10-29T10:00:00.000Z", "vi")).toBe(
      "17:00 29/10/2026",
    );
  });

  it("shows a dash for an unparseable timestamp", () => {
    expect(formatUpdatedAt("not-a-date")).toBe("—");
    expect(formatUpdatedAt("not-a-date", "en")).toBe("—");
  });
});
