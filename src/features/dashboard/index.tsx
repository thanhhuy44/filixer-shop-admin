import type { ReactNode } from "react";

import { RadioIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import type { Translate } from "@/i18n/context";
import type {
  DashboardSummaryOutput,
  OpsSummaryOutput,
} from "@/orpc/schema/dashboard";

import { DashboardFilter } from "./filter";
import type { DashboardQueryFlags } from "./model";
import { DashboardOps } from "./ops";
import { DashboardOverview } from "./overview";
import type { DashboardPeriod, DashboardSearch } from "./schema";

/**
 * `/admin` — §4.1 page assembly.
 *
 * Presentational on purpose: the route owns the queries, the role decision and
 * the navigation handlers; this file only decides what is on screen.
 *
 * The role decision arrives as the whole `flags` pair, never as one derived
 * boolean: `financial={flags.opsSummary}` would type-check (both are booleans)
 * and give an owner the state of the disabled query — a skeleton that never
 * resolves. One object cannot be half-swapped, and the page's read of
 * `flags.summary` is covered by the render tests below.
 */

/**
 * The members the page reads off a query, parameterised by the payload.
 *
 * The type parameter is not decoration: it is what keeps the two props apart.
 * With one shared interface of four fields, swapping the two values at the call
 * site still type-checks — the thing being swapped is a value, not a key — so a
 * fulfillment session would read the revenue query's state and sit on a
 * skeleton forever. Carrying `data` makes the two props mutually unassignable
 * and turns that swap into `TS2322`.
 *
 * Structural on purpose: the route hands its `UseQueryResult` objects down
 * untouched, so the page never sees the query client.
 */
export interface DashboardQueryState<TData> {
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly refetch: () => void;
  readonly data: TData | undefined;
}

export interface DashboardPageProps {
  readonly search: DashboardSearch;
  readonly flags: DashboardQueryFlags;
  readonly summary: DashboardSummaryOutput | null;
  readonly ops: OpsSummaryOutput | null;
  /**
   * Both query states, so **this** component picks the one that drives the
   * skeleton and the error card.
   *
   * The choice used to be inline in the route, where no test could see it: both
   * queries have the same four members, so inverting the pick type-checks and
   * leaves every test green. The damage is not cosmetic — a query with
   * `enabled: false` is `isPending` forever, so the wrong pick shows a skeleton
   * that never resolves and never shows the error card when the backend is
   * down. Here the pick is covered by render tests in `__test__/index.test.tsx`.
   */
  readonly summaryState: DashboardQueryState<DashboardSummaryOutput>;
  readonly opsState: DashboardQueryState<OpsSummaryOutput>;
  readonly locale: string;
  readonly t: Translate;
  readonly onPeriodChange: (period: DashboardPeriod) => void;
  readonly onCustomRangeChange: (from: string, to: string) => void;
  readonly onOpenInventory: (sku: string | null) => void;
  readonly onOpenOrder: (id: string) => void;
  readonly onOpenOrders: () => void;
  readonly onOpenPendingFulfillment: () => void;
}

export const DashboardPage = ({
  search,
  flags,
  summary,
  ops,
  summaryState,
  opsState,
  locale,
  t,
  onPeriodChange,
  onCustomRangeChange,
  onOpenInventory,
  onOpenOrder,
  onOpenOrders,
  onOpenPendingFulfillment,
}: DashboardPageProps): ReactNode => {
  const financial = flags.summary;

  const active = financial ? summaryState : opsState;

  const loading = active.isPending;
  const error = active.isError;
  const isRetrying = active.isFetching;

  const onRetry = (): void => {
    active.refetch();
  };

  return (
    <main data-testid="dashboard-page" className="flex flex-col gap-4 p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-foreground">
            {t("dashboard.title")}
          </h1>
          <p className="text-sm text-fg-secondary">{t("dashboard.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* The badge only claims "live" while a payload is actually on screen:
              during an outage the same badge would be a lie. */}
          {loading || error ? null : (
            <Badge
              variant="outline"
              data-testid="dashboard-live"
              className="border-success/40 bg-success-soft text-success"
            >
              <RadioIcon aria-hidden="true" className="size-3" />
              {t("dashboard.live")}
            </Badge>
          )}
          <DashboardFilter
            search={search}
            t={t}
            onPeriodChange={onPeriodChange}
            onCustomRangeChange={onCustomRangeChange}
          />
        </div>
      </header>

      {error ? (
        <BackendErrorCard t={t} onRetry={onRetry} isRetrying={isRetrying} />
      ) : financial ? (
        <DashboardOverview
          summary={summary}
          locale={locale}
          t={t}
          loading={loading}
          onOpenInventory={onOpenInventory}
          onOpenOrder={onOpenOrder}
          onOpenOrders={onOpenOrders}
          onOpenPendingFulfillment={onOpenPendingFulfillment}
        />
      ) : (
        <DashboardOps
          summary={ops}
          t={t}
          loading={loading}
          onOpenInventory={onOpenInventory}
          onOpenPendingFulfillment={onOpenPendingFulfillment}
          onOpenOrders={onOpenOrders}
        />
      )}
    </main>
  );
};
