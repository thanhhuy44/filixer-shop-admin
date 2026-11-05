import type { ReactNode } from "react";

import { ArrowRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { OpsSummaryOutput } from "@/orpc/schema/dashboard";

import { KpiCard, KpiCardSkeleton } from "./components/kpi-card";
import { LowStockList } from "./components/low-stock-list";

/**
 * §4.1 operations dashboard body — fulfillment and marketing.
 *
 * Three widgets, and that is the whole screen: `dashboard.opsSummary` returns
 * `{ pendingFulfillment, totalOrders, lowStockItems }` and nothing else. The
 * financial widgets are **absent**, not hidden: no revenue card, no blurred
 * placeholder, no chart frame with a mask over it. A masked number is still a
 * number in the DOM, and a skeleton where a number used to be invites the user
 * to wait for data the server will never send them.
 *
 * The action on the pending card is the only thing a fulfillment session can do
 * from here: go to the unfulfilled order queue.
 */

export interface DashboardOpsProps {
  readonly summary: OpsSummaryOutput | null;
  readonly t: (key: string) => string;
  readonly loading?: boolean;
  readonly onOpenInventory: (sku: string | null) => void;
  readonly onOpenPendingFulfillment: () => void;
  readonly onOpenOrders: () => void;
}

export const DashboardOps = ({
  summary,
  t,
  loading = false,
  onOpenInventory,
  onOpenPendingFulfillment,
  onOpenOrders,
}: DashboardOpsProps): ReactNode => (
  <div data-testid="dashboard-ops" className="flex flex-col gap-4">
    <section
      aria-label={t("dashboard.ops_section")}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2"
    >
      {loading || summary === null ? (
        <>
          <KpiCardSkeleton testId="ops-pending-loading" />
          <KpiCardSkeleton testId="ops-orders-loading" />
        </>
      ) : (
        <>
          <KpiCard
            testId="ops-pending"
            valueTestId="ops-pending-value"
            tone="warning"
            label={t("dashboard.kpi_pending")}
            value={`${summary.pendingFulfillment} · ${t("dashboard.kpi_pending_unit")}`}
            hint={t("dashboard.kpi_pending_hint")}
            action={
              <Button
                size="xs"
                variant="outline"
                data-testid="ops-pending-action"
                onClick={onOpenPendingFulfillment}
              >
                {t("dashboard.kpi_pending_action")}
                <ArrowRightIcon aria-hidden="true" />
              </Button>
            }
          />
          <KpiCard
            testId="ops-orders"
            valueTestId="ops-orders-value"
            label={t("dashboard.kpi_orders")}
            value={summary.totalOrders}
            hint={t("dashboard.kpi_orders_hint")}
            action={
              <Button
                size="xs"
                variant="ghost"
                data-testid="ops-orders-action"
                onClick={onOpenOrders}
              >
                {t("dashboard.orders_all")}
                <ArrowRightIcon aria-hidden="true" />
              </Button>
            }
          />
        </>
      )}
    </section>

    <LowStockList
      items={summary?.lowStockItems ?? []}
      t={t}
      loading={loading}
      onAdjust={onOpenInventory}
    />
  </div>
);
