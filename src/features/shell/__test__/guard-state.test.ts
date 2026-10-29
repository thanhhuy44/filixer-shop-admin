import { describe, expect, it } from "vitest";

import { resolveGuardState } from "../guard-state";

describe("resolveGuardState", () => {
  it("shows the skeleton while the session check runs", () => {
    expect(
      resolveGuardState({
        isPending: true,
        isError: false,
        error: null,
        hasData: false,
      }),
    ).toBe("pending");
  });

  it("sends a missing session to sign-in instead of the 403 card", () => {
    expect(
      resolveGuardState({
        isPending: false,
        isError: true,
        error: { code: "UNAUTHORIZED" },
        hasData: false,
      }),
    ).toBe("auth-required");
  });

  it("keeps a backend failure out of the auth and permission states", () => {
    expect(
      resolveGuardState({
        isPending: false,
        isError: true,
        error: { code: "INTERNAL_SERVER_ERROR", status: 500 },
        hasData: false,
      }),
    ).toBe("backend-error");
  });

  it("treats a resolved-but-empty session as unauthenticated", () => {
    expect(
      resolveGuardState({
        isPending: false,
        isError: false,
        error: null,
        hasData: false,
      }),
    ).toBe("auth-required");
  });

  it("is ready only with a session, so 403 can be decided by the role matrix", () => {
    expect(
      resolveGuardState({
        isPending: false,
        isError: false,
        error: null,
        hasData: true,
      }),
    ).toBe("ready");
  });
});
