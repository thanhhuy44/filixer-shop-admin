import type { StaffRole } from "@/features/shell/nav";
import type { PaymentProvider } from "@/orpc/schema/payment";
/* -------------------------------------------------------------------------- */
/* Phase 8 — shipping, tax and payment settings (§4.17)                        */
/* -------------------------------------------------------------------------- */

import type { ShippingRateType } from "@/orpc/schema/shipping";

/**
 * Staff management domain types + pure helpers. Kept free of React and of the
 * oRPC client so the table/dialog components and their tests stay trivial.
 * `staff.me` / `listStaff` will map their rows into `StaffMember` once TASK-1.2
 * lands; nothing here invents data.
 */

export type StaffStatus = "active" | "invited" | "suspended";

export interface StaffMember {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  readonly status: StaffStatus;
  /** ISO date; rendered as-is so tests do not depend on a locale table. */
  readonly createdAt: string;
}

export type StaffSortKey = "name" | "role" | "status" | "createdAt";
export type SortDirection = "asc" | "desc";

export const ROLE_LABEL_KEY: Record<StaffRole, string> = {
  owner: "shell.role.owner",
  manager: "shell.role.manager",
  fulfillment: "shell.role.fulfillment",
  marketing: "shell.role.marketing",
};

/** Spec §3.2: Active emerald, Invited amber, Suspended muted. */
export const STATUS_TONE: Record<StaffStatus, string> = {
  active: "bg-success-soft text-success",
  invited: "bg-warning-soft text-warning",
  suspended: "bg-surface-raised text-fg-secondary",
};

/** Inline capability copy shown next to each role in the invite dialog. */
export const ROLE_CAPABILITY_KEY: Record<StaffRole, string> = {
  owner: "settings.role_capability.owner",
  manager: "settings.role_capability.manager",
  fulfillment: "settings.role_capability.fulfillment",
  marketing: "settings.role_capability.marketing",
};

export const ASSIGNABLE_ROLES: readonly StaffRole[] = [
  "manager",
  "fulfillment",
  "marketing",
];

const compare = (left: string, right: string): number =>
  left.localeCompare(right, "vi");

export const sortStaff = (
  members: readonly StaffMember[],
  key: StaffSortKey,
  direction: SortDirection,
): readonly StaffMember[] => {
  const sorted = [...members].sort((a, b) => compare(a[key], b[key]));

  return direction === "asc" ? sorted : sorted.reverse();
};

export const nextDirection = (
  current: SortDirection,
  isSameKey: boolean,
): SortDirection => (isSameKey && current === "asc" ? "desc" : "asc");

export const SHIPPING_RATE_TYPES: readonly ShippingRateType[] = [
  "flat",
  "price_based",
  "weight_based",
];

export const PAYMENT_PROVIDERS: readonly PaymentProvider[] = [
  "cod",
  "bank_transfer",
  "vnpay",
];

export const rateTypeLabelKey = (type: ShippingRateType): string =>
  `settings.rate_type.${type}`;

/** Canonical IPN path. The spec printed `/api/vnpay/ipn` once; this is the one
 * the route file `api.payments.vnpay.ipn.ts` serves, so the copy box cannot
 * hand VNPay a URL that 404s. */
export const VNPAY_IPN_PATH = "/api/payments/vnpay/ipn";

export const formatVnd = (value: number, locale: string): string =>
  `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(value)} ₫`;

/**
 * `tax_rates.rate` is a fraction in `numeric(5,4)` — 4 decimal places, i.e.
 * 0.01% steps. Displaying percent to 2 dp is the same precision, and refusing a
 * third decimal is what stops the database from silently rounding `8.333` to
 * `0.0833` after the operator typed it.
 */
export const rateToPercent = (rate: number): string =>
  String(Math.round(rate * 10000) / 100);

export const percentToRate = (text: string): number | null => {
  const trimmed = text.trim();
  if (trimmed === "") return null;

  const parsed = Number.parseFloat(trimmed);
  if (!Number.isFinite(parsed)) return null;

  return Math.round(parsed * 100) / 10000;
};

/** More than two decimals of a percent cannot be stored exactly. */
export const percentHasTooManyDecimals = (text: string): boolean => {
  const [, fraction = ""] = text.trim().split(".");

  return fraction.length > 2;
};

export interface TaxDraft {
  readonly name: string;
  readonly country: string;
  readonly province: string;
  /** The operator types percent; the API takes a fraction. */
  readonly ratePercent: string;
  readonly isInclusive: boolean;
  readonly isActive: boolean;
}

export const EMPTY_TAX_DRAFT: TaxDraft = {
  name: "",
  country: "VN",
  province: "",
  ratePercent: "",
  isInclusive: false,
  isActive: true,
};

