import { useState } from "react";
import type { ReactNode } from "react";

import { DestructiveConfirm } from "@/components/destructive-confirm";
import { useLocale } from "@/i18n/context";

import { BatchActions } from "./batch-actions";
import { useProducts } from "./context";
import { FilterBar } from "./filter";
import { ProductList } from "./list";
import type { Product, StatusFilter } from "./model";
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
  /** Row actions. Required: an optional prop is how the menu went dead. */
  readonly onEdit: (product: Product) => void;
  readonly onArchive: (product: Product) => void;
  readonly onDelete: (product: Product) => void;
}

export const ProductsPage = ({
  query,
  status,
  loading = false,
  onQueryChange,
  onStatusChange,
  onCreate,
  onEdit,
  onArchive,
  onDelete,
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
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);

  const categories = [...new Set(products.map((product) => product.category))];

  const confirmDelete = (): void => {
    removeSelected();
    setConfirmOpen(false);
  };

  return (
    <section className="flex flex-col gap-4" data-testid="products-page">
      {/*
       * The page heading is an `h1` (TASK-15.11): it was a plain section with
       * only a filter bar, so the document had no top-level heading and a screen
       * reader announced the table with no page name.
       */}
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold text-foreground">
          {t("products.title")}
        </h1>
      </header>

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
        onEdit={onEdit}
        onArchive={onArchive}
        onDelete={setPendingDelete}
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
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t("products.delete_title")}
        body={t("products.delete_body")}
        confirmLabel={t("products.action_delete")}
        t={t}
        onConfirm={() => {
          if (pendingDelete) onDelete(pendingDelete);
          setPendingDelete(null);
        }}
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
