import { orpc } from "@/orpc/client";

import type { ProductsSearch } from "./schema";

/**
 * Single source of truth for the products list query.
 *
 * oRPC derives the query key from the input, so every caller that rebuilds that
 * input by hand is one field away from a cache entry nobody reads. The route
 * list and (later) a loader prefetch both come through here.
 */

export const PRODUCTS_PAGE_SIZE = 50;

const listInput = (search: ProductsSearch) => ({
  page: 1,
  limit: PRODUCTS_PAGE_SIZE,
  status: search.status,
  q: search.q,
});

export const productsListQueryOptions = (search: ProductsSearch) => ({
  ...orpc.products.listProducts.queryOptions({ input: listInput(search) }),
  // A 401/403 will not turn into a 200 on the third attempt, so the default
  // retries only delay the empty state the user ends up seeing.
  retry: false,
});

/**
 * The editor's single row query, for both the route's `useQuery` and the loader
 * that prefills it. Built here for the same reason as the list: the editor seeds
 * its draft from this key, so a second copy of the input would leave the screen
 * waiting on a fetch the loader already made.
 */
export const productDetailQueryOptions = (id: string) => ({
  ...orpc.products.get.queryOptions({ input: { id } }),
  retry: false,
});
