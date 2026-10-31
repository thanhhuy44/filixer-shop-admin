import { useState } from "react";
import type { ReactNode } from "react";

import { DestructiveConfirm } from "@/components/destructive-confirm";
import { useLocale } from "@/i18n/context";

import { CollectionsFilterBar } from "./components/filter-bar";
import { CollectionsList } from "./components/list";
import { CollectionsProvider, useCollections } from "./context";
import type {
  Collection,
  CollectionStatusFilter,
  CollectionTypeFilter,
} from "./model";
import { filterCollections } from "./model";

/**
 * Collections list page — TASK-3.2 / spec §4.9 (Screen 9).
 *
 * Filter state lives in the URL (owned by the route); rows and the delete
 * handler are injected, so the page is testable without a router or the oRPC
 * client. Delete is a two-step `DestructiveConfirm`, the same component the
 * product list uses.
 */

export interface CollectionsPageProps {
  readonly collections: readonly Collection[];
  readonly query: string;
  readonly type: CollectionTypeFilter;
  readonly status: CollectionStatusFilter;
  readonly canWrite: boolean;
  readonly loading?: boolean;
  readonly total?: number;
  readonly onQueryChange: (value: string) => void;
  readonly onTypeChange: (value: CollectionTypeFilter) => void;
  readonly onStatusChange: (value: CollectionStatusFilter) => void;
  readonly onCreate: () => void;
  readonly onEdit: (id: string) => void;
  readonly onRemove: (id: string) => void;
}

type SurfaceProps = CollectionsPageProps;

const CollectionsSurface = ({
  query,
  type,
  status,
  loading = false,
  total,
  onQueryChange,
  onTypeChange,
  onStatusChange,
  onCreate,
  onEdit,
}: SurfaceProps): ReactNode => {
  const { t, locale } = useLocale();
  const { collections, canWrite, removeCollection } = useCollections();
  const [pendingDelete, setPendingDelete] = useState<Collection | null>(null);

  const visible = filterCollections(collections, { query, type, status });
  const hasFilters = query.trim() !== "" || type !== "all" || status !== "all";

  return (
    <section className="flex flex-col gap-4" data-testid="collections-page">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-foreground">
          {t("collections.title")}
        </h1>
        <p className="text-sm text-fg-secondary">
          {t("collections.subtitle")}
          {typeof total === "number" ? (
            <span className="ml-2 font-mono text-xs">
              {total} {t("collections.total_suffix")}
            </span>
          ) : null}
        </p>
      </header>

      <CollectionsFilterBar
        query={query}
        type={type}
        status={status}
        canWrite={canWrite}
        t={t}
        onQueryChange={onQueryChange}
        onTypeChange={onTypeChange}
        onStatusChange={onStatusChange}
        onCreate={onCreate}
      />

      <CollectionsList
        collections={visible}
        canWrite={canWrite}
        loading={loading}
        locale={locale}
        hasFilters={hasFilters}
        t={t}
        onEdit={onEdit}
        onDelete={setPendingDelete}
        onCreate={onCreate}
        onClearFilters={() => {
          onQueryChange("");
          onTypeChange("all");
          onStatusChange("all");
        }}
      />

      <DestructiveConfirm
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={t("collections.delete_title")}
        body={`${pendingDelete?.title ?? ""} — ${t("collections.delete_body")}`}
        confirmLabel={t("collections.delete_confirm")}
        t={t}
        onConfirm={() => {
          if (pendingDelete) removeCollection(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </section>
  );
};

export const CollectionsPage = (props: CollectionsPageProps): ReactNode => (
  <CollectionsProvider
    collections={props.collections}
    canWrite={props.canWrite}
    removeCollection={props.onRemove}
  >
    <CollectionsSurface {...props} />
  </CollectionsProvider>
);
