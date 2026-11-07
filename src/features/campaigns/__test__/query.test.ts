import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { orpc } from "@/orpc/client";
import { ListCampaignsInputSchema } from "@/orpc/schema/campaign";

import {
  campaignBannersKey,
  campaignBannersQueryOptions,
  campaignGetQueryOptions,
  CAMPAIGNS_PAGE_SIZE,
  campaignsListQueryOptions,
  createBannerMutationOptions,
  createCampaignMutationOptions,
  deleteBannerMutationOptions,
  deleteCampaignMutationOptions,
  invalidateBanners,
  invalidateCampaigns,
  reorderBannersMutationOptions,
  toggleBannerActiveMutationOptions,
  updateBannerMutationOptions,
  updateCampaignMutationOptions,
} from "../query";
import { CAMPAIGN_SEARCH_DEFAULTS } from "../schema";
import type { CampaignSearch } from "../schema";

/**
 * `docs/feature-structure.md`: `query.ts` is the only place that builds a
 * procedure input, because oRPC derives the query key from the input — a caller
 * that rebuilt the input by hand would read a cache entry nobody writes.
 *
 * The key is compared against a key built from a hardcoded input, so a dropped
 * or renamed filter breaks the test instead of silently forking the cache.
 */

const search = (overrides: Partial<CampaignSearch> = {}): CampaignSearch => ({
  ...CAMPAIGN_SEARCH_DEFAULTS,
  ...overrides,
});

