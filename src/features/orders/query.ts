import { orpc } from "@/orpc/client";

import type { OrderSearch } from "./schema";

/**
 * Single source of truth for the order queries.
 *
 * The list input is built in exactly one place: the procedure takes `limit`,
 * the URL carries `pageSize`, and that translation happens here so the route and
 * the list cannot disagree about a cache key.
 */

const listInput = (search: OrderSearch) => ({
  // Empty strings are omitted rather than sent: the procedure treats a missing
  // filter as "no filter", and "" would produce a different cache key for the
  // same screen.
  q: search.q === "" ? undefined : search.q,
  status: search.status === "" ? undefined : search.status,
  financialStatus:
    search.financialStatus === "" ? undefined : search.financialStatus,
  fulfillmentStatus:
    search.fulfillmentStatus === "" ? undefined : search.fulfillmentStatus,
  page: search.page,
  limit: search.pageSize,
});

export const ordersListQueryKey = (search: OrderSearch) =>
  orpc.orders.list.queryKey({ input: listInput(search) });

export const ordersListQueryOptions = (search: OrderSearch) => ({
  ...orpc.orders.list.queryOptions({ input: listInput(search) }),
  // A 401/403 does not become a 200 on the third attempt, and `marketing` is
  // refused on every order procedure.
  retry: false,
});

export const orderDetailQueryKey = (id: string) =>
  orpc.orders.get.queryKey({ input: { id } });

export const orderDetailQueryOptions = (id: string) => ({
  ...orpc.orders.get.queryOptions({ input: { id } }),
  retry: false,
});

/**
 * Locations for the fulfil dialog. Same shape the inventory screen uses — a bare
 * array, not paginated, because a store has a handful of warehouses. Cached under
 * one key so opening the dialog on ten orders costs one request.
 */
export const orderLocationsQueryKey = () =>
  orpc.inventory.listLocations.queryKey();

export const orderLocationsQueryOptions = () => ({
  ...orpc.inventory.listLocations.queryOptions(),
  retry: false,
});
