import type { ReactNode } from "react";

import {
  AlertTriangleIcon,
  BoxesIcon,
  MoreHorizontalIcon,
  PackageIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { InventoryLevelItem } from "@/orpc/schema/inventory";

import type { StockLevel } from "./model";
import { STOCK_LEVEL_TONE, stockLevelOf } from "./model";

/**
 * Inventory level table — Screen 11 in `.claude/specs/shop-admin-design.md`
 * §4.11. Rows are a hard 40px (`h-10` on the row, `py-0` on every cell) and the
 * two quantity columns are right-aligned monospace, because the eye scans this
 * grid for numbers, not prose.
 *
 * The available column carries the stock level: plain text when healthy, a
 * warning badge at or below the threshold, destructive at zero, and a filled
 * destructive badge when negative — negative means the ledger disagrees with the
 * warehouse, which must not look like a normal zero.
 */

export interface InventoryListProps {
  readonly items: readonly InventoryLevelItem[];
  /** locationId -> display name, from `listLocations`; the level rows only carry the id. */
  readonly locationLabels: Readonly<Record<string, string>>;
  readonly loading?: boolean;
  /** True when a search or filter is applied, so "no results" can offer "clear". */
  readonly hasFilters?: boolean;
  readonly t: (key: string) => string;
  readonly onClearFilters?: () => void;
  readonly onAdjust?: (item: InventoryLevelItem) => void;
  readonly onTransfer?: (item: InventoryLevelItem) => void;
}

const SKELETON_ROWS = 5;

const availableBadge = (level: StockLevel, t: (key: string) => string) => {
  const tone = STOCK_LEVEL_TONE[level];

  if (!tone) return null;

  return (
    <Badge
      variant="outline"
      data-stock-level={level}
      className={`justify-end gap-1 rounded-full px-2 py-0.5 font-mono text-xs font-semibold ${tone}`}
    >
      {level === "low" ? (
        <AlertTriangleIcon aria-hidden="true" size={12} />
      ) : null}
      {t(`inventory.stock_level.${level}`)}
    </Badge>
  );
};

export const InventoryList = ({
  items,
  locationLabels,
  loading = false,
  hasFilters = false,
  t,
  onClearFilters,
  onAdjust,
  onTransfer,
}: InventoryListProps): ReactNode => {
  if (loading) {
    return (
      <div data-testid="inventory-loading" className="flex flex-col gap-2 p-4">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <Empty data-testid="inventory-empty">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BoxesIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            {t(
              hasFilters
                ? "inventory.no_results_title"
                : "inventory.empty_title",
            )}
          </EmptyTitle>
          <EmptyDescription>
            {t(
              hasFilters ? "inventory.no_results_body" : "inventory.empty_body",
            )}
          </EmptyDescription>
        </EmptyHeader>
        {hasFilters && onClearFilters ? (
          <Button variant="outline" onClick={onClearFilters}>
            {t("inventory.clear_filters")}
          </Button>
        ) : null}
      </Empty>
    );
  }

  return (
    <Table data-testid="inventory-table">
      <TableHeader>
        <TableRow className="h-10 py-0">
          <TableHead className="py-0">{t("inventory.col_product")}</TableHead>
          <TableHead className="py-0">{t("inventory.col_sku")}</TableHead>
          <TableHead className="py-0">{t("inventory.col_location")}</TableHead>
          <TableHead className="py-0 text-right">
            {t("inventory.col_committed")}
          </TableHead>
          <TableHead className="py-0 text-right">
            {t("inventory.col_available")}
          </TableHead>
          <TableHead className="py-0 text-right">
            {t("inventory.col_actions")}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          const level = stockLevelOf(item.available);

          return (
            <TableRow
              key={item.id}
              data-testid="inventory-row"
              data-stock-level={level}
              className="h-10 py-0"
            >
              <TableCell className="py-0">
                <div className="flex items-center gap-2">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt=""
                      width={32}
                      height={32}
                      className="size-8 rounded-md border border-border/40 bg-muted object-cover"
                    />
                  ) : (
                    <span className="flex size-8 items-center justify-center rounded-md border border-border/40 bg-muted">
                      <PackageIcon
                        aria-hidden="true"
                        className="size-4 text-fg-secondary"
                      />
                    </span>
                  )}
                  <span className="max-w-[240px] truncate text-sm font-semibold text-foreground">
                    {item.productTitle}
                  </span>
                  {item.variantLabel ? (
                    <Badge
                      variant="outline"
                      className="rounded border-border bg-muted px-1.5 py-0.5 text-xs font-normal text-fg-secondary"
                    >
                      {item.variantLabel}
                    </Badge>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="py-0">
                <span className="font-mono text-xs font-medium text-foreground">
                  {item.sku}
                </span>
                {item.barcode ? (
                  <span className="ml-2 font-mono text-xs text-muted-foreground">
                    {item.barcode}
                  </span>
                ) : null}
              </TableCell>
              <TableCell className="py-0">
                <Badge
                  variant="outline"
                  className="rounded border-border bg-surface-raised px-2 py-0.5 text-xs font-medium text-fg-secondary"
                >
                  {locationLabels[item.locationId] ??
                    t("inventory.multi_location")}
                </Badge>
              </TableCell>
              <TableCell className="py-0 pr-4 text-right font-mono text-xs text-fg-secondary">
                {item.committed}
              </TableCell>
              <TableCell className="py-0 text-right">
                <span className="font-mono text-sm font-semibold text-foreground">
                  {item.available}
                </span>
                {availableBadge(level, t)}
              </TableCell>
              <TableCell className="py-0 text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t("inventory.row_actions")}
                      />
                    }
                  >
                    <MoreHorizontalIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onAdjust?.(item)}>
                      {t("inventory.row_adjust")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onTransfer?.(item)}>
                      {t("inventory.row_transfer")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};
