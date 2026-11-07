import type { ReactNode } from "react";

import { PackageIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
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
import type { DashboardLowStockItem } from "@/orpc/schema/dashboard";

import {
  STOCK_TONE_CLASS,
  stockLabelKey,
  stockTone,
  variantLabel,
} from "../model";

/**
 * §4.1 stock watchlist — the 1/3 half of the telemetry row, and the only
 * inventory surface a fulfillment session gets on this screen.
 *
 * The server already limits the list to `quantity <= 5` on active products, so
 * this card never re-filters: showing a row the server did not send, or hiding
 * one it did, would make the two disagree about what "low stock" means.
 *
 * Rows are 54px (`h-[54px]`) as the spec asks — this is a card list, not a
 * table, so the 40px table standard does not apply.
 */

const ROW_HEIGHT = "h-[54px]";

const SKELETON_ROWS = 4;

export interface LowStockListProps {
  readonly items: readonly DashboardLowStockItem[];
  readonly t: (key: string) => string;
  readonly loading?: boolean;
  /** Opens the inventory screen filtered to this SKU. Omitted = no action. */
  readonly onAdjust?: (sku: string | null) => void;
}

const StockRow = ({
  item,
  t,
  onAdjust,
}: {
  readonly item: DashboardLowStockItem;
  readonly t: (key: string) => string;
  readonly onAdjust?: (sku: string | null) => void;
}): ReactNode => {
  const tone = stockTone(item.inventoryQuantity);
  const location = item.locationName ?? t("dashboard.stock_no_location");
  const sku = item.sku ?? t("dashboard.stock_no_sku");

  return (
    <li
      data-testid="low-stock-row"
      className={`flex ${ROW_HEIGHT} items-center gap-2 border-b border-border px-4 last:border-b-0`}
    >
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
          {variantLabel(item)}
        </span>
        <span className="truncate font-mono text-2xs text-muted-foreground">
          {sku} • {location}
        </span>
      </div>

      <Badge
        variant="outline"
        data-testid="low-stock-badge"
        className={`shrink-0 text-2xs font-bold ${STOCK_TONE_CLASS[tone]}`}
      >
        {item.inventoryQuantity} · {t(stockLabelKey(item.inventoryQuantity))}
      </Badge>

      {onAdjust === undefined ? null : (
        <Button
          size="xs"
          variant="outline"
          data-testid="low-stock-adjust"
          onClick={() => onAdjust(item.sku ?? null)}
        >
          {t("dashboard.stock_adjust")}
        </Button>
      )}
    </li>
  );
};

export const LowStockList = ({
  items,
  t,
  loading = false,
  onAdjust,
}: LowStockListProps): ReactNode => (
  <Card data-testid="low-stock-card" className="flex flex-col">
    <CardHeader className="flex flex-row items-center justify-between gap-2">
      <CardTitle>{t("dashboard.stock_title")}</CardTitle>
      <Badge
        variant="outline"
        data-testid="low-stock-count"
        className="font-mono text-2xs"
      >
        {loading ? "—" : items.length}
      </Badge>
    </CardHeader>
    <CardContent className="flex-1 p-0">
      {loading ? (
        <div className="flex flex-col">
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <div
              key={index}
              className={`flex ${ROW_HEIGHT} items-center gap-2 px-4`}
            >
              <Skeleton className="size-8 shrink-0" />
              <div className="flex flex-1 flex-col gap-1">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-2.5 w-24" />
              </div>
              <Skeleton className="h-5 w-16" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <Empty data-testid="low-stock-empty" className="p-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PackageIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{t("dashboard.stock_empty_title")}</EmptyTitle>
            <EmptyDescription>
              {t("dashboard.stock_empty_body")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul data-testid="low-stock-list" className="flex flex-col">
          {items.map((item) => (
            <StockRow
              key={item.variantId}
              item={item}
              t={t}
              onAdjust={onAdjust}
            />
          ))}
        </ul>
      )}
    </CardContent>
  </Card>
);
