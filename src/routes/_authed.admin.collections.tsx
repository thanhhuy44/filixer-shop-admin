import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { CollectionsPage } from "@/features/collections";
import { toCollectionRows } from "@/features/collections/adapters";
import type {
  CollectionStatusFilter,
  CollectionTypeFilter,
} from "@/features/collections/model";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { can, useStaff } from "@/features/shell/staff-context";
import { useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";

/**
 * `/admin/collections` — spec §4.9 (Screen 9), backed by `listCollections`
 * (TASK-3.1). Filters are URL state (`?q=`, `?type=`, `?status=`) so the query
 * input is derived from them and the cache key stays aligned with the URL.
 *
 * `retry: false`: a 401/403 does not become a 200 on the third attempt, so the
 * default retries only delay the correct screen.
 */

const COLLECTION_TYPES = ["all", "manual", "smart"] as const;
const COLLECTION_STATUSES = ["all", "published", "draft"] as const;
const PAGE_SIZE = 50;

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
  const { t } = useLocale();
  const queryClient = useQueryClient();

  const list = useQuery({
    ...orpc.collections.listCollections.queryOptions({
      input: {
        page: 1,
        limit: PAGE_SIZE,
        type: search.type,
        status: search.status,
        q: search.q,
      },
    }),
    retry: false,
  });

  const remove = useMutation({
    ...orpc.collections.deleteCollection.mutationOptions(),
    onSuccess: () => {
      // The current view is the one the user is looking at, so invalidate
      // exactly its key instead of the whole cache.
      void queryClient.invalidateQueries({
        queryKey: orpc.collections.listCollections.queryKey({
          input: {
            page: 1,
            limit: PAGE_SIZE,
            type: search.type,
            status: search.status,
            q: search.q,
          },
        }),
      });
    },
  });

  const setFilters = (next: Partial<CollectionsSearch>): void => {
    void navigate({
      to: "/admin/collections",
      search: { ...search, ...next },
      replace: true,
    });
  };

  // A failed list must not look like an empty catalog: "no collections yet"
  // with a create CTA is a lie when the API is down.
  if (list.isError) {
    return (
      <main className="p-6">
        <BackendErrorCard
          t={t}
          isRetrying={list.isFetching}
          onRetry={() => {
            void list.refetch();
          }}
        />
      </main>
    );
  }

  return (
    <CollectionsPage
      collections={toCollectionRows(list.data?.items ?? [])}
      query={search.q}
      type={search.type}
      status={search.status}
      loading={list.isPending}
      total={list.data?.total}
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
      onRemove={(collectionId) => remove.mutate({ id: collectionId })}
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
