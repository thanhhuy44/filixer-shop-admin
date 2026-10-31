import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { InventoryPage } from "@/features/inventory";
import { inventoryListQueryOptions } from "@/features/inventory/query";
import type { InventorySearch } from "@/features/inventory/schema";
import {
  INVENTORY_SEARCH_DEFAULTS,
  inventorySearchFrom,
} from "@/features/inventory/schema";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";

/**
 * `/admin/inventory` — Screen 11 (spec §4.11). Thin: the URL contract lives in
 * `schema.ts`, the query options in `query.ts`, the screens in the feature root.
 *
 * Two queries, deliberately different shapes: `listLevels` is paginated
 * (`{ items, total, totalPages }`) because the grid is; `listLocations` returns
 * a bare array because the set of physical locations is small and never
 * paginated (Chief's ruling, 2026-11-01).
 */

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t } = useLocale();

  const list = useQuery(inventoryListQueryOptions(search));
  const locations = useQuery(orpc.inventory.listLocations.queryOptions());

  const setSearch = (patch: Partial<InventorySearch>): void => {
    const next: Record<string, unknown> = { ...search, ...patch };

    // An absent `locationId` means "all locations", so the key must leave the
    // URL entirely instead of becoming `locationId=undefined`.
    if (next.locationId === undefined) delete next.locationId;

    void navigate({
      to: "/admin/inventory",
      search: next as InventorySearch,
      replace: true,
    });
  };

  const locationLabels = Object.fromEntries(
    (locations.data ?? []).map((location) => [location.id, location.name]),
  );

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
    <InventoryPage
      search={search}
      items={list.data?.items ?? []}
      locations={locations.data ?? []}
      locationLabels={locationLabels}
      total={list.data?.total ?? 0}
      totalPages={list.data?.totalPages ?? 1}
      loading={list.isPending}
      t={t}
      onSearchChange={(q) => setSearch({ q, page: 1 })}
      onLocationChange={(locationId) => setSearch({ locationId, page: 1 })}
      onStockStatusChange={(stockStatus) => setSearch({ stockStatus, page: 1 })}
      onPageChange={(page) => setSearch({ page })}
      onClearFilters={() =>
        setSearch({
          q: INVENTORY_SEARCH_DEFAULTS.q,
          stockStatus: INVENTORY_SEARCH_DEFAULTS.stockStatus,
          page: 1,
          locationId: undefined,
        })
      }
    />
  );
};

export const Route = createFileRoute("/_authed/admin/inventory")({
  validateSearch: inventorySearchFrom,
  // Defaults are resolved by `validateSearch`, so without this every entry
  // would write `?q=&stockStatus=all&page=1&pageSize=20` into the URL and a
  // shared link would look filtered when nothing is filtered.
  search: {
    middlewares: [stripSearchParams(INVENTORY_SEARCH_DEFAULTS)],
  },
  component: Page,
});
