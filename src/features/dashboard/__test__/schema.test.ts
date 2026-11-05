import { describe, expect, it } from "vitest";

import { dashboardSearchSchema } from "@/orpc/schema/dashboard";

import {
  DASHBOARD_PERIOD_KEYS,
  DASHBOARD_PERIODS,
  dashboardSearchFrom,
} from "../schema";

/**
 * The URL contract is the server's. These tests pin the two things the route
 * relies on: a valid URL survives as-is, and an invalid one degrades to the
 * default preset instead of throwing a router error.
 */

describe("dashboardSearchFrom", () => {
  it("falls back to the default preset for an empty URL", () => {
    expect(dashboardSearchFrom({})).toEqual({ period: "7d" });
  });

  it("keeps both ends of a custom range", () => {
    expect(
      dashboardSearchFrom({
        period: "custom",
        from: "2026-11-01",
        to: "2026-11-05",
      }),
    ).toEqual({ period: "custom", from: "2026-11-01", to: "2026-11-05" });
  });

  it("drops from/to for a preset, so one window cannot become two cache keys", () => {
    expect(
      dashboardSearchFrom({
        period: "30d",
        from: "2026-01-01",
        to: "2026-02-01",
      }),
    ).toEqual({ period: "30d" });
  });

  it("falls back to the default when custom is missing one end", () => {
    expect(
      dashboardSearchFrom({ period: "custom", from: "2026-11-01" }),
    ).toEqual({ period: "7d" });
    expect(dashboardSearchFrom({ period: "custom", to: "2026-11-01" })).toEqual(
      {
        period: "7d",
      },
    );
  });

  it("falls back when the range is inverted", () => {
    expect(
      dashboardSearchFrom({
        period: "custom",
        from: "2026-11-05",
        to: "2026-11-01",
      }),
    ).toEqual({ period: "7d" });
  });

  it("accepts exactly 366 days and refuses 367", () => {
    expect(
      dashboardSearchFrom({
        period: "custom",
        from: "2026-01-01",
        to: "2027-01-02",
      }),
    ).toEqual({ period: "custom", from: "2026-01-01", to: "2027-01-02" });

    expect(
      dashboardSearchFrom({
        period: "custom",
        from: "2026-01-01",
        to: "2027-01-03",
      }),
    ).toEqual({ period: "7d" });
  });

  it("rejects a malformed date instead of passing it to the procedure", () => {
    expect(
      dashboardSearchFrom({
        period: "custom",
        from: "01/11/2026",
        to: "2026-11-05",
      }),
    ).toEqual({ period: "7d" });
  });

  it("rejects an unknown period", () => {
    expect(dashboardSearchFrom({ period: "90d" })).toEqual({ period: "7d" });
  });

  it("agrees with the contract about the default window", () => {
    // The mirror test: if the server's default moves, this fails rather than
    // leaving the client pinned to a stale literal.
    expect(dashboardSearchSchema.parse({}).period).toBe("7d");
  });

  it("has a label key for every period the contract accepts", () => {
    for (const period of DASHBOARD_PERIODS) {
      expect(DASHBOARD_PERIOD_KEYS[period]).toBe(`dashboard.period.${period}`);

      // Every preset the filter renders must be one the contract parses, or the
      // button would navigate to a URL `validateSearch` immediately rewrites.
      const parsed = dashboardSearchSchema.safeParse({
        period,
        from: "2026-11-01",
        to: "2026-11-05",
      });
      expect(parsed.success).toBe(true);
    }
  });
});
