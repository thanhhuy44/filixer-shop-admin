import { renderToString } from "react-dom/server";

import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { ProductsPage } from "@/features/products";
import { toProductRows } from "@/features/products/adapters";
import { ProductsProvider } from "@/features/products/context";
import { productsListQueryOptions } from "@/features/products/query";
import type { ProductsSearch } from "@/features/products/schema";
import { LocaleProvider } from "@/i18n/context";
import type { ProductListItem } from "@/orpc/schema/product";
import { Route } from "@/routes/_authed.admin.products";

/**
 * The `/admin/products` loader, end to end without a database.
 *
 * The oRPC client is replaced by a fixture procedure so the test proves the part
 * TASK-14.1 is about: the **route's own loader** fills the cache entry the
 * component's `useQuery` reads (same factory, same key), and that data reaches
 * `renderToString` instead of the skeleton. A fixture that never went through the
 * loader would not catch a loader that built a different key.
 */
vi.mock("@/orpc/client", () => {
  const items: ProductListItem[] = [
    {
      id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      title: "Tai nghe Bluetooth Pro",
      slug: "tai-nghe-bluetooth-pro",
      sku: "TNB-PRO-01",
      status: "active",
      inventory: 42,
      priceMin: 199000,
      priceMax: 249000,
      category: "Âm thanh",
      updatedAt: "2026-11-05T03:45:12.000Z",
      createdAt: "2026-10-21T08:12:00.000Z",
      variantsCount: 2,
      thumbnailUrl: null,
    },
  ];

  return {
    client: {},
    orpc: {
      products: {
        listProducts: {
          queryOptions: () => ({
            queryKey: ["fixture", "products", "list"],
            queryFn: async () => ({
              items,
              total: items.length,
              page: 1,
              totalPages: 1,
            }),
          }),
        },
      },
    },
  };
});

const noop = (): void => {};

const SEARCH: ProductsSearch = { q: "", status: "all" };

type RouteLoader = (args: {
  readonly context: { readonly queryClient: QueryClient };
  readonly deps: ProductsSearch;
}) => Promise<void>;

const loaderOf = (): RouteLoader => {
  const loader = Route.options.loader as unknown as RouteLoader | undefined;

  if (!loader) throw new Error("the products route has no loader");

  return loader;
};

describe("products route loader prefetch", () => {
  it("fills the key the component reads and renders rows server-side", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    // What the router does on a server navigation: await the loader, then render.
    await loaderOf()({ context: { queryClient }, deps: SEARCH });

    const cached = queryClient.getQueryData<{ items: ProductListItem[] }>(
      productsListQueryOptions(SEARCH).queryKey,
    );

    expect(cached?.items).toHaveLength(1);

    const html = renderToString(
      <LocaleProvider>
        <ProductsProvider
          products={toProductRows(cached?.items ?? [])}
          status={SEARCH.status}
          query={SEARCH.q}
        >
          <ProductsPage
            query={SEARCH.q}
            status={SEARCH.status}
            onQueryChange={noop}
            onStatusChange={noop}
            onEdit={noop}
            onArchive={noop}
            onDelete={noop}
          />
        </ProductsProvider>
      </LocaleProvider>,
    );

    expect(html).toContain('data-testid="products-page"');
    // A real row, not the loading skeleton: this is the difference the task asks
    // for in the first byte of HTML.
    expect(html).toContain("Tai nghe Bluetooth Pro");
    expect(html).toContain("TNB-PRO-01");
  });

  it("re-reads the cache instead of fetching twice for the same search", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    await loaderOf()({ context: { queryClient }, deps: SEARCH });
    const first = queryClient.getQueryData(
      productsListQueryOptions(SEARCH).queryKey,
    );

    await loaderOf()({ context: { queryClient }, deps: SEARCH });
    const second = queryClient.getQueryData(
      productsListQueryOptions(SEARCH).queryKey,
    );

    // Same object identity: the second call came from the cache, so a first
    // hydration does not issue a second request.
    expect(second).toBe(first);
  });
});
