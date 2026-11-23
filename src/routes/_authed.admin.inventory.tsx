import type { ReactNode } from "react";
import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { InventoryPage } from "@/features/inventory";
import type { AdjustmentReason } from "@/features/inventory/model";
import { inventoryErrorKey } from "@/features/inventory/model";
import {
  inventoryListQueryKey,
  inventoryListQueryOptions,
  inventoryLocationsQueryOptions,
} from "@/features/inventory/query";
import type { InventorySearch } from "@/features/inventory/schema";
import {
  INVENTORY_SEARCH_DEFAULTS,
  inventorySearchFrom,
} from "@/features/inventory/schema";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useStaff } from "@/features/shell/context";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";
import { orpc } from "@/orpc/client";
import type { InventoryLevelItem as InventoryItem } from "@/orpc/schema/inventory";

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

  const staff = useStaff();
  const queryClient = useQueryClient();
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null);
  const [transferring, setTransferring] = useState<InventoryItem | null>(null);

  const list = useQuery(inventoryListQueryOptions(search));
  const locations = useQuery(inventoryLocationsQueryOptions());

  // One invalidation for both mutations: the grid is the only view of the
  // ledger, so refreshing the visible page's key is enough to show the new
  // quantity without refetching the whole cache.
  const invalidateList = (): void => {
    void queryClient.invalidateQueries({
      queryKey: inventoryListQueryKey(search),
    });
  };

  const adjust = useMutation({
    ...orpc.inventory.adjustLevel.mutationOptions(),
    onSuccess: () => {
      invalidateList();
      setAdjusting(null);
    },
  });

  const transfer = useMutation({
    ...orpc.inventory.transferStock.mutationOptions(),
    onSuccess: () => {
      invalidateList();
      setTransferring(null);
    },
  });

  const saveAdjustment = (input: {
    delta: number;
    reason: AdjustmentReason;
    note?: string;
  }): void => {
    if (!adjusting) return;

    adjust.mutate({
      variantId: adjusting.variantId,
      locationId: adjusting.locationId,
      delta: input.delta,
      reason: input.reason,
      note: input.note,
    });
  };

  const saveTransfer = (input: {
    toLocationId: string;
    quantity: number;
    note?: string;
  }): void => {
    if (!transferring) return;

    transfer.mutate({
      variantId: transferring.variantId,
      fromLocationId: transferring.locationId,
      toLocationId: input.toLocationId,
      quantity: input.quantity,
      note: input.note,
    });
  };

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
      role={staff.role}
      saving={adjust.isPending || transfer.isPending}
      adjusting={adjusting}
      transferring={transferring}
      onOpenAdjust={setAdjusting}
      onOpenTransfer={setTransferring}
      onCloseAdjust={() => setAdjusting(null)}
      onCloseTransfer={() => setTransferring(null)}
      adjustError={adjust.error ? t(inventoryErrorKey(adjust.error)) : null}
      transferError={
        transfer.error ? t(inventoryErrorKey(transfer.error)) : null
      }
      onAdjust={saveAdjustment}
      onTransfer={saveTransfer}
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
  // The grid query reads the filters and the page window; the location list does
  // not depend on the URL but is prefetched alongside it because the filter
  // select and both dialogs need it on first paint.
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([
      prefetchRouteQuery(context.queryClient, inventoryListQueryOptions(deps)),
      prefetchRouteQuery(context.queryClient, inventoryLocationsQueryOptions()),
    ]),
  component: Page,
});
