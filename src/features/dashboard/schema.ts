/**
 * §4.1 URL contract for `/admin` — the time window every dashboard widget is
 * read through.
 *
 * The rules are **not** re-written here: `dashboardSearchSchema` in
 * `src/orpc/schema/dashboard.ts` already owns the presets, the custom-range
 * checks (both ends present, `from <= to`, at most 366 days) and the transform
 * that drops `from`/`to` for a preset so one period cannot produce two cache
 * keys. A second copy on the client would be a second contract that silently
 * drifts from the server's.
 */
import { dashboardSearchSchema } from "@/orpc/schema/dashboard";

export const DASHBOARD_PERIODS = ["today", "7d", "30d", "custom"] as const;

export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

export const DASHBOARD_PERIOD_KEYS: Record<DashboardPeriod, string> = {
  today: "dashboard.period.today",
  "7d": "dashboard.period.7d",
  "30d": "dashboard.period.30d",
  custom: "dashboard.period.custom",
};

/** The contract's own default, so a bare `/admin` URL stays a bare URL. */
export const DASHBOARD_SEARCH_DEFAULTS = { period: "7d" } as const;

export interface DashboardSearch {
  readonly period?: DashboardPeriod;
  readonly from?: string;
  readonly to?: string;
}

/**
 * TanStack reads a required search field as "every navigation to this route
 * must carry search", which would force the two existing `to: "/admin"`
 * redirects (sign-in and `/`) to restate the default preset. The contract always
 * resolves a period, so the type leaves it optional and this helper is the one
 * place that fills it in.
 */
export const resolvePeriod = (search: DashboardSearch): DashboardPeriod =>
  search.period ?? DASHBOARD_SEARCH_DEFAULTS.period;

/**
 * The route's `validateSearch`.
 *
 * A URL that fails the contract — `?period=custom` with one end, `from > to`, a
 * range wider than a year — falls back to the default preset instead of
 * throwing. A stale or hand-edited link must open the dashboard; a router error
 * page would hide the fact that the numbers are simply back to the default
 * window.
 */
export const dashboardSearchFrom = (
  search: Record<string, unknown>,
): DashboardSearch => {
  const parsed = dashboardSearchSchema.safeParse(search);

  if (!parsed.success) return { period: DASHBOARD_SEARCH_DEFAULTS.period };

  const { period, from, to } = parsed.data;

  if (period === "custom" && from !== undefined && to !== undefined) {
    return { period, from, to };
  }

  return { period };
};
