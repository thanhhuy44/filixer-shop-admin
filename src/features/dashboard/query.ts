/**
 * Single source of truth for the two dashboard queries (§4.1).
 *
 * Both procedures take the same window contract; only the payload differs, and
 * the guard differs with it (`requireFinancialView` vs `requireModule`). The
 * route picks one and never sees `orpc.dashboard.*` itself, so a renamed input
 * field cannot leave a cache entry nobody reads.
 */
import { orpc } from "@/orpc/client";

import type { DashboardQueryFlags } from "./model";
import { resolvePeriod } from "./schema";
import type { DashboardSearch } from "./schema";

/**
 * Only the fields the selected preset actually reads are sent.
 *
 * The contract's transform already drops `from`/`to` for `today`/`7d`/`30d`, but
 * sending them anyway would split the cache between "default" and "explicitly
 * the default" for one and the same window. For `custom` both ends are always
 * present — `schema.ts` refuses to build that search otherwise.
 */
interface DashboardInput {
  readonly period: DashboardSearch["period"];
  readonly from?: string;
  readonly to?: string;
}

const dashboardInput = (search: DashboardSearch): DashboardInput => {
  const period = resolvePeriod(search);

  return period === "custom" &&
    search.from !== undefined &&
    search.to !== undefined
    ? { period: "custom", from: search.from, to: search.to }
    : { period };
};

/**
 * Both factories take the **same flags pair** and each reads its own field, so
 * a call site never passes a bare boolean that could be handed to the wrong
 * procedure. A fulfillment session must never fire `summary` at all — the 403
 * it would get is not an error state, it is the wrong request.
 *
 * `retry: false` for the same reason the campaign lists use it: a 403 does not
 * become a 200 on the third attempt, so retries only delay the state the user
 * ends up seeing.
 */
export const dashboardSummaryQueryOptions = (
  search: DashboardSearch,
  flags: DashboardQueryFlags,
) => ({
  ...orpc.dashboard.summary.queryOptions({ input: dashboardInput(search) }),
  retry: false,
  enabled: flags.summary,
});

export const dashboardOpsSummaryQueryOptions = (
  search: DashboardSearch,
  flags: DashboardQueryFlags,
) => ({
  ...orpc.dashboard.opsSummary.queryOptions({ input: dashboardInput(search) }),
  retry: false,
  enabled: flags.opsSummary,
});
