import { describe, expect, it } from "vitest";

import { orpc } from "@/orpc/client";

import {
  dashboardOpsSummaryQueryOptions,
  dashboardSummaryQueryOptions,
} from "../query";

/**
 * `query.ts` is the only place that builds a procedure input. The key is
 * compared against a key built from a hardcoded input, so a dropped or renamed
 * field breaks the test instead of silently forking the cache.
 */

describe("dashboard query factories", () => {
  it("sends only the period for a preset", () => {
    expect(
      dashboardSummaryQueryOptions({ period: "30d" }, true).queryKey,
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
        true,
      ).queryKey,
    ).toEqual(
      orpc.dashboard.summary.key({ type: "query", input: { period: "7d" } }),
    );
  });

  it("sends both ends of a custom range", () => {
    expect(
      dashboardSummaryQueryOptions(
        { period: "custom", from: "2026-11-01", to: "2026-11-05" },
        true,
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
      dashboardSummaryQueryOptions({ period: "7d" }, true).queryKey,
    ).not.toEqual(
      dashboardOpsSummaryQueryOptions({ period: "7d" }, true).queryKey,
    );
  });

  it("is disabled when the session may not call that procedure", () => {
    // The route enables exactly one of the two; a 403 is the wrong request, not
    // an error state to render.
    expect(dashboardSummaryQueryOptions({ period: "7d" }, false).enabled).toBe(
      false,
    );
    expect(
      dashboardOpsSummaryQueryOptions({ period: "7d" }, false).enabled,
    ).toBe(false);
    expect(
      dashboardOpsSummaryQueryOptions({ period: "7d" }, true).enabled,
    ).toBe(true);
  });

  it("does not retry a 403", () => {
    expect(dashboardSummaryQueryOptions({ period: "7d" }, true).retry).toBe(
      false,
    );
    expect(dashboardOpsSummaryQueryOptions({ period: "7d" }, true).retry).toBe(
      false,
    );
  });
});
