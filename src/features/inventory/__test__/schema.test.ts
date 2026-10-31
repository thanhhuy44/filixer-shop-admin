import { describe, expect, it } from "vitest";

import { INVENTORY_SEARCH_DEFAULTS, inventorySearchFrom } from "../schema";

describe("inventorySearchFrom", () => {
  it("defaults an empty URL to the unfiltered first page", () => {
    expect(inventorySearchFrom({})).toEqual({
      q: "",
      stockStatus: "all",
      page: 1,
      pageSize: 20,
    });
  });

  it("keeps the stripped defaults in step with the schema defaults", () => {
    const parsed = inventorySearchFrom({});

    // `stripSearchParams` compares against these values, so a default changed
    // in one place and not the other leaves `?page=1` - or a stale filter - in
    // every link the team shares.
    expect(INVENTORY_SEARCH_DEFAULTS).toEqual({
      q: parsed.q,
      stockStatus: parsed.stockStatus,
      page: parsed.page,
      pageSize: parsed.pageSize,
    });
  });

  it("coerces the numeric params, which arrive as strings from the URL", () => {
    const search = inventorySearchFrom({ page: "2", pageSize: "50" });

    expect(search.page).toBe(2);
    expect(search.pageSize).toBe(50);
  });

  it("keeps a valid filter set", () => {
    const search = inventorySearchFrom({
      q: "hoodie",
      locationId: "3f1c2a4e-8b7d-4c1a-9f2e-5d6b7c8a9e10",
      stockStatus: "low",
    });

    expect(search.q).toBe("hoodie");
    expect(search.locationId).toBe("3f1c2a4e-8b7d-4c1a-9f2e-5d6b7c8a9e10");
    expect(search.stockStatus).toBe("low");
  });

  it("degrades junk to defaults instead of breaking navigation", () => {
    const search = inventorySearchFrom({
      q: 42,
      locationId: "not-a-uuid",
      stockStatus: "zzz",
      page: "-1",
      pageSize: "999",
    });

    expect(search.q).toBe("");
    expect(search.locationId).toBeUndefined();
    expect(search.stockStatus).toBe("all");
    expect(search.page).toBe(1);
    expect(search.pageSize).toBe(20);
  });
});
