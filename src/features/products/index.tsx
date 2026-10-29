import { useState } from "react";
import type { ReactNode } from "react";

import { DestructiveConfirm } from "@/components/destructive-confirm";
import { useLocale } from "@/i18n/context";

import { BatchActions } from "./components/batch-actions";
import { FilterBar } from "./components/filter-bar";
import { ProductList } from "./components/list";
import { useProducts } from "./context";
import type { StatusFilter } from "./model";
import { countByStatus } from "./model";

/**
 * Products list page — TASK-2.3. Search/status live in the URL (owned by the
 * route); row state, selection and bulk mutations live in `ProductsProvider`.
 * No procedure is called: rows are injected until TASK-2.2 lands.
 */

export interface ProductsPageProps {
  readonly query: string;
  readonly status: StatusFilter;
  readonly loading?: boolean;
  readonly onQueryChange: (value: string) => void;
  readonly onStatusChange: (status: StatusFilter) => void;
  readonly onCreate?: () => void;
}

export const ProductsPage = ({
  query,
  status,
  loading = false,
  onQueryChange,
  onStatusChange,
  onCreate,
}: ProductsPageProps): ReactNode => {
  const { t } = useLocale();
  const {
    products,
    visible,
    selection,
    toggle,
    toggleAllVisible,
    clearSelection,
    archiveSelected,
    removeSelected,
  } = useProducts();

  const [confirmOpen, setConfirmOpen] = useState(false);

  const categories = [...new Set(products.map((product) => product.category))];

  const confirmDelete = (): void => {
    removeSelected();
    setConfirmOpen(false);
  };

  return (
    <section className="flex flex-col gap-4" data-testid="products-page">
      <FilterBar
        query={query}
        status={status}
        counts={countByStatus(products)}
        categories={categories}
        t={t}
        onQueryChange={onQueryChange}
        onStatusChange={onStatusChange}
        onCreate={onCreate}
      />

      <ProductList
        products={visible}
        selection={selection}
        loading={loading}
        t={t}
        onToggle={toggle}
        onToggleAll={toggleAllVisible}
        onCreate={onCreate}
      />

      <BatchActions
        count={selection.length}
        t={t}
        onArchive={archiveSelected}
        onDelete={() => setConfirmOpen(true)}
        onClear={clearSelection}
      />

      <DestructiveConfirm
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("products.delete_title")}
        body={t("products.delete_body")}
        confirmLabel={t("products.bulk_delete")}
        t={t}
        onConfirm={confirmDelete}
      />
    </section>
  );
};
