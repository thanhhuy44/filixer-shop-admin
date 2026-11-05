/**
 * Dashboard domain model (§4.1) — pure helpers only, no React, no queries.
 *
 * The one rule worth spelling out: **which procedure the page may call**.
 * `dashboard.summary` is guarded by `requireFinancialView`, which reads
 * `canViewFinancials` from `src/orpc/rbac.ts`; that function is imported here
 * rather than re-written, so the client cannot drift into asking for money on
 * behalf of a role the server would answer with 403.
 */
import { canViewFinancials } from "@/orpc/rbac";
import type { StaffRole } from "@/orpc/rbac";
import type { DashboardLowStockItem } from "@/orpc/schema/dashboard";

export const dashboardUsesFinancials = (role: StaffRole): boolean =>
  canViewFinancials(role);

/**
 * The two `enabled` flags for the two procedures, as a **pair**.
 *
 * The route derived the second flag with `!financial`, and that `!` was the one
 * line no gate could catch: both flags are booleans, so swapping them
 * type-checks, and the page tests still pass because the page receives
 * `financial` as a prop instead of deciding it. Only an end-to-end run would
 * notice a fulfillment session asking for revenue. Returning the pair from one
 * place removes the operator that could be inverted — and a test can now assert
 * "exactly one is true, never both, never neither" for every role without a
 * router harness.
 */
export interface DashboardQueryFlags {
  readonly summary: boolean;
  readonly opsSummary: boolean;
}

export const dashboardQueryFlags = (role: StaffRole): DashboardQueryFlags =>
  dashboardUsesFinancials(role)
    ? { summary: true, opsSummary: false }
    : { summary: false, opsSummary: true };

/**
 * Which of the two query results the page reads its loading/error state from.
 *
 * Written as a named-pair helper for two reasons, both measured as holes before
 * this existed:
 *
 * 1. **The condition is testable.** Inlined as `flags.summary ? summaryQuery :
 *    opsQuery`, inverting it type-checks and leaves every test green — and the
 *    consequence is not cosmetic: a query with `enabled: false` is `isPending`
 *    forever, so the wrong pick shows a skeleton that never resolves and hides
 *    the error card when the backend is down.
 * 2. **The two values cannot be swapped.** They arrive under the names
 *    `summary` and `ops` and carry different types, so exchanging them is a
 *    compile error rather than a silent mis-wire.
 */
export interface DashboardQueryPair<TSummary, TOps> {
  readonly summary: TSummary;
  readonly ops: TOps;
}

export const activeDashboardQuery = <TSummary, TOps>(
  flags: DashboardQueryFlags,
  queries: DashboardQueryPair<TSummary, TOps>,
): TSummary | TOps => (flags.summary ? queries.summary : queries.ops);

const INTL_LOCALE: Record<string, string> = {
  vi: "vi-VN",
  en: "en-US",
};

const intlLocale = (locale: string): string => INTL_LOCALE[locale] ?? "vi-VN";

/**
 * Money columns arrive in two shapes: the aggregate KPIs are numbers, the order
 * rows keep the contract's numeric string (`"420000.00"`). One formatter takes
 * both so a row and a KPI can never disagree about grouping or the unit suffix.
 */
export const formatMoney = (value: number | string, locale: string): string => {
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  const safe = Number.isFinite(parsed) ? parsed : 0;

  return `${new Intl.NumberFormat(intlLocale(locale)).format(safe)} ₫`;
};

/**
 * §4.1 order queue, column 2. Absolute `dd/MM/yyyy, HH:mm`, not the spec's
 * "Hôm nay, 14:20": a relative day label is computed from the clock at render
 * time, so a server render and a hydration minutes later can disagree — and the
 * operator reading "Hôm nay" at 00:05 about yesterday's order would be wrong
 * twice over.
 */
export const formatOrderDate = (iso: string, locale: string): string => {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

/** §4.1 stock card: the threshold the server already filters by (`<= 5`). */
export const LOW_STOCK_THRESHOLD = 5;

export type StockTone = "out" | "low";

export const stockTone = (quantity: number): StockTone =>
  quantity <= 0 ? "out" : "low";

export const STOCK_TONE_CLASS: Record<StockTone, string> = {
  out: "border-destructive/40 bg-destructive-soft text-destructive",
  low: "border-warning/40 bg-warning-soft text-warning",
};

export const stockLabelKey = (quantity: number): string =>
  quantity <= 0 ? "dashboard.stock_out" : "dashboard.stock_low";

/**
 * "Áo Thun Basic — Trắng / M". The variant title is nullable in the contract
 * (a product with no options), so a bare product title must not render a
 * dangling separator.
 */
export const variantLabel = (item: DashboardLowStockItem): string =>
  item.variantTitle === null ||
  item.variantTitle === undefined ||
  item.variantTitle === ""
    ? item.productTitle
    : `${item.productTitle} — ${item.variantTitle}`;

/**
 * Bar heights for the trend chart, as pixel heights.
 *
 * `minHeight` exists because a bucket with a single small order next to a
 * 100× larger day would otherwise round to 0px and read as "no sales" — the
 * tooltip would contradict a bar the user cannot see.
 */
export const scaleBars = (
  values: readonly number[],
  plotHeight: number,
  minHeight = 2,
): number[] => {
  const max = values.reduce((best, value) => (value > best ? value : best), 0);

  if (max <= 0) return values.map(() => 0);

  return values.map((value) => {
    if (value <= 0) return 0;
    return Math.max(minHeight, Math.round((value / max) * plotHeight));
  });
};

/**
 * Order statuses reach the UI as plain strings (the dashboard payload does not
 * narrow them to an enum), so an unknown value is shown as-is instead of
 * rendering a missing i18n key.
 */
const KNOWN_FINANCIAL = [
  "pending",
  "paid",
  "partially_refunded",
  "refunded",
] as const;

const KNOWN_FULFILLMENT = [
  "unfulfilled",
  "partially_fulfilled",
  "fulfilled",
] as const;

const FINANCIAL_TONE: Record<string, string> = {
  pending: "border-warning/40 bg-warning-soft text-warning",
  paid: "border-success/40 bg-success-soft text-success",
  partially_refunded: "border-warning/40 bg-warning-soft text-warning",
  refunded: "border-border bg-muted text-muted-foreground",
};

const FULFILLMENT_TONE: Record<string, string> = {
  unfulfilled: "border-border bg-surface-raised text-fg-secondary",
  partially_fulfilled: "border-accent/40 bg-accent-soft text-accent",
  fulfilled: "border-success/40 bg-success-soft text-success",
};

const NEUTRAL_TONE = "border-border bg-muted text-muted-foreground";

export const financialTone = (status: string): string =>
  FINANCIAL_TONE[status] ?? NEUTRAL_TONE;

export const fulfillmentTone = (status: string): string =>
  FULFILLMENT_TONE[status] ?? NEUTRAL_TONE;

export const financialLabel = (
  status: string,
  t: (key: string) => string,
): string =>
  (KNOWN_FINANCIAL as readonly string[]).includes(status)
    ? t(`dashboard.financial.${status}`)
    : status;

export const fulfillmentLabel = (
  status: string,
  t: (key: string) => string,
): string =>
  (KNOWN_FULFILLMENT as readonly string[]).includes(status)
    ? t(`dashboard.fulfillment.${status}`)
    : status;
