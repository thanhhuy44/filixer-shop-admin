import { describe, expect, it } from "vitest";

import {
  DISCOUNT_SEARCH_DEFAULTS,
  DISCOUNT_STATUSES,
  DISCOUNT_TYPES,
  discountSearchFrom,
  discountSearchSchema,
} from "../schema";

describe("discount search contract", () => {
  it("resolves an empty URL to the defaults stripSearchParams needs", () => {
    // The schema and the exported defaults must not drift: if they do, every
    // shared link carries `?page=1&pageSize=50` again.
    expect(discountSearchSchema.parse({})).toEqual(DISCOUNT_SEARCH_DEFAULTS);
  });

  it("keeps a hand-crafted URL from breaking navigation", () => {
    expect(
      discountSearchFrom({ page: "-3", pageSize: "999", type: "nope" }),
    ).toEqual(DISCOUNT_SEARCH_DEFAULTS);
  });

  it("coerces the string params a router hands over", () => {
    expect(discountSearchFrom({ page: "2", pageSize: "20" })).toMatchObject({
      page: 2,
      pageSize: 20,
    });
  });

  it("accepts every enum value the procedure accepts, plus the empty filter", () => {
    for (const type of DISCOUNT_TYPES) {
      expect(discountSearchFrom({ type }).type).toBe(type);
    }
    for (const status of DISCOUNT_STATUSES) {
      expect(discountSearchFrom({ status }).status).toBe(status);
    }
    expect(discountSearchFrom({ type: "", status: "" })).toMatchObject({
      type: "",
      status: "",
    });
  });
});
