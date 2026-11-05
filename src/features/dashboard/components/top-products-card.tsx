import type { ReactNode } from "react";

import { PackageIcon, TrendingUpIcon } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardTopProduct } from "@/orpc/schema/dashboard";

import { formatMoney } from "../model";

/**
 * §4.1 top selling products — rank, thumbnail, title, SKU, units and the
 * revenue that variant contributed in the selected window.
 *
 * The server returns at most five rows already ordered by units sold; this card
 * only numbers them. It never re-sorts: the rank the operator reads has to be
 * the rank the query decided, or two screens would disagree.
 */

const ROW_HEIGHT = "h-[54px]";

const SKELETON_ROWS = 5;

export interface TopProductsCardProps {
  readonly items: readonly DashboardTopProduct[];
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly loading?: boolean;
}

const rankLabel = (index: number): string => `#${index + 1}`;

export const TopProductsCard = ({
  items,
  locale,
  t,
  loading = false,
}: TopProductsCardProps): ReactNode => (
  <Card data-testid="top-products-card">
    <CardHeader>
      <CardTitle>{t("dashboard.top_title")}</CardTitle>
    </CardHeader>
    <CardContent className="p-0">
      {loading ? (
        <div className="flex flex-col">
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <div
              key={index}
              className={`flex ${ROW_HEIGHT} items-center gap-2 px-4`}
            >
              <Skeleton className="h-4 w-6 shrink-0" />
              <Skeleton className="size-8 shrink-0" />
              <div className="flex flex-1 flex-col gap-1">
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-2.5 w-20" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <Empty data-testid="top-products-empty" className="p-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TrendingUpIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{t("dashboard.top_empty_title")}</EmptyTitle>
            <EmptyDescription>{t("dashboard.top_empty_body")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul data-testid="top-products-list" className="flex flex-col">
          {items.map((item, index) => (
            <li
              key={item.variantId}
              data-testid="top-product-row"
              className={`flex ${ROW_HEIGHT} items-center gap-2 border-b border-border px-4 last:border-b-0`}
            >
              <span
                data-testid="top-product-rank"
                className="w-6 shrink-0 font-mono text-xs font-bold text-muted-foreground"
              >
                {rankLabel(index)}
              </span>

              {item.imageUrl === null || item.imageUrl === undefined ? (
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-raised text-muted-foreground"
                >
                  <PackageIcon className="size-4" />
                </span>
              ) : (
                <img
                  src={item.imageUrl}
                  alt=""
                  className="size-8 shrink-0 rounded-md object-cover"
                />
              )}

              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-xs font-semibold text-foreground">
                  {item.productTitle}
                </span>
                <span className="truncate font-mono text-2xs text-muted-foreground">
                  {item.sku ?? t("dashboard.stock_no_sku")}
                </span>
              </div>

              <span className="shrink-0 font-mono text-xs text-fg-secondary">
                {item.unitsSold} · {t("dashboard.top_units")}
              </span>
              <span className="w-28 shrink-0 text-right font-mono text-xs font-bold text-foreground">
                {formatMoney(item.totalRevenue, locale)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </CardContent>
  </Card>
);
