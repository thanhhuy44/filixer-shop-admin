import { useState } from "react";
import type { ReactNode } from "react";

import { DestructiveConfirm } from "@/components/destructive-confirm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CampaignBanner, CampaignListItem } from "@/orpc/schema/campaign";

import { BannerPlacements } from "./banners";
import { CampaignFilterBar } from "./filter";
import { CampaignList } from "./list";
import type { BannerPosition } from "./model";
import { CAMPAIGN_TAB_KEYS, CAMPAIGN_TABS } from "./schema";
import type {
  CampaignSearch,
  CampaignSort,
  CampaignStatusFilter,
} from "./schema";

/**
 * `/admin/campaigns` — §4.7 assembly. The page takes data and callbacks as
 * props and holds no query of its own: the route calls the factories in
 * `query.ts`, which is the only place a procedure input is built, and every
 * filter change goes back through the URL.
 *
 * Deletion is confirmed here, once, for both tables: the pending row is local UI
 * state, and `DestructiveConfirm` supplies the two steps the spec requires, so a
 * mis-click never reaches the server.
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
  readonly onSearchChange: (query: string) => void;
  readonly onStatusChange: (status: CampaignStatusFilter) => void;
  readonly onSortChange: (sortBy: CampaignSort) => void;
  readonly onDeleteCampaign: (id: string) => void;
  readonly onDeleteBanner: (id: string) => void;
  readonly onReorderBanners: (items: readonly BannerPosition[]) => void;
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
  onSearchChange,
  onStatusChange,
  onSortChange,
  onDeleteCampaign,
  onDeleteBanner,
  onReorderBanners,
}: CampaignsPageProps): ReactNode => {
  const [pendingCampaign, setPendingCampaign] =
    useState<CampaignListItem | null>(null);
  const [pendingBanner, setPendingBanner] = useState<CampaignBanner | null>(
    null,
  );

  return (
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
          <div className="flex flex-col gap-3">
            <CampaignFilterBar
              search={search}
              t={t}
              onSearchChange={onSearchChange}
              onStatusChange={onStatusChange}
              onSortChange={onSortChange}
            />
            <div className="rounded-lg border border-border bg-card">
              <CampaignList
                items={items}
                locale={locale}
                t={t}
                loading={loading}
                hasFilters={search.q !== "" || search.status !== "all"}
                onDelete={setPendingCampaign}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="banners">
          <BannerPlacements
            banners={banners}
            t={t}
            loading={bannersLoading}
            onReorder={onReorderBanners}
            onDelete={setPendingBanner}
          />
        </TabsContent>
      </Tabs>

      <DestructiveConfirm
        open={pendingCampaign !== null}
        onOpenChange={(open) => {
          if (!open) setPendingCampaign(null);
        }}
        title={t("campaigns.delete_campaign_title")}
        body={`${pendingCampaign?.title ?? ""} — ${t("campaigns.delete_campaign_body")}`}
        confirmLabel={t("campaigns.delete_campaign_confirm")}
        t={t}
        onConfirm={() => {
          if (pendingCampaign) onDeleteCampaign(pendingCampaign.id);
        }}
      />

      <DestructiveConfirm
        open={pendingBanner !== null}
        onOpenChange={(open) => {
          if (!open) setPendingBanner(null);
        }}
        title={t("campaigns.delete_banner_title")}
        body={`${pendingBanner?.title ?? ""} — ${t("campaigns.delete_banner_body")}`}
        confirmLabel={t("campaigns.delete_banner_confirm")}
        t={t}
        onConfirm={() => {
          if (pendingBanner) onDeleteBanner(pendingBanner.id);
        }}
      />
    </main>
  );
};
