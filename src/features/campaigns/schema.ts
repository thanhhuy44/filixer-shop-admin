/**
 * §4.7 tab contract. The tab lives in the URL (`?tab=campaigns|banners`) so a
 * link to the banner manager opens the banner manager.
 */
export const CAMPAIGN_TABS = ["campaigns", "banners"] as const;

export type CampaignTab = (typeof CAMPAIGN_TABS)[number];

export const CAMPAIGN_TAB_KEYS: Record<CampaignTab, string> = {
  campaigns: "campaigns.tab_campaigns",
  banners: "campaigns.tab_banners",
};

export const CAMPAIGN_SEARCH_DEFAULTS = { tab: "campaigns" } as const;

export const campaignSearchFrom = (search: Record<string, unknown>) => ({
  tab: CAMPAIGN_TABS.includes(search.tab as CampaignTab)
    ? (search.tab as CampaignTab)
    : CAMPAIGN_SEARCH_DEFAULTS.tab,
});

export interface CampaignSearch {
  readonly tab: CampaignTab;
}
