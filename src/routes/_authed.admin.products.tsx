import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { ProductsPage } from "@/features/products";
import { toProductRows } from "@/features/products/adapters";
import { ProductsProvider } from "@/features/products/context";
import type { StatusFilter } from "@/features/products/model";
import { productsListQueryOptions } from "@/features/products/query";
import { productsSearchFrom } from "@/features/products/schema";
import { prefetchRouteQuery } from "@/lib/route-prefetch";
import { orpc } from "@/orpc/client";

/**
 * `/admin/products` — list view backed by `listProducts` (TASK-2.2). Filters are
 * URL state (`?q=`, `?status=`) so the view stays shareable. Thin on purpose:
 * the URL contract lives in `schema.ts`, the query in `query.ts`.
 *
 * The loader prefetches the same options object the component reads (TASK-14.1),
 * and `loaderDeps` carries the search so a filter change refetches while a
 * first hydration does not: the cache arrives filled from SSR and is still fresh
 * for `staleTime`, so `useQuery` reads it instead of asking twice.
 */

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const queryClient = useQueryClient();

  const list = useQuery(productsListQueryOptions(search));

  // The row menu's two actions reach the database through the procedures that
  // already exist; before this they were local-state no-ops (and never called,
  // because the handlers were not passed down at all).
  const archive = useMutation({
    ...orpc.products.archive.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: orpc.products.list.key(),
      });
    },
  });

  const remove = useMutation({
    ...orpc.products.delete.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: orpc.products.list.key(),
      });
    },
  });

  const setQuery = (query: string): void => {
    void navigate({
      to: "/admin/products",
      search: { q: query, status: search.status },
      replace: true,
    });
  };

  const setStatus = (status: StatusFilter): void => {
    void navigate({
      to: "/admin/products",
      search: { q: search.q, status },
      replace: true,
    });
  };

  return (
    <ProductsProvider
      products={toProductRows(list.data?.items ?? [])}
      status={search.status}
      query={search.q}
    >
      <ProductsPage
        query={search.q}
        status={search.status}
        loading={list.isPending}
        onQueryChange={setQuery}
        onStatusChange={setStatus}
        onCreate={() => void navigate({ to: "/admin/products/new" })}
        onEdit={(product) => {
          void navigate({
            to: "/admin/products/$productId",
            params: { productId: product.id },
          });
        }}
        onArchive={(product) => archive.mutate({ id: product.id })}
        onDelete={(product) => remove.mutate({ id: product.id })}
      />
    </ProductsProvider>
  );
};

export const Route = createFileRoute("/_authed/admin/products")({
  validateSearch: productsSearchFrom,
  // The whole search is the dependency: the input built by the factory reads
  // both filters, so a change to either must re-run the loader.
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    prefetchRouteQuery(context.queryClient, productsListQueryOptions(deps)),
  component: Page,
});
