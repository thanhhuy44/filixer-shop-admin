import type { ReactNode } from "react";

import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { ProductsPage } from "@/features/products";
import { ProductsProvider } from "@/features/products/context";
import type { StatusFilter } from "@/features/products/model";
import { PRODUCT_STATUSES } from "@/features/products/model";

/**
 * `/admin/products` — list view. Filters are URL state (`?q=`, `?status=`) so the
 * view is shareable and survives reloads; rows come from the provider until
 * TASK-2.2 ships `listProducts`.
 */

const isStatusFilter = (value: unknown): value is StatusFilter =>
  value === "all" ||
  (typeof value === "string" &&
    PRODUCT_STATUSES.includes(value as (typeof PRODUCT_STATUSES)[number]));

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();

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
    <ProductsProvider status={search.status} query={search.q}>
      <ProductsPage
        query={search.q}
        status={search.status}
        onQueryChange={setQuery}
        onStatusChange={setStatus}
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
