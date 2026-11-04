import type { QueryClient, QueryKey } from "@tanstack/react-query";

import { orpc } from "@/orpc/client";
import type {
  ListBannersOutput,
  UpdateBannerInput,
  UpdateCampaignInput,
} from "@/orpc/schema/campaign";

import type { CampaignSearch } from "./schema";

/**
 * Single source of truth for the campaigns screen queries.
 *
 * `docs/feature-structure.md` makes this file the only place that builds a
 * procedure input: oRPC derives the query key from the input, so a component
 * that rebuilt the same input by hand would be one field away from a cache
 * entry nobody reads. Callers pass the factory result straight to `useQuery`
 * and never see `orpc.campaigns.*`.
 */

/**
 * 20 matches the contract's `limit` default. TASK-9.3 adds the filters; they are
 * built here and nowhere else, straight from the URL contract.
 */
export const CAMPAIGNS_PAGE_SIZE = 20;

/**
 * Only values the user actually narrowed by are sent. The contract owns the
 * defaults (`status: "all"`, `sortBy: "created_at"`), so repeating them here
 * would mean a changed server default gets silently overridden by an old
 * literal — and it would split the cache between "default" and "explicitly the
 * default". `__test__/query.test.ts` pins the two default sets together so this
 * omission cannot rot: if the contract's default moves, that test fails.
 */
const listInput = (search: CampaignSearch) => ({
  page: 1,
  limit: CAMPAIGNS_PAGE_SIZE,
  ...(search.status === "all" ? {} : { status: search.status }),
  ...(search.sortBy === "created_at" ? {} : { sortBy: search.sortBy }),
  // An empty search box is not a filter: sending `q: ""` would both scan on
  // `ILIKE '%%'` and split the cache from the unfiltered entry.
  ...(search.q === "" ? {} : { q: search.q }),
});

export const campaignsListQueryOptions = (search: CampaignSearch) => ({
  ...orpc.campaigns.list.queryOptions({ input: listInput(search) }),
  // A 401/403 does not turn into a 200 on the third attempt, so the default
  // retries only delay the empty state the user ends up seeing.
  retry: false,
});

/**
 * The Banners tab reads every banner in one call and groups it client-side by
 * placement: the three placements are a fixed enum, so three requests would buy
 * nothing and the orphan group (`campaignId === null`) has no placement filter
 * of its own.
 *
 * `enabled` is passed in by the route so opening `/admin/campaigns` does not
 * fetch the banner list the user has not asked for — and, once the campaign
 * filters below are in use, does not refetch every banner on each keystroke.
 */
export const campaignBannersQueryOptions = (search: CampaignSearch) => ({
  ...orpc.campaigns.listBanners.queryOptions({ input: {} }),
  retry: false,
  enabled: search.tab === "banners",
});

/**
 * Cache invalidation lives here too, for the same reason the inputs do: a route
 * that invalidates by hand is one renamed key away from leaving stale rows on
 * screen, and the next mutation would copy the pattern.
 */
export const invalidateCampaigns = (queryClient: QueryClient): void => {
  void queryClient.invalidateQueries({ queryKey: orpc.campaigns.list.key() });
};

/**
 * Deleting a campaign also changes the banner list: `campaign_banners.campaign_id`
 * is `on delete set null`, so that campaign's banners reappear as orphans.
 */
export const invalidateBanners = (queryClient: QueryClient): void => {
  void queryClient.invalidateQueries({
    queryKey: orpc.campaigns.listBanners.key(),
  });
};

export const deleteCampaignMutationOptions = (queryClient: QueryClient) => ({
  ...orpc.campaigns.delete.mutationOptions(),
  onSuccess: () => {
    invalidateCampaigns(queryClient);
    invalidateBanners(queryClient);
  },
});

export const deleteBannerMutationOptions = (queryClient: QueryClient) => ({
  ...orpc.campaigns.deleteBanner.mutationOptions(),
  onSuccess: () => invalidateBanners(queryClient),
});

export const reorderBannersMutationOptions = (queryClient: QueryClient) => ({
  ...orpc.campaigns.reorderBanners.mutationOptions(),
  onSuccess: () => invalidateBanners(queryClient),
});

/**
 * Detail query for the edit dialog.
 *
 * `campaigns.list` deliberately does not carry `description` (free text that no
 * table cell renders), so editing reads the detail once per campaign instead of
 * widening the list payload for every keystroke of the filter bar.
 *
 * `enabled` keeps that request from firing until a dialog actually opens: the
 * route always calls the hook, but nothing is fetched for `id === null`.
 */
export const campaignGetQueryOptions = (id: string | null) => ({
  ...orpc.campaigns.get.queryOptions({ input: { id: id ?? "" } }),
  enabled: id !== null,
  retry: false,
});

const invalidateCampaignDetail = (
  queryClient: QueryClient,
  id: string,
): void => {
  void queryClient.invalidateQueries({
    queryKey: orpc.campaigns.get.key({ type: "query", input: { id } }),
  });
};

export const createCampaignMutationOptions = (queryClient: QueryClient) => ({
  ...orpc.campaigns.create.mutationOptions(),
  onSuccess: () => invalidateCampaigns(queryClient),
});

/**
 * An update also invalidates the detail entry: without it, reopening the same
 * campaign shows the values from before the save.
 */
export const updateCampaignMutationOptions = (queryClient: QueryClient) => ({
  ...orpc.campaigns.update.mutationOptions(),
  onSuccess: (_data: unknown, variables: UpdateCampaignInput) => {
    invalidateCampaigns(queryClient);
    invalidateCampaignDetail(queryClient, variables.id);
  },
});

export const createBannerMutationOptions = (queryClient: QueryClient) => ({
  ...orpc.campaigns.createBanner.mutationOptions(),
  onSuccess: () => invalidateBanners(queryClient),
});

export const updateBannerMutationOptions = (queryClient: QueryClient) => ({
  ...orpc.campaigns.updateBanner.mutationOptions(),
  onSuccess: () => invalidateBanners(queryClient),
});

/** The key every banner-list observer uses; `{}` input, so it never varies. */
export const campaignBannersKey = (): QueryKey =>
  orpc.campaigns.listBanners.key({ type: "query", input: {} });

/**
 * Toggling a banner's visibility is the one write that must feel instant: the
 * switch flips before the request lands. The optimistic patch is undone on
 * error, so a failed save cannot leave the screen saying "off" while the
 * storefront still shows the banner.
 */
export const toggleBannerActiveMutationOptions = (
  queryClient: QueryClient,
) => ({
  ...orpc.campaigns.updateBanner.mutationOptions(),
  onMutate: async (variables: UpdateBannerInput) => {
    await queryClient.cancelQueries({ queryKey: campaignBannersKey() });

    const previous =
      queryClient.getQueryData<ListBannersOutput>(campaignBannersKey());

    if (previous && variables.isActive !== undefined) {
      queryClient.setQueryData<ListBannersOutput>(campaignBannersKey(), {
        items: previous.items.map((banner) =>
          banner.id === variables.id
            ? { ...banner, isActive: variables.isActive === true }
            : banner,
        ),
      });
    }

    return { previous };
  },
  onError: (
    _error: unknown,
    _variables: UpdateBannerInput,
    context: { previous?: ListBannersOutput } | undefined,
  ) => {
    if (context?.previous) {
      queryClient.setQueryData(campaignBannersKey(), context.previous);
    }
  },
  onSettled: () => invalidateBanners(queryClient),
});
