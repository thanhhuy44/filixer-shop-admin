import { STORE_TIME_ZONE } from "@/lib/datetime";
import type {
  CampaignBanner,
  CampaignStatus,
  CreateBannerInput,
  CreateCampaignInput,
} from "@/orpc/schema/campaign";

import { parseLocalDateTime } from "./schema";
import type { BannerFormValues, CampaignFormValues } from "./schema";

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
    timeZone: STORE_TIME_ZONE,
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

/** The UTM source every shop-admin link carries; the campaign tag varies. */
export const UTM_SOURCE = "shop_admin";

/**
 * Appends the campaign's UTM tags to a banner target URL.
 *
 * The rule (settled before TASK-9.4 was written): the separator depends on what
 * the URL already has — `?` when there is no query yet, `&` when there is — and
 * a `#hash` always stays last, because tags appended after a fragment are part
 * of the fragment and never reach the server. A target with no campaign tag is
 * returned untouched rather than tagged with a bare `utm_source`.
 */
export const buildUtmUrl = (
  targetUrl: string,
  utmCampaign: string | null | undefined,
): string => {
  const campaign = (utmCampaign ?? "").trim();
  if (campaign === "") return targetUrl;

  const hashAt = targetUrl.indexOf("#");
  const beforeHash = hashAt === -1 ? targetUrl : targetUrl.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : targetUrl.slice(hashAt);

  const params = `utm_source=${UTM_SOURCE}&utm_campaign=${encodeURIComponent(campaign)}`;

  if (!beforeHash.includes("?")) return `${beforeHash}?${params}${hash}`;
  if (beforeHash.endsWith("?") || beforeHash.endsWith("&")) {
    return `${beforeHash}${params}${hash}`;
  }

  return `${beforeHash}&${params}${hash}`;
};

/**
 * The UTM tag is locked once orders have been attributed, because attribution
 * joins on `campaign_id` recorded at order time — changing the tag afterwards
 * would not re-attribute anything, it would only make the campaign's own tag lie
 * about the orders it owns.
 *
 * `attributedOrders` is the server's count, and the server counts orders with
 * `status <> 'cancelled'` (see `src/orpc/router/campaigns.ts`). This helper must
 * not become a second definition: if that predicate ever changes, this number is
 * the one the UI should keep trusting.
 */
export const utmLocked = (campaign: {
  readonly attributedOrders: number;
}): boolean => campaign.attributedOrders > 0;

/** `datetime-local` expects local wall time with no zone suffix. */
export const toDateTimeLocal = (value: string | null | undefined): string => {
  if (value === null || value === undefined || value === "") return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const pad = (part: number): string => String(part).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * Form values are text; the contract wants dates and numbers. Empty means
 * "unset" for every optional field, and it maps to `null` rather than `""` so a
 * cleared budget is stored as absent instead of as zero.
 */
export const campaignFormToInput = (
  values: CampaignFormValues,
): CreateCampaignInput => ({
  title: values.title,
  description: values.description === "" ? null : values.description,
  status: values.status,
  startsAt: parseLocalDateTime(values.startsAt) ?? new Date(values.startsAt),
  endsAt:
    values.endsAt === ""
      ? null
      : (parseLocalDateTime(values.endsAt) ?? new Date(values.endsAt)),
  budget: values.budget === "" ? null : Number(values.budget),
  utmCampaign: values.utmCampaign === "" ? null : values.utmCampaign,
});

/**
 * Accepts the list row or a `campaigns.get` payload: only the detail carries
 * `description`, and a missing one prefills as empty rather than as "undefined".
 */
export interface CampaignFormSource {
  readonly title: string;
  readonly description?: string | null;
  readonly status: CampaignStatus;
  readonly utmCampaign?: string | null;
  readonly budget?: string | null;
  readonly startsAt: string;
  readonly endsAt?: string | null;
}

export const campaignToFormValues = (
  campaign: CampaignFormSource,
): CampaignFormValues => ({
  title: campaign.title,
  description: campaign.description ?? "",
  status: campaign.status,
  utmCampaign: campaign.utmCampaign ?? "",
  budget:
    campaign.budget === null || campaign.budget === undefined
      ? ""
      : String(Number(campaign.budget)),
  startsAt: toDateTimeLocal(campaign.startsAt),
  endsAt: toDateTimeLocal(campaign.endsAt),
});

export const bannerFormToInput = (
  values: BannerFormValues,
  position: number,
): CreateBannerInput => ({
  campaignId: values.campaignId === "" ? null : values.campaignId,
  title: values.title,
  placement: values.placement,
  targetUrl: values.targetUrl,
  desktopImageUrl: values.desktopImageUrl,
  mobileImageUrl: values.mobileImageUrl === "" ? null : values.mobileImageUrl,
  isActive: values.isActive,
  startsAt:
    values.startsAt === ""
      ? null
      : (parseLocalDateTime(values.startsAt) ?? new Date(values.startsAt)),
  endsAt:
    values.endsAt === ""
      ? null
      : (parseLocalDateTime(values.endsAt) ?? new Date(values.endsAt)),
  position,
});

export const bannerToFormValues = (
  banner: CampaignBanner,
): BannerFormValues => ({
  title: banner.title,
  placement: banner.placement,
  campaignId: banner.campaignId ?? "",
  targetUrl: banner.targetUrl,
  desktopImageUrl: banner.desktopImageUrl,
  mobileImageUrl: banner.mobileImageUrl ?? "",
  isActive: banner.isActive,
  startsAt: toDateTimeLocal(banner.startsAt),
  endsAt: toDateTimeLocal(banner.endsAt),
});

/**
 * Maps the server's stable `reason` codes onto i18n keys. The labels come from
 * the codes, not from the English `message`, because the middleware is free to
 * reword its text without the UI silently showing nothing.
 */
const SAVE_ERROR_KEYS: Record<string, string> = {
  invalid_datetime: "campaigns.form.invalid_datetime",
  date_range_invalid: "campaigns.form.invalid_range",
};

export const saveErrorKey = (error: unknown): string | null => {
  if (error === null || error === undefined) return null;

  if (typeof error !== "object" || !("data" in error)) {
    return "campaigns.form.save_failed";
  }

  const { data } = error;
  const reason =
    typeof data === "object" &&
    data !== null &&
    "reason" in data &&
    typeof data.reason === "string"
      ? data.reason
      : null;

  return (
    (reason !== null ? SAVE_ERROR_KEYS[reason] : undefined) ??
    "campaigns.form.save_failed"
  );
};
