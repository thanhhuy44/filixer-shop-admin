import { afterEach, describe, expect, it, vi } from "vitest";

import { readStaffStubRole } from "../staff-stub";

/**
 * The stub must never be an accident: unset flag, empty flag and any role other
 * than `owner` all leave the real guard in charge. The production half of the
 * gate (`import.meta.env.DEV === false`) cannot be exercised here because Vitest
 * runs in dev mode; it is proven by building with `VITE_STAFF_STUB=owner` and
 * grepping `.output/public` for the stub markers.
 */

describe("readStaffStubRole", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is off when the flag is unset", () => {
    expect(readStaffStubRole()).toBeNull();
  });

  it("is off when the flag is set to an empty string", () => {
    vi.stubEnv("VITE_STAFF_STUB", "");

    expect(readStaffStubRole()).toBeNull();
  });

  it("resolves to owner when the flag is exactly owner", () => {
    vi.stubEnv("VITE_STAFF_STUB", "owner");

    expect(readStaffStubRole()).toBe("owner");
  });

  it("stays off when DEV is false, even with the flag set (production build)", () => {
    vi.stubEnv("VITE_STAFF_STUB", "owner");
    vi.stubEnv("DEV", false);

    expect(readStaffStubRole()).toBeNull();
  });

  it("ignores any other value, including case variants", () => {
    for (const value of ["manager", "true", "1", "OWNER", " owner"]) {
      vi.stubEnv("VITE_STAFF_STUB", value);

      expect(readStaffStubRole(), `value ${JSON.stringify(value)}`).toBeNull();
    }
  });
});
