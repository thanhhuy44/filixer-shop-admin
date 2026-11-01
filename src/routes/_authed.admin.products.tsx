import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { ProductsPage } from "@/features/products";
import { toProductRows } from "@/features/products/adapters";
import { ProductsProvider } from "@/features/products/context";
import type { StatusFilter } from "@/features/products/model";
import { productsListQueryOptions } from "@/features/products/query";
import { productsSearchFrom } from "@/features/products/schema";
import { orpc } from "@/orpc/client";

/**
 * `/admin/products` — list view backed by `listProducts` (TASK-2.2). Filters are
 * URL state (`?q=`, `?status=`) so the view stays shareable. Thin on purpose:
 * the URL contract lives in `schema.ts`, the query in `query.ts`.
 *
 * `useQuery` stays here rather than moving into `products/context`: sharing the
 * factory is what keeps the key aligned, and a provider would be a structural
 * change in a refactor that is not allowed to change behaviour. No `loader`
 * prefetch yet — that changes *when* data is fetched and needs its own PR.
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
  component: Page,
});
