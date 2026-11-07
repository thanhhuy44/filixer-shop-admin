import type { ReactNode } from "react";
import { useDeferredValue, useState } from "react";

import { useQuery } from "@tanstack/react-query";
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
import { orpc } from "@/orpc/client";

/**
 * Target picker for a scoped discount — the missing half of §4.6
 * `specific_collections` / `specific_products`.
 *
 * Two procedures already existed (`collections.list`, `products.list`); this is
 * UI only. The search term is deferred rather than debounced: `useDeferredValue`
 * keeps typing responsive without an effect, and the list query is the same one
 * the collections/products screens use.
 *
 * The dialog never invents labels: rows come from the query, and the caller only
 * stores ids, so an id whose row is not in the current page simply does not show
 * a name anywhere — no uuid chips pretending to be titles.
 */

export type TargetScope = "specific_collections" | "specific_products";

export interface TargetPickerProps {
  readonly open: boolean;
  readonly scope: TargetScope;
  readonly selected: readonly string[];
  readonly t: (key: string) => string;
  readonly onClose: () => void;
  readonly onChange: (ids: readonly string[]) => void;
}

const PAGE_SIZE = 50;

export const TargetPicker = ({
  open,
  scope,
  selected,
  t,
  onClose,
  onChange,
}: TargetPickerProps): ReactNode => {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const isCollections = scope === "specific_collections";

  const collections = useQuery({
    ...orpc.collections.list.queryOptions({
      input: {
        page: 1,
        limit: PAGE_SIZE,
        q: deferredQuery,
        type: "all",
        status: "all",
      },
    }),
    enabled: open && isCollections,
    retry: false,
  });

  const products = useQuery({
    ...orpc.products.list.queryOptions({
      input: { page: 1, limit: PAGE_SIZE, q: deferredQuery, status: "all" },
    }),
    enabled: open && !isCollections,
    retry: false,
  });

  const rows: readonly { id: string; label: string; hint: string }[] =
    isCollections
      ? (collections.data?.items ?? []).map((item) => ({
          id: item.id,
          label: item.title,
          hint: `${item.productCount} ${t("discounts.picker_products")}`,
        }))
      : (products.data?.items ?? []).map((item) => ({
          id: item.id,
          label: item.title,
          hint: item.sku,
        }));

  const loading = isCollections ? collections.isPending : products.isPending;

  const toggle = (id: string): void => {
    onChange(
      selected.includes(id)
        ? selected.filter((value) => value !== id)
        : [...selected, id],
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent data-testid="target-picker" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isCollections
              ? t("discounts.picker_title_collections")
              : t("discounts.picker_title_products")}
          </DialogTitle>
          <DialogDescription>
            {t("discounts.picker_description")}
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-fg-secondary"
          />
          <Input
            data-testid="target-picker-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t("discounts.picker_search")}
            placeholder={t("discounts.picker_search")}
            className="pl-8"
          />
        </div>

        <div
          data-testid="target-picker-list"
          className="flex max-h-72 flex-col gap-1 overflow-y-auto"
        >
          {loading ? (
            <p className="text-xs text-fg-secondary">
              {t("discounts.picker_loading")}
            </p>
          ) : rows.length === 0 ? (
            <p
              data-testid="target-picker-empty"
              className="text-xs text-fg-secondary"
            >
              {t("discounts.picker_empty")}
            </p>
          ) : (
            rows.map((row) => (
              <label
                key={row.id}
                data-testid={`target-option-${row.id}`}
                className="flex cursor-pointer items-center gap-2 rounded px-1 py-1.5 text-sm hover:bg-muted"
              >
                <Checkbox
                  checked={selected.includes(row.id)}
                  onCheckedChange={() => toggle(row.id)}
                  aria-label={row.label}
                />
                <span className="flex-1 truncate">{row.label}</span>
                <span className="font-mono text-xs text-fg-secondary">
                  {row.hint}
                </span>
              </label>
            ))
          )}
        </div>

        <DialogFooter>
          <span
            data-testid="target-picker-count"
            className="mr-auto text-xs text-fg-secondary"
          >
            {t("discounts.picker_selected")}: {selected.length}
          </span>
          <Button data-testid="target-picker-done" onClick={onClose}>
            {t("discounts.picker_done")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
