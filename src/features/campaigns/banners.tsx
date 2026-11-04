import type { ReactNode } from "react";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import type { BannerPlacement, CampaignBanner } from "@/orpc/schema/campaign";

import { buildUtmUrl, PLACEMENT_ORDER, placementLabelKey } from "./model";
import type { BannerPosition } from "./model";

/**
 * Banner placement manager — §4.7 second tab.
 *
 * A banner is in exactly one group: placement groups exclude orphans and the
 * orphan group owns them. Showing an orphan in both would let two groups write
 * `position` for the same row from different numbering bases, so a swap in one
 * group would be overwritten by the other.
 *
 * Orphans keep the same controls as attached banners (reorder, edit, delete) —
 * that is the whole reason `campaign_banners.campaign_id` is `on delete set null`
 * instead of `cascade`.
 */

export interface BannerPlacementsProps {
  readonly banners: readonly CampaignBanner[];
  readonly t: (key: string) => string;
  readonly loading?: boolean;
  readonly onReorder?: (items: readonly BannerPosition[]) => void;
  readonly onDelete?: (banner: CampaignBanner) => void;
  readonly onEdit?: (banner: CampaignBanner) => void;
  readonly onAdd?: (placement: BannerPlacement) => void;
  /** Id → UTM tag of the attached campaign, for the tagged link line. */
  readonly campaignUtm?: Readonly<Record<string, string | null>>;
  readonly onToggleActive?: (banner: CampaignBanner, isActive: boolean) => void;
}

const byPosition = (a: CampaignBanner, b: CampaignBanner): number =>
  a.position - b.position;

const isOrphan = (banner: CampaignBanner): boolean =>
  banner.campaignId === null || banner.campaignId === undefined;

/** Swaps one card with its neighbour and renumbers the whole group from 0. */
const move = (
  group: readonly CampaignBanner[],
  index: number,
  direction: -1 | 1,
): BannerPosition[] => {
  const target = index + direction;
  if (target < 0 || target >= group.length) return [];

  const next = [...group];
  const moving = next[index];
  next[index] = next[target];
  next[target] = moving;

  return next.map((banner, position) => ({ id: banner.id, position }));
};

const BannerGroup = ({
  testId,
  title,
  banners,
  t,
  onReorder,
  onDelete,
  onEdit,
  onAdd,
  campaignUtm,
  onToggleActive,
}: {
  readonly testId: string;
  readonly title: string;
  readonly banners: readonly CampaignBanner[];
  readonly t: (key: string) => string;
  readonly onReorder?: (items: readonly BannerPosition[]) => void;
  readonly onDelete?: (banner: CampaignBanner) => void;
  readonly onEdit?: (banner: CampaignBanner) => void;
  readonly onAdd?: () => void;
  readonly campaignUtm?: Readonly<Record<string, string | null>>;
  readonly onToggleActive?: (banner: CampaignBanner, isActive: boolean) => void;
}): ReactNode => {
  const ordered = [...banners].sort(byPosition);

  return (
    <Card data-testid={testId}>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{title}</CardTitle>
          {onAdd ? (
            <Button
              variant="outline"
              size="sm"
              data-testid="banner-add"
              onClick={onAdd}
            >
              <PlusIcon aria-hidden="true" />
              {t("campaigns.banner.add")}
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        <span className="font-mono text-xs text-fg-secondary">
          {t("campaigns.banner_assets")}
        </span>
        {ordered.length === 0 ? (
          <span
            data-testid={`${testId}-empty`}
            className="text-sm text-fg-secondary"
          >
            {t("campaigns.banner_empty")}
          </span>
        ) : (
          <ul data-testid={`${testId}-list`} className="flex flex-col gap-1">
            {ordered.map((banner, index) => (
              <li
                key={banner.id}
                data-testid="banner-row"
                className="flex flex-col gap-1 rounded border border-border px-2 py-1"
              >
                <div className="flex h-12 items-center gap-2">
                  <img
                    src={banner.desktopImageUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-7 w-11 shrink-0 rounded object-cover"
                  />
                  {(banner.mobileImageUrl ?? "") === "" ? null : (
                    <img
                      src={banner.mobileImageUrl ?? ""}
                      alt=""
                      aria-hidden="true"
                      data-testid="banner-thumb-mobile"
                      className="h-7 w-7 shrink-0 rounded object-cover"
                    />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-sm text-foreground">
                      {banner.title}
                    </span>
                    <span className="font-mono text-xs text-fg-secondary">
                      {banner.isActive
                        ? t("campaigns.status.active")
                        : t("campaigns.banner_inactive")}
                    </span>
                  </span>

                  {onToggleActive ? (
                    <Switch
                      data-testid="banner-toggle"
                      aria-label={`${t("campaigns.banner.active")} — ${banner.title}`}
                      checked={banner.isActive}
                      onCheckedChange={(checked) =>
                        onToggleActive(banner, checked)
                      }
                    />
                  ) : null}

                  {onReorder ? (
                    <div className="flex items-center">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${t("campaigns.banner_move_up")} — ${banner.title}`}
                        data-testid="banner-move-up"
                        disabled={index === 0}
                        onClick={() => onReorder(move(ordered, index, -1))}
                      >
                        <ArrowUpIcon aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${t("campaigns.banner_move_down")} — ${banner.title}`}
                        data-testid="banner-move-down"
                        disabled={index === ordered.length - 1}
                        onClick={() => onReorder(move(ordered, index, 1))}
                      >
                        <ArrowDownIcon aria-hidden="true" />
                      </Button>
                    </div>
                  ) : null}

                  {onEdit ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${t("campaigns.banner.edit")} — ${banner.title}`}
                      data-testid="banner-edit"
                      onClick={() => onEdit(banner)}
                    >
                      <PencilIcon aria-hidden="true" />
                    </Button>
                  ) : null}

                  {onDelete ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${t("campaigns.banner_delete")} — ${banner.title}`}
                      data-testid="banner-delete"
                      onClick={() => onDelete(banner)}
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>

                <span
                  data-testid="banner-link"
                  className="truncate font-mono text-xs text-fg-secondary"
                >
                  {buildUtmUrl(
                    banner.targetUrl,
                    banner.campaignId
                      ? (campaignUtm?.[banner.campaignId] ?? null)
                      : null,
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};

export const BannerPlacements = ({
  banners,
  t,
  loading = false,
  onReorder,
  onDelete,
  onEdit,
  onAdd,
  campaignUtm,
  onToggleActive,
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
            banners={banners.filter(
              (banner) => banner.placement === placement && !isOrphan(banner),
            )}
            t={t}
            onReorder={onReorder}
            onDelete={onDelete}
            onEdit={onEdit}
            onAdd={onAdd ? () => onAdd(placement) : undefined}
            campaignUtm={campaignUtm}
            onToggleActive={onToggleActive}
          />
        ))}
      </div>

      {orphans.length === 0 ? null : (
        <BannerGroup
          testId="banner-orphan-group"
          title={t("campaigns.banner_orphan_title")}
          banners={orphans}
          t={t}
          onReorder={onReorder}
          onDelete={onDelete}
          onEdit={onEdit}
          onAdd={onAdd ? () => onAdd("home_hero") : undefined}
          campaignUtm={campaignUtm}
          onToggleActive={onToggleActive}
        />
      )}
    </div>
  );
};
