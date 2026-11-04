import { orpc } from "@/orpc/client";

/**
 * Single source of truth for the campaigns screen queries (TASK-9.2 head).
 *
 * `docs/feature-structure.md` makes this file the only place that builds a
 * procedure input: oRPC derives the query key from the input, so a component
 * that rebuilt the same input by hand would be one field away from a cache
 * entry nobody reads. Callers pass the factory result straight to `useQuery`
 * and never see `orpc.campaigns.*`.
 */

/**
 * 20 matches the contract's `limit` default. Filters (`q`, `status`, `sortBy`)
 * arrive with TASK-9.3; when they do, they are added **here** and nowhere else.
 */
export const CAMPAIGNS_PAGE_SIZE = 20;

export const campaignsListQueryOptions = () => ({
  ...orpc.campaigns.list.queryOptions({
    input: { page: 1, limit: CAMPAIGNS_PAGE_SIZE },
  }),
  // A 401/403 does not turn into a 200 on the third attempt, so the default
  // retries only delay the empty state the user ends up seeing.
  retry: false,
});

/**
 * The Banners tab reads every banner in one call and groups it client-side by
 * placement: the three placements are a fixed enum, so three requests would buy
 * nothing and the orphan group (`campaignId === null`) has no placement filter
 * of its own.
 */
export const campaignBannersQueryOptions = () => ({
  ...orpc.campaigns.listBanners.queryOptions({ input: {} }),
  retry: false,
});
