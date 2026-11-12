import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { DashboardPage } from "@/features/dashboard";
import { dashboardQueryFlags } from "@/features/dashboard/model";
import {
  dashboardOpsSummaryQueryOptions,
  dashboardSummaryQueryOptions,
} from "@/features/dashboard/query";
import {
  DASHBOARD_SEARCH_DEFAULTS,
  dashboardSearchFrom,
} from "@/features/dashboard/schema";
import { INVENTORY_SEARCH_DEFAULTS } from "@/features/inventory/schema";
import { ORDER_SEARCH_DEFAULTS } from "@/features/orders/schema";
import { useStaff } from "@/features/shell/context";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";
import { orpc } from "@/orpc/client";
import type { StaffRole } from "@/orpc/rbac";

/**
 * `/admin` — Screen 1. The route owns the role decision, the query and every
 * navigation handler; the page itself is presentational.
 *
 * Only **one** of the two procedures is ever enabled. `dashboard.summary` is
 * guarded by `requireFinancialView`, so asking for it with a fulfillment
 * session would return a 403 the screen must not treat as an error — it is the
 * wrong request, not a failure. `dashboardQueryFlags` imports the same
 * `canViewFinancials` the server guard reads, so the two cannot disagree — and
 * it returns the flags as a pair, so there is no `!` here that could be
 * inverted without a single test noticing.
 */

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const staff = useStaff();
  const { t, locale } = useLocale();

  const flags = dashboardQueryFlags(staff.role);

  // Both factories receive the same pair and read their own field, so there is
  // no boolean at this call site that could be handed to the wrong procedure.
  const summaryQuery = useQuery(dashboardSummaryQueryOptions(search, flags));
  const opsQuery = useQuery(dashboardOpsSummaryQueryOptions(search, flags));

  return (
    <DashboardPage
      search={search}
      flags={flags}
      summary={summaryQuery.data ?? null}
      ops={opsQuery.data ?? null}
      locale={locale}
      t={t}
      summaryState={summaryQuery}
      opsState={opsQuery}
      onPeriodChange={(period) => {
        void navigate({
          to: "/admin",
          search: { period },
          replace: true,
        });
      }}
      onCustomRangeChange={(from, to) => {
        void navigate({
          to: "/admin",
          search: { period: "custom", from, to },
          replace: true,
        });
      }}
      onOpenInventory={(sku) => {
        // The other screens own their URL contract, so their defaults are
        // imported rather than restated: a changed page size there must not
        // leave this link pointing at a stale one.
        void navigate({
          to: "/admin/inventory",
          search: { ...INVENTORY_SEARCH_DEFAULTS, q: sku ?? "" },
        });
      }}
      onOpenOrder={(id) => {
        void navigate({
          to: "/admin/orders/$orderId",
          params: { orderId: id },
        });
      }}
      onOpenOrders={() => {
        void navigate({
          to: "/admin/orders",
          search: ORDER_SEARCH_DEFAULTS,
        });
      }}
      onOpenPendingFulfillment={() => {
        void navigate({
          to: "/admin/orders",
          search: {
            ...ORDER_SEARCH_DEFAULTS,
            fulfillmentStatus: "unfulfilled",
          },
        });
      }}
    />
  );
};

/**
 * Only the field this loader reads. The entry itself is written by the
 * `_authed` layout's `staff.me` prefetch; narrowing here keeps the dashboard
 * route independent of the rest of that payload.
 */
interface CachedStaff {
  readonly staff: { readonly role: StaffRole };
}

export const Route = createFileRoute("/_authed/admin/")({
  validateSearch: dashboardSearchFrom,
  // The default period is resolved by `validateSearch`, so without this every
  // entry into `/admin` would write `?period=7d` into the URL.
  search: {
    middlewares: [stripSearchParams(DASHBOARD_SEARCH_DEFAULTS)],
  },
  loaderDeps: ({ search }) => search,
  /**
   * Which procedure the page may call is a role decision, and the role is
   * already in the cache from the layout's prefetch. Prefetching only the
   * allowed one keeps a fulfillment session from asking for revenue (403) —
   * the exact mistake `dashboardQueryFlags` exists to prevent.
   */
  loader: async ({ context, deps }) => {
    const staff = context.queryClient.getQueryData<CachedStaff>(
      orpc.staff.me.queryOptions().queryKey,
    );

    // No role yet means no session the guard would let through (or the dev
    // stub, which has no backend): there is nothing to prefetch.
    if (staff === undefined) return;

    const flags = dashboardQueryFlags(staff.staff.role);

    await prefetchRouteQuery(
      context.queryClient,
      flags.summary
        ? dashboardSummaryQueryOptions(deps, flags)
        : dashboardOpsSummaryQueryOptions(deps, flags),
    );
  },
  component: Page,
});
