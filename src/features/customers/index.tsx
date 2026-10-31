import type { ReactNode } from "react";

import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { CustomerItem } from "@/orpc/schema/customer";

import { CustomerFilter } from "./filter";
import { CustomerList } from "./list";
import type { CustomerSearch } from "./schema";

/**
 * `/admin/customers` — screen assembly (Screen 13 §4.13). No query here; the
 * route owns fetching so this stays a pure "put the pieces in order" component.
 *
 * The header action and the row menu are callbacks, not links: the route owns
 * navigation and the two dialogs (add address, add note), so this file has no
 * router or mutation of its own.
 */

export interface CustomersPageProps {
  readonly search: CustomerSearch;
  readonly customers: readonly CustomerItem[];
  readonly locale: string;
  readonly total: number;
  readonly totalPages: number;
  readonly loading?: boolean;
  readonly t: (key: string) => string;
  readonly onSearchChange: (value: string) => void;
  readonly onTagChange: (value: string) => void;
  readonly onPageChange: (page: number) => void;
  readonly onClearFilters: () => void;
  readonly onCreate?: () => void;
  readonly onView?: (customer: CustomerItem) => void;
  readonly onAddAddress?: (customer: CustomerItem) => void;
  readonly onAddNote?: (customer: CustomerItem) => void;
}

export const CustomersPage = ({
  search,
  customers,
  locale,
  total,
  totalPages,
  loading = false,
  t,
  onSearchChange,
  onTagChange,
  onPageChange,
  onClearFilters,
  onCreate,
  onView,
  onAddAddress,
  onAddNote,
}: CustomersPageProps): ReactNode => {
  const hasFilters = search.q !== "" || search.tag !== "";

  return (
    <main data-testid="customers-page" className="flex flex-col gap-4 p-6">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-foreground">
            {t("customers.title")}
          </h1>
          <p className="text-sm text-fg-secondary">{t("customers.subtitle")}</p>
        </div>
        {onCreate ? (
          <Button data-testid="customers-create" onClick={onCreate}>
            <PlusIcon aria-hidden="true" />
            {t("customers.add_customer")}
          </Button>
        ) : null}
      </header>

      <CustomerFilter
        q={search.q}
        tag={search.tag}
        t={t}
        onSearchChange={onSearchChange}
        onTagChange={onTagChange}
      />

      <div className="rounded-lg border border-border bg-card">
        <CustomerList
          customers={customers}
          locale={locale}
          loading={loading}
          hasFilters={hasFilters}
          t={t}
          onClearFilters={onClearFilters}
          onView={onView}
          onAddAddress={onAddAddress}
          onAddNote={onAddNote}
        />
      </div>

      {customers.length > 0 ? (
        <div className="flex items-center justify-between text-xs text-fg-secondary">
          <span data-testid="customers-total">
            {t("customers.total_rows")}: {total}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={search.page <= 1}
              onClick={() => onPageChange(search.page - 1)}
            >
              {t("customers.prev_page")}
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
              {t("customers.next_page")}
            </Button>
          </div>
        </div>
      ) : null}
    </main>
  );
};
