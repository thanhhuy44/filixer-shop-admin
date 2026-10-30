import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { ProductsPage } from "@/features/products";
import { toProductRows } from "@/features/products/adapters";
import { ProductsProvider } from "@/features/products/context";
import type { StatusFilter } from "@/features/products/model";
import { PRODUCT_STATUSES } from "@/features/products/model";
import { orpc } from "@/orpc/client";

/**
 * `/admin/products` — list view backed by `listProducts` (TASK-2.2). Filters are
 * URL state (`?q=`, `?status=`) so the view stays shareable; the query input is
 * derived from them, which keeps the cache key aligned with the URL.
 */

const isStatusFilter = (value: unknown): value is StatusFilter =>
  value === "all" ||
  (typeof value === "string" &&
    PRODUCT_STATUSES.includes(value as (typeof PRODUCT_STATUSES)[number]));

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();

  // `retry: false`: a 401/403 will not turn into a 200 on the third attempt,
  // so the default retries only delay the empty state the user ends up seeing.
  const list = useQuery({
    ...orpc.products.listProducts.queryOptions({
      input: { page: 1, limit: 50, status: search.status, q: search.q },
    }),
    retry: false,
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
      />
    </ProductsProvider>
  );
};

export const Route = createFileRoute("/_authed/admin/products")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { q: string; status: StatusFilter } => ({
    q: typeof search.q === "string" ? search.q : "",
    status: isStatusFilter(search.status) ? search.status : "all",
  }),
  component: Page,
});
