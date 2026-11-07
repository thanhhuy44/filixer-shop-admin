import { describe, expect, it } from "vitest";

import { CUSTOMER_SEARCH_DEFAULTS, customerSearchFrom } from "../schema";

describe("customerSearchFrom", () => {
  it("defaults an empty URL to the unfiltered first page", () => {
    expect(customerSearchFrom({})).toEqual({
      q: "",
      tag: "",
      page: 1,
      pageSize: 50,
    });
  });

  it("keeps the stripped defaults in step with the schema defaults", () => {
    // `stripSearchParams` compares against these values; a default changed in
    // one place and not the other leaves `?page=1` in every shared link.
    expect(CUSTOMER_SEARCH_DEFAULTS).toEqual(customerSearchFrom({}));
  });

  it("coerces the numeric params, which arrive as strings", () => {
    const search = customerSearchFrom({ page: "3", pageSize: "50" });

    expect(search.page).toBe(3);
    expect(search.pageSize).toBe(50);
  });

  it("degrades junk to defaults instead of breaking navigation", () => {
    const search = customerSearchFrom({
      q: 42,
      tag: ["a", "b"],
      page: "-1",
      pageSize: "999",
    });

    expect(search.q).toBe("");
    expect(search.tag).toBe("");
    expect(search.page).toBe(1);
    expect(search.pageSize).toBe(50);
  });
});
