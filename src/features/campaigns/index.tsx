import { useState } from "react";
import type { ReactNode } from "react";

import { PlusIcon } from "lucide-react";

import { DestructiveConfirm } from "@/components/destructive-confirm";
import { InlineAlert } from "@/components/inline-alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CampaignBanner, CampaignListItem } from "@/orpc/schema/campaign";

import { BannerPlacements } from "./banners";
import { BannerDialog } from "./components/banner-dialog";
import { CampaignDialog } from "./components/campaign-dialog";
import { CampaignFilterBar } from "./filter";
import { CampaignList } from "./list";
import type { BannerPosition } from "./model";
import { CAMPAIGN_TAB_KEYS, CAMPAIGN_TABS } from "./schema";
import type {
  BannerFormValues,
  CampaignFormValues,
  CampaignSearch,
  CampaignSort,
  CampaignStatusFilter,
} from "./schema";

/**
 * `/admin/campaigns` — §4.7 assembly (TASK-9.3 + 9.4).
 *
 * Presentational: the route owns dialog state, the detail query and the
 * mutations (all built in `query.ts`); this file only decides what is on screen.
 * Delete confirmations are local UI state and go through the shared two-step
 * `DestructiveConfirm`.
 */

export interface CampaignDialogView {
  readonly open: boolean;
  readonly mode: "create" | "edit";
  readonly initial: CampaignFormValues | null;
  readonly formKey: string;
  readonly detailState: "loading" | "error" | "ready";
  readonly detailError: string | null;
  readonly utmLocked: boolean;
  readonly saving: boolean;
  readonly submitError: string | null;
}

export interface BannerDialogView {
  readonly open: boolean;
  readonly mode: "create" | "edit";
  readonly initial: BannerFormValues;
  readonly formKey: string;
  readonly saving: boolean;
  readonly submitError: string | null;
}

export interface CampaignsPageProps {
  readonly search: CampaignSearch;
  readonly items: readonly CampaignListItem[];
  readonly banners: readonly CampaignBanner[];
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly loading?: boolean;
  readonly bannersLoading?: boolean;
  readonly campaignDialog: CampaignDialogView;
  readonly bannerDialog: BannerDialogView;
  readonly onTabChange: (tab: CampaignSearch["tab"]) => void;
  readonly onSearchChange: (query: string) => void;
  readonly onStatusChange: (status: CampaignStatusFilter) => void;
  readonly onSortChange: (sortBy: CampaignSort) => void;
  readonly onDeleteCampaign: (id: string) => void;
  readonly onDeleteBanner: (id: string) => void;
  readonly onReorderBanners: (items: readonly BannerPosition[]) => void;
  readonly onToggleActiveBanner: (
    banner: CampaignBanner,
    isActive: boolean,
  ) => void;
  readonly onDismissToggleError: () => void;
  /** Which banner's switch is mid-flight, so only that switch is disabled. */
  readonly pendingToggleId?: string | null;
  /**
   * Debt 23: a refused toggle rolled the switch back with no explanation. The
   * optimistic update makes that worse than silence — the control appears to
   * work, then quietly undoes itself.
   */
  readonly toggleError?: string | null;
  readonly onUploadBannerImage?: (file: File) => Promise<string>;
  readonly onRetryCampaignDetail: () => void;
  readonly onOpenCreateCampaign: () => void;
  readonly onOpenEditCampaign: (campaign: CampaignListItem) => void;
  readonly onCampaignDialogChange: (open: boolean) => void;
  readonly onSubmitCampaign: (values: CampaignFormValues) => void;
  readonly onOpenCreateBanner: () => void;
  readonly onOpenEditBanner: (banner: CampaignBanner) => void;
  readonly onBannerDialogChange: (open: boolean) => void;
  readonly onSubmitBanner: (values: BannerFormValues) => void;
}

export const CampaignsPage = ({
  search,
  items,
  banners,
  locale,
  t,
  loading = false,
  bannersLoading = false,
  campaignDialog,
  bannerDialog,
  onTabChange,
  onSearchChange,
  onStatusChange,
  onSortChange,
  onDeleteCampaign,
  onDeleteBanner,
  onReorderBanners,
  onToggleActiveBanner,
  onDismissToggleError,
  pendingToggleId = null,
  toggleError = null,
  onUploadBannerImage,
  onRetryCampaignDetail,
  onOpenCreateCampaign,
  onOpenEditCampaign,
  onCampaignDialogChange,
  onSubmitCampaign,
  onOpenCreateBanner,
  onOpenEditBanner,
  onBannerDialogChange,
  onSubmitBanner,
}: CampaignsPageProps): ReactNode => {
  const [pendingCampaign, setPendingCampaign] =
    useState<CampaignListItem | null>(null);
  const [pendingBanner, setPendingBanner] = useState<CampaignBanner | null>(
    null,
  );

  return (
    <main data-testid="campaigns-page" className="flex flex-col gap-4 p-6">
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-foreground">
            {t("campaigns.title")}
          </h1>
          <p className="text-sm text-fg-secondary">{t("campaigns.subtitle")}</p>
        </div>
        {search.tab === "campaigns" ? (
          <Button
            size="sm"
            data-testid="campaign-create"
            onClick={onOpenCreateCampaign}
          >
            <PlusIcon aria-hidden="true" />
            {t("campaigns.dialog.create_title")}
          </Button>
        ) : null}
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
                onEdit={onOpenEditCampaign}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="banners">
          <div className="flex flex-col gap-3">
            {toggleError === null ? null : (
              <InlineAlert
                tone="error"
                testId="banner-toggle-error"
                message={toggleError}
                dismissLabel={t("campaigns.dismiss")}
                onDismiss={onDismissToggleError}
              />
            )}
            <BannerPlacements
              banners={banners}
              t={t}
              loading={bannersLoading}
              onReorder={onReorderBanners}
              onToggleActive={onToggleActiveBanner}
              pendingToggleId={pendingToggleId}
              onDelete={setPendingBanner}
              onEdit={onOpenEditBanner}
              onAdd={() => onOpenCreateBanner()}
            />
          </div>
        </TabsContent>
      </Tabs>

      <CampaignDialog
        open={campaignDialog.open}
        onOpenChange={onCampaignDialogChange}
        mode={campaignDialog.mode}
        t={t}
        initial={campaignDialog.initial}
        formKey={campaignDialog.formKey}
        detailState={campaignDialog.detailState}
        detailError={campaignDialog.detailError}
        onRetryDetail={onRetryCampaignDetail}
        utmLocked={campaignDialog.utmLocked}
        submitting={campaignDialog.saving}
        submitError={campaignDialog.submitError}
        onSubmit={onSubmitCampaign}
      />

      <BannerDialog
        open={bannerDialog.open}
        onOpenChange={onBannerDialogChange}
        mode={bannerDialog.mode}
        t={t}
        initial={bannerDialog.initial}
        formKey={bannerDialog.formKey}
        campaigns={items}
        onUploadImage={onUploadBannerImage}
        submitting={bannerDialog.saving}
        submitError={bannerDialog.submitError}
        onSubmit={onSubmitBanner}
      />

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
