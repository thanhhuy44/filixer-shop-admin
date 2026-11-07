import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { CollectionsPage } from "@/features/collections";
import { toCollectionRows } from "@/features/collections/adapters";
import {
  collectionsListQueryKey,
  collectionsListQueryOptions,
} from "@/features/collections/query";
import { collectionsSearchFrom } from "@/features/collections/schema";
import type { CollectionsSearch } from "@/features/collections/schema";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { can, useStaff } from "@/features/shell/context";
import { useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";

/**
 * `/admin/collections` — spec §4.9 (Screen 9), backed by `listCollections`
 * (TASK-3.1). Thin on purpose: the URL contract lives in `schema.ts`, the query
 * options and its key in `query.ts`, the screens in the feature root.
 *
 * `useQuery` stays here rather than moving into `collections/context`: sharing
 * the factory is what keeps the key aligned, and a provider would be a
 * structural change in a refactor that is not allowed to change behaviour.
 * There is deliberately no `loader` prefetch yet — adding one changes when the
 * data is fetched (SSR instead of client), which needs its own PR and e2e
 * proof, not a rename.
 */

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const staff = useStaff();
  const { t } = useLocale();
  const queryClient = useQueryClient();

  const list = useQuery(collectionsListQueryOptions(search));

  const remove = useMutation({
    ...orpc.collections.deleteCollection.mutationOptions(),
    onSuccess: () => {
      // The current view is the one the user is looking at, so invalidate
      // exactly its key instead of the whole cache.
      void queryClient.invalidateQueries({
        queryKey: collectionsListQueryKey(search),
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
  validateSearch: collectionsSearchFrom,
  component: Page,
});
