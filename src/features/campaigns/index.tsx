import type { ReactNode } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CampaignBanner, CampaignListItem } from "@/orpc/schema/campaign";

import { BannerPlacements } from "./banners";
import { CampaignList } from "./list";
import { CAMPAIGN_TAB_KEYS, CAMPAIGN_TABS } from "./schema";
import type { CampaignSearch } from "./schema";

/**
 * `/admin/campaigns` — §4.7 assembly: two tabs, both fed by TASK-9.2.
 *
 * The page takes data as props and holds no query of its own: the route calls
 * `campaignsListQueryOptions` / `campaignBannersQueryOptions` from `query.ts`,
 * which is the only place a procedure input is built. There is still no "New
 * campaign", no row actions and no filter bar — those are TASK-9.3, and buttons
 * that cannot work are the dead-UI class this project keeps removing.
 */

export interface CampaignsPageProps {
  readonly search: CampaignSearch;
  readonly items: readonly CampaignListItem[];
  readonly banners: readonly CampaignBanner[];
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly loading?: boolean;
  readonly bannersLoading?: boolean;
  readonly onTabChange: (tab: CampaignSearch["tab"]) => void;
}

export const CampaignsPage = ({
  search,
  items,
  banners,
  locale,
  t,
  loading = false,
  bannersLoading = false,
  onTabChange,
}: CampaignsPageProps): ReactNode => (
  <main data-testid="campaigns-page" className="flex flex-col gap-4 p-6">
    <header className="flex flex-col gap-1">
      <h1 className="text-lg font-semibold text-foreground">
        {t("campaigns.title")}
      </h1>
      <p className="text-sm text-fg-secondary">{t("campaigns.subtitle")}</p>
    </header>

    <Tabs
      value={search.tab}
      onValueChange={(value) => onTabChange(value as CampaignSearch["tab"])}
    >
      <TabsList>
        {CAMPAIGN_TABS.map((tab) => (
          <TabsTrigger key={tab} value={tab}>
            {t(CAMPAIGN_TAB_KEYS[tab])}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="campaigns">
        <div className="rounded-lg border border-border bg-card">
          <CampaignList items={items} locale={locale} t={t} loading={loading} />
        </div>
      </TabsContent>

      <TabsContent value="banners">
        <BannerPlacements banners={banners} t={t} loading={bannersLoading} />
      </TabsContent>
    </Tabs>
  </main>
);