describe("campaigns query factories", () => {
  it("builds the default list input in one place and the key follows it", () => {
    // The page size is pinned once, on its own line, so changing it on purpose
    // is a deliberate one-line decision — while the key below is compared
    // through the constant, so a renamed or dropped filter still breaks here.
    expect(CAMPAIGNS_PAGE_SIZE).toBe(20);

    expect(campaignsListQueryOptions(search()).queryKey).toEqual(
      orpc.campaigns.list.key({
        type: "query",
        input: { page: 1, limit: CAMPAIGNS_PAGE_SIZE },
      }),
    );
  });

  it("lets the contract own the filter defaults, not the client", () => {
    // The URL defaults are the client's mirror of the server's defaults. If the
    // contract moves one of them, this fails — which is the signal to stop
    // omitting that field in `listInput` (otherwise the UI would keep sending
    // the old value and nothing would break loudly).
    const parsed = ListCampaignsInputSchema.parse({});

    expect(CAMPAIGN_SEARCH_DEFAULTS.status).toBe(parsed.status);
    expect(CAMPAIGN_SEARCH_DEFAULTS.sortBy).toBe(parsed.sortBy);
    expect(parsed).toEqual({
      page: 1,
      limit: 20,
      status: "all",
      sortBy: "created_at",
      sortOrder: "desc",
    });
  });

  it("adds only the filters the user actually narrowed by", () => {
    expect(
      campaignsListQueryOptions(search({ q: "mid-autumn" })).queryKey,
    ).toEqual(
      orpc.campaigns.list.key({
        type: "query",
        input: { page: 1, limit: CAMPAIGNS_PAGE_SIZE, q: "mid-autumn" },
      }),
    );

    expect(
      campaignsListQueryOptions(search({ status: "active" })).queryKey,
    ).toEqual(
      orpc.campaigns.list.key({
        type: "query",
        input: { page: 1, limit: CAMPAIGNS_PAGE_SIZE, status: "active" },
      }),
    );

    expect(
      campaignsListQueryOptions(search({ sortBy: "revenue_generated" }))
        .queryKey,
    ).toEqual(
      orpc.campaigns.list.key({
        type: "query",
        input: {
          page: 1,
          limit: CAMPAIGNS_PAGE_SIZE,
          sortBy: "revenue_generated",
        },
      }),
    );
  });

  it("gives each filter combination its own cache entry", () => {
    const keys = new Set(
      [
        search(),
        search({ q: "flash" }),
        search({ status: "draft" }),
        search({ sortBy: "budget" }),
      ].map((value) =>
        JSON.stringify(campaignsListQueryOptions(value).queryKey),
      ),
    );

    expect(keys.size).toBe(4);
  });

  it("does not retry, so a 403 reaches the user instead of three silent attempts", () => {
    expect(campaignsListQueryOptions(search()).retry).toBe(false);
    expect(campaignBannersQueryOptions(search()).retry).toBe(false);
  });

  it("returns the same key twice, so a prefetch and a render share one entry", () => {
    expect(campaignsListQueryOptions(search()).queryKey).toEqual(
      campaignsListQueryOptions(search()).queryKey,
    );
    expect(campaignBannersQueryOptions(search()).queryKey).toEqual(
      campaignBannersQueryOptions(search()).queryKey,
    );
  });

  it("asks for every banner in one request, with no placement filter", () => {
    expect(campaignBannersQueryOptions(search()).queryKey).toEqual(
      orpc.campaigns.listBanners.key({ type: "query", input: {} }),
    );
  });

  it("loads banners only while the Banners tab is open", () => {
    expect(
      campaignBannersQueryOptions(search({ tab: "campaigns" })).enabled,
    ).toBe(false);
    expect(
      campaignBannersQueryOptions(search({ tab: "banners" })).enabled,
    ).toBe(true);
  });

  it("invalidates the campaigns prefix, which covers filtered and default entries", () => {
    const queryClient = new QueryClient();
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    invalidateCampaigns(queryClient);

    expect(spy).toHaveBeenCalledWith({
      queryKey: orpc.campaigns.list.key(),
    });
  });

  it("invalidates the banner prefix on its own", () => {
    const queryClient = new QueryClient();
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    invalidateBanners(queryClient);

    expect(spy).toHaveBeenCalledWith({
      queryKey: orpc.campaigns.listBanners.key(),
    });
  });

  it("wires the delete factories to the two lists each one changes", () => {
    // A campaign delete changes the banners too (campaign_id becomes null), so
    // refreshing only the campaigns table would leave orphans missing.
    const queryClient = new QueryClient();
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    deleteCampaignMutationOptions(queryClient).onSuccess();
    expect(spy.mock.calls.map(([arg]) => arg?.queryKey)).toEqual([
      orpc.campaigns.list.key(),
      orpc.campaigns.listBanners.key(),
    ]);

    spy.mockClear();
    deleteBannerMutationOptions(queryClient).onSuccess();
    reorderBannersMutationOptions(queryClient).onSuccess();
    expect(spy.mock.calls.map(([arg]) => arg?.queryKey)).toEqual([
      orpc.campaigns.listBanners.key(),
      orpc.campaigns.listBanners.key(),
    ]);
  });

  it("does not fetch a campaign detail until a dialog targets one", () => {
    expect(campaignGetQueryOptions(null).enabled).toBe(false);

    const id = "c1000000-0000-4000-8000-000000000001";

    expect(campaignGetQueryOptions(id).enabled).toBe(true);
    expect(campaignGetQueryOptions(id).queryKey).toEqual(
      orpc.campaigns.get.key({ type: "query", input: { id } }),
    );
  });

  it("refreshes the detail entry as well as the list after an update", () => {
    // Without the detail invalidation, reopening the dialog shows the values
    // from before the save.
    const queryClient = new QueryClient();
    const spy = vi.spyOn(queryClient, "invalidateQueries");
    const id = "c1000000-0000-4000-8000-000000000001";

    updateCampaignMutationOptions(queryClient).onSuccess(undefined, {
      id,
      title: "Flash sale",
    });

    expect(spy.mock.calls.map(([arg]) => arg?.queryKey)).toEqual([
      orpc.campaigns.list.key(),
      orpc.campaigns.get.key({ type: "query", input: { id } }),
    ]);
  });

  it("refreshes the list after a create, and the banners after banner writes", () => {
    const queryClient = new QueryClient();
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    createCampaignMutationOptions(queryClient).onSuccess();
    expect(spy.mock.calls.map(([arg]) => arg?.queryKey)).toEqual([
      orpc.campaigns.list.key(),
    ]);

    spy.mockClear();
    createBannerMutationOptions(queryClient).onSuccess();
    updateBannerMutationOptions(queryClient).onSuccess();
    expect(spy.mock.calls.map(([arg]) => arg?.queryKey)).toEqual([
      orpc.campaigns.listBanners.key(),
      orpc.campaigns.listBanners.key(),
    ]);
  });

  it("flips the banner switch immediately and puts it back on error", async () => {
    // The switch must never leave the screen saying "off" while the storefront
    // still shows the banner, so the patch is reverted when the request fails.
    const queryClient = new QueryClient();
    const id = "b1000000-0000-4000-8000-000000000001";

    queryClient.setQueryData(campaignBannersKey(), {
      items: [
        {
          id,
          campaignId: null,
          title: "Hero",
          desktopImageUrl: "https://cdn.example.com/hero.webp",
          mobileImageUrl: null,
          targetUrl: "/x",
          placement: "home_hero",
          position: 0,
          isActive: true,
          startsAt: null,
          endsAt: null,
          createdAt: "2026-11-01T00:00:00.000Z",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
      ],
    });

    const options = toggleBannerActiveMutationOptions(queryClient);
    const context = await options.onMutate({ id, isActive: false });

    expect(
      queryClient.getQueryData<{ items: { isActive: boolean }[] }>(
        campaignBannersKey(),
      )?.items[0]?.isActive,
    ).toBe(false);

    options.onError(new Error("boom"), { id, isActive: false }, context);

    expect(
      queryClient.getQueryData<{ items: { isActive: boolean }[] }>(
        campaignBannersKey(),
      )?.items[0]?.isActive,
    ).toBe(true);
  });
});
