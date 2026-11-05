import { describe, expect, it } from "vitest";

import { orpc } from "@/orpc/client";
import { STAFF_ROLES } from "@/orpc/rbac";

import { dashboardQueryFlags } from "../model";
import {
  dashboardOpsSummaryQueryOptions,
  dashboardSummaryQueryOptions,
} from "../query";

/**
 * `query.ts` is the only place that builds a procedure input. The key is
 * compared against a key built from a hardcoded input, so a dropped or renamed
 * field breaks the test instead of silently forking the cache.
 */

const owner = dashboardQueryFlags("owner");

describe("dashboard query factories", () => {
  it("sends only the period for a preset", () => {
    expect(
      dashboardSummaryQueryOptions({ period: "30d" }, owner).queryKey,
    ).toEqual(
      orpc.dashboard.summary.key({ type: "query", input: { period: "30d" } }),
    );
  });

  it("ignores a stale from/to left on a preset URL", () => {
    // `?period=7d&from=…&to=…` is a URL the user can still reach by hand; the
    // window must not depend on whether those leftovers are present.
    expect(
      dashboardSummaryQueryOptions(
        { period: "7d", from: "2026-01-01", to: "2026-02-01" },
        owner,
      ).queryKey,
    ).toEqual(
      orpc.dashboard.summary.key({ type: "query", input: { period: "7d" } }),
    );
  });

  it("sends both ends of a custom range", () => {
    expect(
      dashboardSummaryQueryOptions(
        { period: "custom", from: "2026-11-01", to: "2026-11-05" },
        owner,
      ).queryKey,
    ).toEqual(
      orpc.dashboard.summary.key({
        type: "query",
        input: { period: "custom", from: "2026-11-01", to: "2026-11-05" },
      }),
    );
  });

  it("keeps the two procedures on separate cache keys", () => {
    expect(
      dashboardSummaryQueryOptions({ period: "7d" }, owner).queryKey,
    ).not.toEqual(
      dashboardOpsSummaryQueryOptions({ period: "7d" }, owner).queryKey,
    );
  });

  it("reads its own flag out of the shared pair", () => {
    // Both factories are called with the same object in the route, so a call
    // site has no bare boolean to hand to the wrong procedure.
    const ops = dashboardQueryFlags("fulfillment");

    expect(dashboardSummaryQueryOptions({ period: "7d" }, ops).enabled).toBe(
      false,
    );
    expect(dashboardOpsSummaryQueryOptions({ period: "7d" }, ops).enabled).toBe(
      true,
    );

    expect(dashboardSummaryQueryOptions({ period: "7d" }, owner).enabled).toBe(
      true,
    );
    expect(
      dashboardOpsSummaryQueryOptions({ period: "7d" }, owner).enabled,
    ).toBe(false);
  });

  it("enables exactly one procedure for every role through the same pair", () => {
    // The closest a pure test can get to the route wiring: one pair in, exactly
    // one enabled query out, for all four roles.
    for (const role of STAFF_ROLES) {
      const flags = dashboardQueryFlags(role);
      const enabled = [
        dashboardSummaryQueryOptions({ period: "7d" }, flags).enabled,
        dashboardOpsSummaryQueryOptions({ period: "7d" }, flags).enabled,
      ].filter(Boolean);

      expect(enabled).toHaveLength(1);
    }
  });

  it("does not retry a 403", () => {
    expect(dashboardSummaryQueryOptions({ period: "7d" }, owner).retry).toBe(
      false,
    );
    expect(dashboardOpsSummaryQueryOptions({ period: "7d" }, owner).retry).toBe(
      false,
    );
  });
});
