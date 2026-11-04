import { useState } from "react";
import type { ReactNode } from "react";

import { ImageIcon } from "lucide-react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { BannerPlacement } from "@/orpc/schema/campaign";

import { buildUtmUrl, PLACEMENT_ORDER, placementLabelKey } from "../model";

/**
 * Live placement preview — TASK-9.4.
 *
 * It shows what the banner becomes, not what it looks like in the editor: the
 * aspect ratio is the placement's own, the image is the desktop or mobile asset
 * depending on the viewport toggle, and the URL line is the **tagged** target,
 * so an operator sees the UTM the storefront will receive before saving.
 */

const PREVIEW_SIZES: Record<BannerPlacement, string> = {
  home_hero: "1920 × 600",
  category_top: "1200 × 300",
  cart_drawer: "600 × 200",
};

const RATIOS: Record<BannerPlacement, string> = {
  home_hero: "aspect-[16/5]",
  category_top: "aspect-[4/1]",
  cart_drawer: "aspect-[3/1]",
};

export interface BannerPreviewProps {
  readonly t: (key: string) => string;
  readonly placement: BannerPlacement;
  readonly title: string;
  readonly targetUrl: string;
  readonly utmCampaign: string | null;
  readonly desktopImageUrl: string;
  readonly mobileImageUrl: string;
}

export const BannerPreview = ({
  t,
  placement,
  title,
  targetUrl,
  utmCampaign,
  desktopImageUrl,
  mobileImageUrl,
}: BannerPreviewProps): ReactNode => {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  const image = viewport === "desktop" ? desktopImageUrl : mobileImageUrl;
  const taggedUrl = buildUtmUrl(
    targetUrl === "" ? "https://shop.example/" : targetUrl,
    utmCampaign,
  );

  return (
    <div data-testid="banner-preview" className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-fg-secondary">
          {t("campaigns.banner.preview_heading")}
        </span>
        <Tabs
          value={viewport}
          onValueChange={(value) => setViewport(value as "desktop" | "mobile")}
        >
          <TabsList>
            <TabsTrigger value="desktop" data-testid="preview-desktop">
              {t("campaigns.banner.preview_desktop")}
            </TabsTrigger>
            <TabsTrigger value="mobile" data-testid="preview-mobile">
              {t("campaigns.banner.preview_mobile")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div
        data-testid={`preview-canvas-${placement}`}
        className={`relative overflow-hidden rounded border border-border bg-surface-raised ${RATIOS[placement]}`}
      >
        {image === "" ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-fg-secondary">
            <ImageIcon aria-hidden="true" className="size-5" />
            <span className="font-mono text-xs">
              {PREVIEW_SIZES[placement]}
            </span>
          </div>
        ) : (
          <img
            src={image}
            alt=""
            className="h-full w-full object-cover"
            data-testid="preview-image"
          />
        )}

        <div className="absolute inset-x-0 bottom-0 bg-black/40 p-2">
          <span className="truncate text-sm font-medium text-white">
            {title === "" ? t("campaigns.banner.preview_untitled") : title}
          </span>
        </div>

        <span className="absolute right-2 top-2 rounded bg-black/50 px-1.5 py-0.5 font-mono text-xs text-white">
          {t(placementLabelKey(placement))}
        </span>
      </div>

      <span
        data-testid="preview-target-url"
        className="truncate rounded bg-muted p-2 font-mono text-xs text-fg-secondary"
      >
        {taggedUrl}
      </span>

      <span className="font-mono text-xs text-fg-secondary">
        {PLACEMENT_ORDER.includes(placement) ? PREVIEW_SIZES[placement] : ""}
      </span>
    </div>
  );
};
