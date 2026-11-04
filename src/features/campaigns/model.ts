import type { CampaignStatus } from "@/orpc/schema/campaign";

/**
 * Marketing campaigns (§4.7). Pure helpers only.
 *
 * The tone map is typed `Record<CampaignStatus, string>` so a status the contract
 * adds without a badge — or a badge for a status that no longer exists — is a
 * compile error. The spec drew three badges; the contract has four (`draft`), and
 * a draft campaign with no badge would render as an unstyled pill.
 */
export const STATUS_TONE: Record<CampaignStatus, string> = {
  draft: "border-border bg-muted text-muted-foreground",
  scheduled: "border-warning/40 bg-warning-soft text-warning",
  active: "border-success/40 bg-success-soft text-success",
  ended: "border-border bg-surface-raised text-fg-secondary",
};

export const statusLabelKey = (status: CampaignStatus): string =>
  `campaigns.status.${status}`;

export const PLACEMENT_ORDER = [
  "home_hero",
  "category_top",
  "cart_drawer",
] as const;

export const placementLabelKey = (placement: string): string =>
  `campaigns.placement.${placement}`;

const numberFormat = (locale: string): Intl.NumberFormat =>
  new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US");

/**
 * One entry of a banner reorder. The server takes the full list for a group, so
 * a swap is one atomic call rather than two independent updates that can leave
 * two banners at the same position.
 */
export interface BannerPosition {
  readonly id: string;
  readonly position: number;
}

/** `budget` is a numeric string; null means "no cap set", not zero. */
export const formatBudget = (
  budget: string | null | undefined,
  locale: string,
): string => {
  if (budget === null || budget === undefined || budget.trim() === "") {
    return "—";
  }

  const parsed = Number.parseFloat(budget);
  if (!Number.isFinite(parsed)) return "—";

  return `${numberFormat(locale).format(parsed)} ₫`;
};

/** Revenue is money from the server, same shape as everywhere else in the repo. */
export const formatRevenue = (value: string, locale: string): string => {
  const parsed = Number.parseFloat(value);
  const safe = Number.isFinite(parsed) ? parsed : 0;

  return `${numberFormat(locale).format(safe)} ₫`;
};

const dateFormat = (locale: string): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

/**
 * Date range for the schedule column. `startsAt` is a real `Date` on the client
 * (the contract coerces it), and `endsAt` absent means "runs until stopped".
 */
export const formatDateRange = (
  startsAt: Date | string,
  endsAt: Date | string | null | undefined,
  locale: string,
  openEndedLabel: string,
): string => {
  const start = new Date(startsAt);

  if (Number.isNaN(start.getTime())) return "—";

  const formatter = dateFormat(locale);
  const end = endsAt === null || endsAt === undefined ? null : new Date(endsAt);

  if (end === null || Number.isNaN(end.getTime())) {
    return `${formatter.format(start)} → ${openEndedLabel}`;
  }

  return `${formatter.format(start)} → ${formatter.format(end)}`;
};

/** `attributedOrders` is an integer count from the server; never recounted here. */
export const formatOrders = (value: number, locale: string): string =>
  numberFormat(locale).format(value);
