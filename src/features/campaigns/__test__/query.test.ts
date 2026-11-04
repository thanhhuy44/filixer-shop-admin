import { describe, expect, it } from "vitest";

import { orpc } from "@/orpc/client";

import {
  campaignBannersQueryOptions,
  CAMPAIGNS_PAGE_SIZE,
  campaignsListQueryOptions,
} from "../query";

/**
 * `docs/feature-structure.md`: `query.ts` is the only place that builds a
 * procedure input, because oRPC derives the query key from the input — a caller
 * that rebuilt the input by hand would read a cache entry nobody writes.
 *
 * These tests pin the key to a hardcoded input. If someone changes the factory
 * (drops `page`, bumps `limit`, renames a filter) the expectation below stops
 * matching the factory's key, which is exactly the drift the rule targets.
 */
describe("campaigns query factories", () => {
  it("builds the list input in one place and the key follows it", () => {
    // The page size is pinned once, on its own line, so changing it on purpose
    // is a deliberate one-line decision — while the key below is compared
    // through the constant, so a renamed or dropped filter still breaks here.
    expect(CAMPAIGNS_PAGE_SIZE).toBe(20);

    const options = campaignsListQueryOptions();

    expect(options.queryKey).toEqual(
      orpc.campaigns.list.key({
        type: "query",
        input: { page: 1, limit: CAMPAIGNS_PAGE_SIZE },
      }),
    );
  });

  it("does not retry, so a 403 reaches the user instead of three silent attempts", () => {
    expect(campaignsListQueryOptions().retry).toBe(false);
    expect(campaignBannersQueryOptions().retry).toBe(false);
  });

  it("returns the same key twice, so a prefetch and a render share one entry", () => {
    expect(campaignsListQueryOptions().queryKey).toEqual(
      campaignsListQueryOptions().queryKey,
    );
    expect(campaignBannersQueryOptions().queryKey).toEqual(
      campaignBannersQueryOptions().queryKey,
    );
  });

  it("asks for every banner in one request, with no placement filter", () => {
    const options = campaignBannersQueryOptions();

    expect(options.queryKey).toEqual(
      orpc.campaigns.listBanners.key({ type: "query", input: {} }),
    );
  });
});