export const taxDraftFrom = (rate: {
  readonly name: string;
  readonly country: string;
  readonly province: string | null;
  readonly rate: number;
  readonly isInclusive: boolean;
  readonly isActive: boolean;
}): TaxDraft => ({
  name: rate.name,
  country: rate.country,
  province: rate.province ?? "",
  ratePercent: rateToPercent(rate.rate),
  isInclusive: rate.isInclusive,
  isActive: rate.isActive,
});

export type TaxDraftError =
  | "name_required"
  | "country_invalid"
  | "rate_invalid"
  | "rate_precision"
  | "rate_range";

export const validateTaxDraft = (draft: TaxDraft): TaxDraftError | null => {
  if (draft.name.trim() === "") return "name_required";
  if (draft.country.trim().length !== 2) return "country_invalid";
  if (percentHasTooManyDecimals(draft.ratePercent)) return "rate_precision";

  const rate = percentToRate(draft.ratePercent);
  if (rate === null) return "rate_invalid";
  // The API compares the fraction, so 100% is `1` and anything above is refused.
  if (rate < 0 || rate > 1) return "rate_range";

  return null;
};

export interface RateDraft {
  readonly name: string;
  readonly type: ShippingRateType;
  readonly price: string;
  readonly minValue: string;
  readonly maxValue: string;
}

export const EMPTY_RATE_DRAFT: RateDraft = {
  name: "",
  type: "flat",
  price: "",
  minValue: "",
  maxValue: "",
};

export const rateDraftFrom = (rate: {
  readonly name: string;
  readonly type: ShippingRateType;
  readonly price: number;
  readonly minValue: number | null;
  readonly maxValue: number | null;
}): RateDraft => ({
  name: rate.name,
  type: rate.type,
  price: String(rate.price),
  minValue: rate.minValue === null ? "" : String(rate.minValue),
  maxValue: rate.maxValue === null ? "" : String(rate.maxValue),
});

export type RateDraftError =
  | "name_required"
  | "price_invalid"
  | "flat_has_threshold"
  | "threshold_invalid"
  | "threshold_order";

const thresholdOf = (text: string): number | null => {
  const trimmed = text.trim();
  if (trimmed === "") return null;

  const parsed = Number.parseFloat(trimmed);

  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

export const validateRateDraft = (draft: RateDraft): RateDraftError | null => {
  if (draft.name.trim() === "") return "name_required";

  const price = Number.parseFloat(draft.price);
  if (!Number.isFinite(price) || price < 0) return "price_invalid";

  const min = thresholdOf(draft.minValue);
  const max = thresholdOf(draft.maxValue);

  if (draft.type === "flat") {
    // The procedure refuses a flat rate carrying a threshold at all.
    return min === null && max === null ? null : "flat_has_threshold";
  }

  if (Number.isNaN(min) || Number.isNaN(max)) return "threshold_invalid";
  if (min !== null && min < 0) return "threshold_invalid";
  if (max !== null && max < 0) return "threshold_invalid";
  // `min = max` is a valid single-value tier; the constraint is `max >= min`.
  if (min !== null && max !== null && max < min) return "threshold_order";

  return null;
};

/** Body for `shipping.createRate` / `updateRate`: numbers, empty thresholds null. */
export const ratePayloadOf = (
  draft: RateDraft,
): {
  readonly name: string;
  readonly type: ShippingRateType;
  readonly price: number;
  readonly minValue: number | null;
  readonly maxValue: number | null;
} => {
  const min = thresholdOf(draft.minValue);
  const max = thresholdOf(draft.maxValue);

  return {
    name: draft.name.trim(),
    type: draft.type,
    price: Number.parseFloat(draft.price) || 0,
    minValue: draft.type === "flat" || min === null ? null : min,
    maxValue: draft.type === "flat" || max === null ? null : max,
  };
};

export const taxPayloadOf = (draft: TaxDraft) => ({
  name: draft.name.trim(),
  country: draft.country.trim().toUpperCase(),
  province: draft.province.trim() === "" ? null : draft.province.trim(),
  rate: percentToRate(draft.ratePercent) ?? 0,
  isInclusive: draft.isInclusive,
  isActive: draft.isActive,
});

/**
 * Server refusals on this screen. `FORBIDDEN` is the module guard
 * (`requireModule("settings")` — fulfillment and marketing never get here);
 * `UNPROCESSABLE_CONTENT` is a rate/tax the schema refuses after load.
 */
export const settingsErrorKey = (error: unknown): string => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const code = (error as { data?: { code?: unknown } }).data?.code;

    if (code === "FORBIDDEN") return "settings.error_forbidden";
    if (code === "NOT_FOUND") return "settings.error_not_found";
    if (code === "UNPROCESSABLE_CONTENT") return "settings.error_invalid";
  }

  return "settings.error_generic";
};

/** `settings_json` is public-only by contract; read a string field safely. */
export const paymentSettingOf = (settings: unknown, key: string): string => {
  if (typeof settings !== "object" || settings === null) return "";

  const value = (settings as Record<string, unknown>)[key];

  return typeof value === "string" ? value : "";
};
