import type { ReactNode } from "react";

import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { CollectionsPage } from "@/features/collections";
import type {
  Collection,
  CollectionStatusFilter,
  CollectionTypeFilter,
} from "@/features/collections/model";
import { can, useStaff } from "@/features/shell/staff-context";

/**
 * `/admin/collections` — spec §4.9 (Screen 9). Filters are URL state (`?q=`,
 * `?type=`, `?status=`) so a filtered view stays shareable and reloadable.
 *
 * Rows are an empty list until TASK-3.1's `listCollections` lands: the page, the
 * table, the filters and the empty states are real, the data source is not
 * invented. `canWrite` comes from `staff.me.permissions`, not from a role name,
 * so Marketing sees this screen read-only exactly as the BRD matrix says.
 */

const COLLECTION_TYPES = ["all", "manual", "smart"] as const;
const COLLECTION_STATUSES = ["all", "published", "draft"] as const;

const isTypeFilter = (value: unknown): value is CollectionTypeFilter =>
  typeof value === "string" &&
  COLLECTION_TYPES.includes(value as CollectionTypeFilter);

const isStatusFilter = (value: unknown): value is CollectionStatusFilter =>
  typeof value === "string" &&
  COLLECTION_STATUSES.includes(value as CollectionStatusFilter);

interface CollectionsSearch {
  readonly q: string;
  readonly type: CollectionTypeFilter;
  readonly status: CollectionStatusFilter;
}

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const staff = useStaff();

  const setFilters = (next: Partial<CollectionsSearch>): void => {
    void navigate({
      to: "/admin/collections",
      search: { ...search, ...next },
      replace: true,
    });
  };

  return (
    <CollectionsPage
      collections={[] satisfies readonly Collection[]}
      query={search.q}
      type={search.type}
      status={search.status}
      canWrite={can(staff, "collections:write")}
      onQueryChange={(q) => setFilters({ q })}
      onTypeChange={(type) => setFilters({ type })}
      onStatusChange={(status) => setFilters({ status })}
      onCreate={() => {
        void navigate({ to: "/admin/collections/new" });
      }}
      onEdit={(collectionId) => {
        void navigate({
          to: "/admin/collections/$collectionId",
          params: { collectionId },
        });
      }}
      onRemove={() => {
        // Wired to `deleteCollection` in the follow-up PR: that procedure does
        // not exist yet, and a local-only removal would lie about persistence.
      }}
    />
  );
};

export const Route = createFileRoute("/_authed/admin/collections")({
  validateSearch: (search: Record<string, unknown>): CollectionsSearch => ({
    q: typeof search.q === "string" ? search.q : "",
    type: isTypeFilter(search.type) ? search.type : "all",
    status: isStatusFilter(search.status) ? search.status : "all",
  }),
  component: Page,
});
