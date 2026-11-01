import type { ReactNode } from "react";

import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { DiscountItem } from "@/orpc/schema/discount";

import { DiscountFilter } from "./filter";
import { DiscountList } from "./list";
import type { DiscountSearch } from "./schema";

/**
 * `/admin/discounts` — screen assembly (Screen 15 §4.15). No query here; the
 * route owns fetching so this stays a "put the pieces in order" component.
 *
 * The "+ Create discount" header action arrives with the editor (§4.6, next
 * slice): a button that navigates to a route that does not exist is the dead-UI
 * class this project keeps removing.
 */

export interface DiscountsPageProps {
  readonly search: DiscountSearch;
  readonly items: readonly DiscountItem[];
  readonly locale: string;
  readonly total: number;
  readonly totalPages: number;
  readonly loading?: boolean;
  readonly t: (key: string) => string;
  readonly onSearchChange: (value: string) => void;
  readonly onTypeChange: (value: DiscountSearch["type"]) => void;
  readonly onStatusChange: (value: DiscountSearch["status"]) => void;
  readonly onPageChange: (page: number) => void;
  readonly onClearFilters: () => void;
  readonly onCreate: () => void;
  readonly onView: (item: DiscountItem) => void;
}

export const DiscountsPage = ({
  search,
  items,
  locale,
  total,
  totalPages,
  loading = false,
  t,
  onSearchChange,
  onTypeChange,
  onStatusChange,
  onPageChange,
  onClearFilters,
  onCreate,
  onView,
}: DiscountsPageProps): ReactNode => {
  const hasFilters =
    search.q !== "" || search.type !== "" || search.status !== "";

  return (
    <main data-testid="discounts-page" className="flex flex-col gap-4 p-6">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-foreground">
            {t("discounts.title")}
          </h1>
          <p className="text-sm text-fg-secondary">{t("discounts.subtitle")}</p>
        </div>
        <Button data-testid="discounts-create" onClick={onCreate}>
          <PlusIcon aria-hidden="true" />
          {t("discounts.create")}
        </Button>
      </header>

      <DiscountFilter
        search={search}
        t={t}
        onSearchChange={onSearchChange}
        onTypeChange={onTypeChange}
        onStatusChange={onStatusChange}
      />

      <div className="rounded-lg border border-border bg-card">
        <DiscountList
          items={items}
          locale={locale}
          loading={loading}
          hasFilters={hasFilters}
          t={t}
          onClearFilters={onClearFilters}
          onView={onView}
        />
      </div>

      {items.length > 0 ? (
        <div className="flex items-center justify-between text-xs text-fg-secondary">
          <span data-testid="discounts-total">
            {t("discounts.total_rows")}: {total}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={search.page <= 1}
              onClick={() => onPageChange(search.page - 1)}
            >
              {t("discounts.prev_page")}
            </Button>
            <span className="font-mono">
              {search.page} / {Math.max(totalPages, 1)}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={search.page >= totalPages}
              onClick={() => onPageChange(search.page + 1)}
            >
              {t("discounts.next_page")}
            </Button>
          </div>
        </div>
      ) : null}
    </main>
  );
};
