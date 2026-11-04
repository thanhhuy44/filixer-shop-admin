import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CampaignBanner } from "@/orpc/schema/campaign";

import { PLACEMENT_ORDER, placementLabelKey } from "./model";

/**
 * Banner placement manager — §4.7 second tab. The three placements are fixed by
 * the `banner_placement` enum, so the screen shows exactly those three cards and
 * cannot invent a fourth.
 *
 * Banners arrive from `campaigns.listBanners` (TASK-9.2) and are grouped here:
 * that call returns every banner in one list, so grouping by a fixed enum costs
 * nothing and keeps the tab to a single request.
 *
 * Orphan banners get their own group. `campaign_banners.campaign_id` is
 * `on delete set null`, so deleting a campaign deliberately leaves its banners
 * alive with no campaign — without this group they would be invisible and
 * unreachable, which is the opposite of why the FK was changed.
 *
 * No buttons yet: create/edit/reorder belong to TASK-9.3, and a button that
 * cannot work is the dead-UI class this project keeps removing.
 */

export interface BannerPlacementsProps {
  readonly banners: readonly CampaignBanner[];
  readonly t: (key: string) => string;
  readonly loading?: boolean;
}

const isOrphan = (banner: CampaignBanner): boolean =>
  banner.campaignId === null || banner.campaignId === undefined;

const BannerGroup = ({
  testId,
  title,
  banners,
  t,
}: {
  readonly testId: string;
  readonly title: string;
  readonly banners: readonly CampaignBanner[];
  readonly t: (key: string) => string;
}): ReactNode => (
  <Card data-testid={testId}>
    <CardHeader>
      <CardTitle>{title}</CardTitle>
    </CardHeader>
    <CardContent className="flex flex-col gap-2 text-sm">
      <span className="font-mono text-xs text-fg-secondary">
        {t("campaigns.banner_assets")}
      </span>
      {banners.length === 0 ? (
        <span
          data-testid={`${testId}-empty`}
          className="text-sm text-fg-secondary"
        >
          {t("campaigns.banner_empty")}
        </span>
      ) : (
        <ul data-testid={`${testId}-list`} className="flex flex-col gap-2">
          {banners.map((banner) => (
            <li key={banner.id} className="flex flex-col leading-tight">
              <span className="truncate text-sm text-foreground">
                {banner.title}
              </span>
              {banner.isActive ? null : (
                <span className="font-mono text-xs text-fg-secondary">
                  {t("campaigns.banner_inactive")}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </CardContent>
  </Card>
);

export const BannerPlacements = ({
  banners,
  t,
  loading = false,
}: BannerPlacementsProps): ReactNode => {
  const orphans = banners.filter(isOrphan);

  return (
    <div className="flex flex-col gap-4" data-testid="banners-tab">
      <div aria-busy={loading} className="grid gap-4 md:grid-cols-3">
        {PLACEMENT_ORDER.map((placement) => (
          <BannerGroup
            key={placement}
            testId={`banner-placement-${placement}`}
            title={t(placementLabelKey(placement))}
            banners={banners.filter((banner) => banner.placement === placement)}
            t={t}
          />
        ))}
      </div>

      {orphans.length === 0 ? null : (
        <BannerGroup
          testId="banner-orphan-group"
          title={t("campaigns.banner_orphan_title")}
          banners={orphans}
          t={t}
        />
      )}
    </div>
  );
};
