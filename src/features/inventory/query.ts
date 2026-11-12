import { orpc } from "@/orpc/client";

import type { InventorySearch } from "./schema";

/**
 * Single source of truth for the inventory level list query (Screen 11).
 *
 * oRPC derives the query key from the input, so the table, the pagination
 * controls and (later) a route loader must all come through this factory. As in
 * the other list features, building the input in two places is how the key
 * drifts by one field and a screen silently stops refreshing.
 *
 * `retry: false` for the same reason as the other lists: a 401/403 does not
 * become a 200 on the third attempt, so the default retries only delay the
 * error state the user should see immediately.
 */

const listInput = (search: InventorySearch) => ({
  // An empty `q` is omitted rather than sent as "": the procedure treats a
  // missing `q` as "no search", and an empty string would still produce a
  // different cache key for the same screen.
  q: search.q === "" ? undefined : search.q,
  locationId: search.locationId,
  stockStatus: search.stockStatus,
  page: search.page,
  limit: search.pageSize,
});

export const inventoryListQueryKey = (search: InventorySearch) =>
  orpc.inventory.listLevels.queryKey({ input: listInput(search) });

export const inventoryListQueryOptions = (search: InventorySearch) => ({
  ...orpc.inventory.listLevels.queryOptions({ input: listInput(search) }),
  retry: false,
});

/**
 * The physical locations, shared by the grid's filter, the adjust/transfer
 * dialogs and the product editor's initial-stock picker. A bare array on
 * purpose: a store has a handful of warehouses, so this is one cached key for
 * every screen rather than a paginated query per caller.
 */
export const inventoryLocationsQueryOptions = () => ({
  ...orpc.inventory.listLocations.queryOptions(),
  retry: false,
});
