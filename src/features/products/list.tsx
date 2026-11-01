import type { ReactNode } from "react";

import { MoreHorizontalIcon, PackageIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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

import type { Product } from "./model";
import { formatPriceRange, isLowStock, STATUS_TONE } from "./model";

/**
 * Product table — TASK-2.3 / wireframe `03-product-list.svg`.
 *
 * Rows are a hard 40px: `h-10` on the row and `py-0` on every cell, one line per
 * cell (title + SKU inline, thumbnail 36x36), so nothing can stretch them.
 * SKUs and prices use `font-mono` (Geist Mono) as the spec asks.
 */

export interface ProductListProps {
  readonly products: readonly Product[];
  readonly selection: readonly string[];
  readonly loading?: boolean;
  readonly t: (key: string) => string;
  readonly onToggle: (id: string) => void;
  readonly onToggleAll: () => void;
  /**
   * Required on purpose: optional props let `ProductsPage` forget to pass them
   * and the menu items silently did nothing (they also used `onSelect`, which
   * Base UI 1.9.0 `Menu.Item` does not have).
   */
  readonly onEdit: (product: Product) => void;
  readonly onArchive: (product: Product) => void;
  readonly onDelete: (product: Product) => void;
  readonly onCreate?: () => void;
}

const SKELETON_ROWS = 5;

export const ProductList = ({
  products,
  selection,
  loading = false,
  t,
  onToggle,
  onToggleAll,
  onEdit,
  onArchive,
  onDelete,
  onCreate,
}: ProductListProps): ReactNode => {
  if (loading) {
    return (
      <div data-testid="product-list-skeleton" className="flex flex-col">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <div
            key={index}
            className="flex h-10 items-center gap-3 border-b border-border px-2"
          >
            <Skeleton className="size-4" />
            <Skeleton className="size-9 rounded-md" />
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="ml-auto h-3.5 w-24" />
          </div>
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <Empty data-testid="product-list-empty">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <PackageIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>{t("products.empty_title")}</EmptyTitle>
          <EmptyDescription>{t("products.empty_body")}</EmptyDescription>
        </EmptyHeader>
        {onCreate ? (
          <Button onClick={onCreate}>{t("products.empty_cta")}</Button>
        ) : null}
      </Empty>
    );
  }

  const allSelected =
    products.length > 0 &&
    products.every((product) => selection.includes(product.id));

  return (
    <Table data-testid="product-list">
      <TableHeader>
        <TableRow className="h-10">
          <TableHead className="h-10 w-10 py-0">
            <Checkbox
              checked={allSelected}
              onCheckedChange={onToggleAll}
              aria-label={t("products.select_all")}
            />
          </TableHead>
          <TableHead className="h-10 py-0">
            {t("products.column_product")}
          </TableHead>
          <TableHead className="h-10 py-0">
            {t("products.column_status")}
          </TableHead>
          <TableHead className="h-10 py-0">
            {t("products.column_inventory")}
          </TableHead>
          <TableHead className="h-10 py-0 text-right">
            {t("products.column_price")}
          </TableHead>
          <TableHead className="h-10 py-0">
            {t("products.column_category")}
          </TableHead>
          <TableHead
            className="h-10 w-10 py-0"
            aria-label={t("products.column_actions")}
          />
        </TableRow>
      </TableHeader>
      <TableBody>
        {products.map((product) => {
          const low = isLowStock(product.inventory);

          return (
            <TableRow
              key={product.id}
              className="h-10"
              data-testid={`product-row-${product.id}`}
            >
              <TableCell className="h-10 py-0">
                <Checkbox
                  checked={selection.includes(product.id)}
                  onCheckedChange={() => onToggle(product.id)}
                  aria-label={t("products.select_row")}
                />
              </TableCell>
              <TableCell className="h-10 py-0">
                <div className="flex min-w-0 items-center gap-2">
                  {product.thumbnailUrl ? (
                    <img
                      src={product.thumbnailUrl}
                      alt=""
                      className="size-9 rounded-md object-cover"
                    />
                  ) : (
                    <div className="flex size-9 items-center justify-center rounded-md bg-surface-raised">
                      <PackageIcon
                        aria-hidden="true"
                        className="size-4 text-fg-secondary"
                      />
                    </div>
                  )}
                  <span className="truncate text-sm font-medium">
                    {product.title}
                  </span>
                  <span className="truncate font-mono text-xs text-fg-secondary">
                    {product.sku}
                  </span>
                </div>
              </TableCell>
              <TableCell className="h-10 py-0">
                <Badge className={STATUS_TONE[product.status]}>
                  {t(`products.status.${product.status}`)}
                </Badge>
              </TableCell>
              <TableCell
                className={`h-10 py-0 font-mono text-xs ${
                  low ? "text-warning" : "text-fg-secondary"
                }`}
              >
                {product.inventory}
                {low ? (
                  <span className="ml-1">{t("products.low_stock")}</span>
                ) : null}
              </TableCell>
              <TableCell className="h-10 py-0 text-right font-mono text-xs">
                {formatPriceRange(product.priceMin, product.priceMax)}
              </TableCell>
              <TableCell className="h-10 py-0 text-xs text-fg-secondary">
                {product.category}
              </TableCell>
              <TableCell className="h-10 py-0">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("products.actions_for")}
                      />
                    }
                  >
                    <MoreHorizontalIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={() => onEdit(product)}>
                      {t("products.action_edit")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onArchive(product)}>
                      {t("products.action_archive")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onDelete(product)}>
                      {t("products.action_delete")}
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
