import type { ReactNode } from "react";

import { ArrowRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { DashboardSummaryOutput } from "@/orpc/schema/dashboard";

import { KpiCard, KpiCardSkeleton } from "./components/kpi-card";
import { LowStockList } from "./components/low-stock-list";
import { RecentOrdersTable } from "./components/recent-orders-table";
import { SalesTrendChart } from "./components/sales-trend-chart";
import { TopProductsCard } from "./components/top-products-card";
import { formatMoney } from "./model";

/**
 * §4.1 financial dashboard body — owner and manager only.
 *
 * This view exists **because the payload exists**: every widget below reads a
 * field of `dashboard.summary`, and a role that may not call that procedure
 * renders `ops.tsx` instead. Nothing here is hidden with CSS, because a blurred
 * number is still in the DOM.
 *
 * Layout is the spec's four rows: KPI strip, 2:1 telemetry split, order queue,
 * top products. Each row keeps its height while loading (skeleton placeholders
 * inside the same grid), which is what keeps CLS under the 0.05 budget.
 */

export interface DashboardOverviewProps {
  readonly summary: DashboardSummaryOutput | null;
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly loading?: boolean;
  readonly onOpenInventory: (sku: string | null) => void;
  readonly onOpenOrder: (id: string) => void;
  readonly onOpenOrders: () => void;
  readonly onOpenPendingFulfillment: () => void;
}

export const DashboardOverview = ({
  summary,
  locale,
  t,
  loading = false,
  onOpenInventory,
  onOpenOrder,
  onOpenOrders,
  onOpenPendingFulfillment,
}: DashboardOverviewProps): ReactNode => {
  const pending = summary?.pendingFulfillment ?? 0;

  return (
    <div data-testid="dashboard-overview" className="flex flex-col gap-4">
      <section
        aria-label={t("dashboard.kpi_section")}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {loading || summary === null ? (
          <>
            <KpiCardSkeleton testId="kpi-gross-loading" />
            <KpiCardSkeleton testId="kpi-orders-loading" />
            <KpiCardSkeleton testId="kpi-aov-loading" />
            <KpiCardSkeleton testId="kpi-pending-loading" />
          </>
        ) : (
          <>
            <KpiCard
              testId="kpi-gross"
              valueTestId="kpi-gross-value"
              label={t("dashboard.kpi_gross")}
              value={formatMoney(summary.grossSales, locale)}
              hint={t("dashboard.kpi_gross_hint")}
            />
            <KpiCard
              testId="kpi-orders"
              valueTestId="kpi-orders-value"
              label={t("dashboard.kpi_orders")}
              value={summary.totalOrders}
              hint={t("dashboard.kpi_orders_hint")}
            />
            <KpiCard
              testId="kpi-aov"
              valueTestId="kpi-aov-value"
              label={t("dashboard.kpi_aov")}
              value={formatMoney(summary.aov, locale)}
              hint={t("dashboard.kpi_aov_hint")}
            />
            <KpiCard
              testId="kpi-pending"
              valueTestId="kpi-pending-value"
              tone="warning"
              label={t("dashboard.kpi_pending")}
              value={`${pending} · ${t("dashboard.kpi_pending_unit")}`}
              hint={t("dashboard.kpi_pending_hint")}
              action={
                <Button
                  size="xs"
                  variant="outline"
                  data-testid="kpi-pending-action"
                  onClick={onOpenPendingFulfillment}
                >
                  {t("dashboard.kpi_pending_action")}
                  <ArrowRightIcon aria-hidden="true" />
                </Button>
              }
            />
          </>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SalesTrendChart
          items={summary?.salesTrend ?? []}
          locale={locale}
          t={t}
          loading={loading}
        />
        <LowStockList
          items={summary?.lowStockItems ?? []}
          t={t}
          loading={loading}
          onAdjust={onOpenInventory}
        />
      </section>

      <RecentOrdersTable
        items={summary?.recentOrders ?? []}
        locale={locale}
        t={t}
        loading={loading}
        onOpenOrder={onOpenOrder}
        onOpenAll={onOpenOrders}
      />

      <TopProductsCard
        items={summary?.topProducts ?? []}
        locale={locale}
        t={t}
        loading={loading}
      />
    </div>
  );
};
