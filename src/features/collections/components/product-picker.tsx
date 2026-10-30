import type { ReactNode } from "react";

import { SearchIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Translate } from "@/i18n/context";

/**
 * Manual-collection product picker — spec §4.10, card 3B.
 *
 * Presentational: rows, the search term, the current selection and the confirm
 * action are all props, so the route owns `listProducts` and the selection
 * state. Rows already in the collection are listed but cannot be selected
 * again, which is the honest thing to show instead of hiding them and leaving
 * the user wondering where a product went.
 */

export interface PickerProduct {
  readonly id: string;
  readonly title: string;
  readonly sku: string;
  readonly priceMin: number;
  readonly thumbnailUrl?: string | null;
}

export interface ProductPickerProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly t: Translate;
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly products: readonly PickerProduct[];
  readonly selected: readonly string[];
  readonly alreadyAdded: readonly string[];
  readonly loading?: boolean;
  readonly onToggle: (productId: string) => void;
  readonly onConfirm: () => void;
}

const formatPrice = (value: number): string =>
  `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

export const ProductPicker = ({
  open,
  onOpenChange,
  t,
  query,
  onQueryChange,
  products,
  selected,
  alreadyAdded,
  loading = false,
  onToggle,
  onConfirm,
}: ProductPickerProps): ReactNode => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-2xl" data-testid="product-picker">
      <DialogHeader>
        <DialogTitle>{t("collections.picker_title")}</DialogTitle>
        <DialogDescription>{t("collections.picker_body")}</DialogDescription>
      </DialogHeader>

      <div className="relative">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-secondary"
        />
        <Input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={t("collections.picker_search")}
          aria-label={t("collections.picker_search")}
          className="h-9 pl-8"
          data-testid="picker-search"
        />
      </div>

      <div className="max-h-80 overflow-y-auto rounded-md border border-border">
        {loading ? (
          <div className="flex flex-col gap-2 p-2" data-testid="picker-loading">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <p
            className="p-4 text-sm text-fg-secondary"
            data-testid="picker-empty"
          >
            {t("collections.picker_empty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="h-9 hover:bg-transparent">
                <TableHead className="w-10" />
                <TableHead>{t("collections.col_title")}</TableHead>
                <TableHead className="w-32 text-right">
                  {t("collections.column_price")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => {
                const added = alreadyAdded.includes(product.id);

                return (
                  <TableRow
                    key={product.id}
                    className="h-10 py-0"
                    data-testid={`picker-row-${product.id}`}
                  >
                    <TableCell className="py-0">
                      <Checkbox
                        checked={selected.includes(product.id) || added}
                        disabled={added}
                        onCheckedChange={() => onToggle(product.id)}
                        aria-label={product.title}
                        data-testid={`picker-toggle-${product.id}`}
                      />
                    </TableCell>
                    <TableCell className="py-0">
                      <div className="flex flex-col leading-tight">
                        <span className="truncate text-sm font-medium text-foreground">
                          {product.title}
                        </span>
                        <span className="truncate font-mono text-xs text-fg-secondary">
                          {added
                            ? t("collections.picker_already_added")
                            : product.sku}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="py-0 text-right font-mono text-xs">
                      {formatPrice(product.priceMin)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      <DialogFooter>
        <p className="mr-auto text-xs text-fg-secondary">
          {t("collections.picker_selected_prefix")} {selected.length}
        </p>
        <Button
          type="button"
          variant="ghost"
          onClick={() => onOpenChange(false)}
        >
          {t("collections.picker_cancel")}
        </Button>
        <Button
          type="button"
          onClick={onConfirm}
          disabled={selected.length === 0}
          data-testid="picker-confirm"
        >
          {t("collections.picker_add")}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
