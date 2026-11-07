import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { OrderListItem } from "@/orpc/schema/order";

import { OrderFilter } from "./filter";
import { OrderList } from "./list";
import type { OrderSearch } from "./schema";

/**
 * `/admin/orders` — screen assembly (Screen 16 §4.16). No query here; the route
 * owns fetching so this stays a "put the pieces in order" component.
 *
 * "+ Create order" and "Export CSV" from the spec are **not** here yet: the
 * create form is its own screen (and `orders.create` is still being tightened in
 * PR A), and an export needs a decided file format. Buttons that do nothing are
 * the dead-UI class this project keeps removing.
 */

export interface OrdersPageProps {
  readonly search: OrderSearch;
  readonly items: readonly OrderListItem[];
  readonly locale: string;
  readonly total: number;
  readonly totalPages: number;
  readonly loading?: boolean;
  readonly t: (key: string) => string;
  readonly onSearchChange: (value: string) => void;
  readonly onStatusChange: (value: OrderSearch["status"]) => void;
  readonly onFinancialChange: (value: OrderSearch["financialStatus"]) => void;
  readonly onFulfillmentChange: (
    value: OrderSearch["fulfillmentStatus"],
  ) => void;
  readonly onPageChange: (page: number) => void;
  readonly onClearFilters: () => void;
  readonly onView: (item: OrderListItem) => void;
}

export const OrdersPage = ({
  search,
  items,
  locale,
  total,
  totalPages,
  loading = false,
  t,
  onSearchChange,
  onStatusChange,
  onFinancialChange,
  onFulfillmentChange,
  onPageChange,
  onClearFilters,
  onView,
}: OrdersPageProps): ReactNode => {
  const hasFilters =
    search.q !== "" ||
    search.status !== "" ||
    search.financialStatus !== "" ||
    search.fulfillmentStatus !== "";

  return (
    <main data-testid="orders-page" className="flex flex-col gap-4 p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold text-foreground">
          {t("orders.title")}
        </h1>
        <p className="text-sm text-fg-secondary">{t("orders.subtitle")}</p>
      </header>

      <OrderFilter
        search={search}
        t={t}
        onSearchChange={onSearchChange}
        onStatusChange={onStatusChange}
        onFinancialChange={onFinancialChange}
        onFulfillmentChange={onFulfillmentChange}
      />

      <div className="rounded-lg border border-border bg-card">
        <OrderList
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
          <span data-testid="orders-total">
            {t("orders.total_rows")}: {total}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={search.page <= 1}
              onClick={() => onPageChange(search.page - 1)}
            >
              {t("orders.prev_page")}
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
              {t("orders.next_page")}
            </Button>
          </div>
        </div>
      ) : null}
    </main>
  );
};
