/**
 * §4.7 URL contract. Everything the user can narrow the two tabs by lives in
 * the URL, so a filtered view is shareable and the back button behaves.
 *
 * The defaults mirror `ListCampaignsInputSchema` on purpose: `query.ts` sends
 * what the URL says, and `__test__/query.test.ts` asserts the two sets agree, so
 * a change on the server side shows up as a failing test instead of as a filter
 * that silently stops applying.
 */

export const CAMPAIGN_TABS = ["campaigns", "banners"] as const;

export type CampaignTab = (typeof CAMPAIGN_TABS)[number];

export const CAMPAIGN_TAB_KEYS: Record<CampaignTab, string> = {
  campaigns: "campaigns.tab_campaigns",
  banners: "campaigns.tab_banners",
};

export const CAMPAIGN_STATUS_FILTERS = [
  "all",
  "draft",
  "scheduled",
  "active",
  "ended",
] as const;

export type CampaignStatusFilter = (typeof CAMPAIGN_STATUS_FILTERS)[number];

/**
 * The five sort keys §4.7 asks for. `attributed_orders` and `revenue_generated`
 * are first-class rather than a UI-side re-sort of one page: they are the two
 * numbers the marketing team actually sorts by.
 *
 * The contract also accepts `title`; it is not offered here on purpose (the spec
 * lists these five, and a directory searched by title rarely needs sorting by
 * it). Adding it is one entry in this array plus one i18n key.
 */
export const CAMPAIGN_SORTS = [
  "created_at",
  "starts_at",
  "budget",
  "attributed_orders",
  "revenue_generated",
] as const;

export type CampaignSort = (typeof CAMPAIGN_SORTS)[number];

export const CAMPAIGN_SORT_KEYS: Record<CampaignSort, string> = {
  created_at: "campaigns.sort.created_at",
  starts_at: "campaigns.sort.starts_at",
  budget: "campaigns.sort.budget",
  attributed_orders: "campaigns.sort.attributed_orders",
  revenue_generated: "campaigns.sort.revenue_generated",
};

export const CAMPAIGN_SEARCH_DEFAULTS = {
  tab: "campaigns",
  q: "",
  status: "all",
  sortBy: "created_at",
} as const;

const oneOf = <T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: T,
): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

export const campaignSearchFrom = (
  search: Record<string, unknown>,
): CampaignSearch => ({
  tab: oneOf(CAMPAIGN_TABS, search.tab, CAMPAIGN_SEARCH_DEFAULTS.tab),
  q: typeof search.q === "string" ? search.q : CAMPAIGN_SEARCH_DEFAULTS.q,
  status: oneOf(
    CAMPAIGN_STATUS_FILTERS,
    search.status,
    CAMPAIGN_SEARCH_DEFAULTS.status,
  ),
  sortBy: oneOf(CAMPAIGN_SORTS, search.sortBy, CAMPAIGN_SEARCH_DEFAULTS.sortBy),
});

export interface CampaignSearch {
  readonly tab: CampaignTab;
  readonly q: string;
  readonly status: CampaignStatusFilter;
  readonly sortBy: CampaignSort;
}
