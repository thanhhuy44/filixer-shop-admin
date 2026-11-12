import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { prefetchRouteQuery } from "@/lib/route-prefetch";

/**
 * `prefetchRouteQuery` is the one decision every route loader shares: prefetch,
 * but never let the failure escape. Both halves are pinned here because the
 * second one is invisible — a loader that throws replaces the screen's own
 * BackendErrorCard / ForbiddenCard with the router's error boundary.
 */

const queryClient = (): QueryClient =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe("prefetchRouteQuery", () => {
  it("resolves with the fetched data in the cache", async () => {
    const client = queryClient();
    const queryFn = vi.fn(async () => "row");

    await prefetchRouteQuery(client, { queryKey: ["rows"], queryFn });

    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(["rows"])).toBe("row");
  });

  it("swallows a failure so the route still renders its own error state", async () => {
    const client = queryClient();
    const queryFn = vi.fn(async () => {
      throw new Error("503");
    });

    // No rejection: the component's `useQuery` sees the cached error and draws
    // the same card it draws today after a client-side failure.
    await expect(
      prefetchRouteQuery(client, { queryKey: ["rows"], queryFn }),
    ).resolves.toBeUndefined();

    expect(client.getQueryState(["rows"])?.status).toBe("error");
  });

  it("does not refetch a fresh entry", async () => {
    const client = queryClient();
    const queryFn = vi.fn(async () => "row");
    const options = { queryKey: ["rows"], queryFn };

    await prefetchRouteQuery(client, options);
    await prefetchRouteQuery(client, options);

    expect(queryFn).toHaveBeenCalledTimes(1);
  });
});
