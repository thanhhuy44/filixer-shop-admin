import { describe, expect, it } from "vitest";

import { isAuthRequiredError, mapSignInErrorKey } from "../model";

describe("isAuthRequiredError", () => {
  it("treats an oRPC UNAUTHORIZED code as a missing session", () => {
    expect(isAuthRequiredError({ code: "UNAUTHORIZED" })).toBe(true);
  });

  it("treats an HTTP 401 as a missing session", () => {
    expect(isAuthRequiredError({ status: 401 })).toBe(true);
  });

  it("does not treat a backend failure as a missing session", () => {
    expect(
      isAuthRequiredError({ code: "INTERNAL_SERVER_ERROR", status: 500 }),
    ).toBe(false);
  });

  it("survives non-object errors (thrown strings, null)", () => {
    expect(isAuthRequiredError(null)).toBe(false);
    expect(isAuthRequiredError(undefined)).toBe(false);
    expect(isAuthRequiredError("boom")).toBe(false);
    expect(isAuthRequiredError(new Error("network"))).toBe(false);
  });
});

describe("mapSignInErrorKey", () => {
  it("maps wrong credentials to the credential copy", () => {
    expect(
      mapSignInErrorKey({
        code: "INVALID_EMAIL_OR_PASSWORD",
        status: 401,
      }),
    ).toBe("auth.error_invalid");
  });

  it("maps a 401 without a code to the credential copy", () => {
    expect(mapSignInErrorKey({ status: 401 })).toBe("auth.error_invalid");
  });

  it("maps a failing backend to the connection copy", () => {
    expect(mapSignInErrorKey({ status: 500 })).toBe("auth.error_unreachable");
    expect(mapSignInErrorKey({ status: 503 })).toBe("auth.error_unreachable");
  });

  it("falls back to the generic copy for anything else", () => {
    expect(mapSignInErrorKey({ status: 422, code: "UNKNOWN" })).toBe(
      "auth.error_generic",
    );
  });
});
