import { describe, expect, it } from "vitest";

import {
  customerErrorKey,
  formatSpent,
  fullNameOf,
  initialsOf,
  tagPreviewOf,
} from "../model";

describe("customer model", () => {
  it("joins the name parts and tolerates missing ones", () => {
    expect(fullNameOf({ firstName: "An", lastName: "Nguyễn" })).toBe(
      "An Nguyễn",
    );
    expect(fullNameOf({ firstName: "An", lastName: null })).toBe("An");
    expect(fullNameOf({ firstName: null, lastName: null })).toBe("");
    expect(fullNameOf({ firstName: "  ", lastName: "" })).toBe("");
  });

  it("builds avatar initials from the first and last word", () => {
    expect(initialsOf("Nguyễn Văn An")).toBe("NA");
    expect(initialsOf("An")).toBe("A");
    // Never an empty circle.
    expect(initialsOf("")).toBe("?");
  });

  it("shows two tags and counts the rest", () => {
    expect(tagPreviewOf(["VIP"])).toEqual({ visible: ["VIP"], hidden: 0 });
    expect(tagPreviewOf(["VIP", "Sỉ", "Thân thiết"])).toEqual({
      visible: ["VIP", "Sỉ"],
      hidden: 1,
    });
    expect(tagPreviewOf([])).toEqual({ visible: [], hidden: 0 });
  });

  it("formats the spent column, including the MVP zero", () => {
    // totalSpent is the contract's numeric string; "0.00" is the real MVP value.
    expect(formatSpent("0.00", "vi")).toBe("0 ₫");
    expect(formatSpent("1250000.00", "vi")).toBe("1.250.000 ₫");
    expect(formatSpent("not-a-number", "vi")).toBe("0 ₫");
  });

  it("names the refusal instead of showing one generic sentence", () => {
    // oRPC puts the status in `code` and a handler's own discriminator in
    // `data.code`; both shapes reach the screen.
    expect(customerErrorKey({ code: "NOT_FOUND" })).toBe(
      "customers.error_not_found",
    );
    expect(customerErrorKey({ data: { code: "FORBIDDEN" } })).toBe(
      "customers.error_forbidden",
    );
    expect(customerErrorKey({ code: "BAD_REQUEST" })).toBe(
      "customers.error_generic",
    );
    expect(customerErrorKey(new Error("boom"))).toBe("customers.error_generic");
    expect(customerErrorKey(null)).toBe("customers.error_generic");
  });
});
