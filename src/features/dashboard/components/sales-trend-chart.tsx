import { useState } from "react";
import type { ReactNode } from "react";

import { ChartColumnIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardSalesTrendItem } from "@/orpc/schema/dashboard";

import { formatMoney, scaleBars } from "../model";

/**
 * §4.1 revenue trend — the 2/3 half of the telemetry row.
 *
 * Drawn with plain elements instead of a charting dependency: the payload is a
 * fixed-length bucket list (24 hourly buckets for `today`, one per day
 * otherwise) and the only interaction the spec asks for is a hover tooltip and
 * a series switch. Adding a chart library for that would be a dependency the
 * rest of the app never uses.
 *
 * The plot is a **fixed `h-[260px]`** and the skeleton is the same height, so
 * the cards under it cannot move when the data lands (CLS < 0.05).
 *
 * The series toggle switches which number the bars represent; the other number
 * stays in the bucket's accessible label, so switching never hides a value.
 */

const PLOT_HEIGHT = 180;

const MIN_BAR_HEIGHT = 2;

/** With 30 daily buckets the labels collide, so only every Nth one is drawn. */
const LABEL_STRIDE = 5;

type TrendSeries = "revenue" | "orders";

export interface SalesTrendChartProps {
  readonly items: readonly DashboardSalesTrendItem[];
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly loading?: boolean;
}

export const SalesTrendChart = ({
  items,
  locale,
  t,
  loading = false,
}: SalesTrendChartProps): ReactNode => {
  const [series, setSeries] = useState<TrendSeries>("revenue");

  const values = items.map((item) =>
    series === "revenue" ? item.grossSales : item.orderCount,
  );
  const heights = scaleBars(values, PLOT_HEIGHT, MIN_BAR_HEIGHT);

  return (
    <Card data-testid="sales-trend-card" className="lg:col-span-2">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t("dashboard.trend_title")}</CardTitle>
        <div
          role="group"
          aria-label={t("dashboard.trend_series")}
          className="flex items-center gap-1"
        >
          <Button
            size="xs"
            variant={series === "revenue" ? "secondary" : "ghost"}
            aria-pressed={series === "revenue"}
            data-testid="trend-series-revenue"
            onClick={() => setSeries("revenue")}
          >
            {t("dashboard.trend_revenue")}
          </Button>
          <Button
            size="xs"
            variant={series === "orders" ? "secondary" : "ghost"}
            aria-pressed={series === "orders"}
            data-testid="trend-series-orders"
            onClick={() => setSeries("orders")}
          >
            {t("dashboard.trend_orders")}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div
          data-testid="sales-trend"
          data-series={series}
          className="flex h-[260px] w-full items-end gap-1"
        >
          {loading ? (
            <div className="flex h-full w-full items-end gap-1">
              {Array.from({ length: 12 }, (_, index) => (
                <Skeleton
                  key={index}
                  className="flex-1"
                  // Deterministic ladder so the placeholder reads as a chart and
                  // not as a random row of blocks.
                  style={{ height: `${40 + ((index * 37) % 140)}px` }}
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <Empty data-testid="sales-trend-empty" className="h-full">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ChartColumnIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>{t("dashboard.trend_empty_title")}</EmptyTitle>
                <EmptyDescription>
                  {t("dashboard.trend_empty_body")}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            items.map((item, index) => (
              <div
                key={item.date}
                data-testid="trend-bucket"
                role="img"
                aria-label={`${item.label}: ${formatMoney(item.grossSales, locale)} · ${item.orderCount}`}
                className="flex h-full flex-1 flex-col justify-end gap-1"
              >
                <div
                  data-testid="trend-bar"
                  data-value={values[index]}
                  className={`w-full rounded-t-sm ${series === "revenue" ? "bg-chart-1" : "bg-chart-2"}`}
                  style={{ height: `${heights[index] ?? 0}px` }}
                />
                <span className="h-3 truncate text-center text-2xs text-muted-foreground">
                  {index % LABEL_STRIDE === 0 ? item.label : ""}
                </span>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
};
