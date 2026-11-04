import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { PLACEMENT_ORDER, placementLabelKey } from "./model";

/**
 * Banner placement manager — §4.7 second tab. The three placements are fixed by
 * the `banner_placement` enum, so the screen shows exactly those three cards and
 * cannot invent a fourth.
 *
 * No banner rows yet: `campaigns`/`banners` procedures land with TASK-9.2, and
 * this screen has no button that could not work until then. The asset sizes are
 * the spec's, shown so whoever uploads the first banner knows the canvas.
 */

export interface BannerPlacementsProps {
  readonly t: (key: string) => string;
}

export const BannerPlacements = ({ t }: BannerPlacementsProps): ReactNode => (
  <div data-testid="banners-tab" className="grid gap-4 md:grid-cols-3">
    {PLACEMENT_ORDER.map((placement) => (
      <Card key={placement} data-testid={`banner-placement-${placement}`}>
        <CardHeader>
          <CardTitle>{t(placementLabelKey(placement))}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <span className="font-mono text-xs text-fg-secondary">
            {t("campaigns.banner_assets")}
          </span>
          <span
            data-testid={`banner-empty-${placement}`}
            className="text-sm text-fg-secondary"
          >
            {t("campaigns.banner_empty")}
          </span>
        </CardContent>
      </Card>
    ))}
  </div>
);
