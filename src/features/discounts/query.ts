import { orpc } from "@/orpc/client";

import type { DiscountSearch } from "./schema";

/**
 * Single source of truth for the discount queries.
 *
 * `list` is paginated and filtered; the editor will add `get` here rather than
 * building a second key in the route — a key built twice is how a screen stops
 * refreshing after a mutation.
 */

const listInput = (search: DiscountSearch) => ({
  // Empty strings are omitted rather than sent: the procedure treats a missing
  // filter as "no filter", and "" would produce a different cache key for the
  // same screen.
  q: search.q === "" ? undefined : search.q,
  type: search.type === "" ? undefined : search.type,
  status: search.status === "" ? undefined : search.status,
  page: search.page,
  limit: search.pageSize,
});

export const discountsListQueryKey = (search: DiscountSearch) =>
  orpc.discounts.list.queryKey({ input: listInput(search) });

export const discountsListQueryOptions = (search: DiscountSearch) => ({
  ...orpc.discounts.list.queryOptions({ input: listInput(search) }),
  // A 401/403 does not become a 200 on the third attempt, so the default retries
  // only delay the state the user should see immediately.
  retry: false,
});

/**
 * The editor's single row query, shared by the route's `useQuery` and its
 * loader. The editor seeds its draft from this data once, so a second, slightly
 * different input would leave it waiting for a request the loader already made.
 */
export const discountDetailQueryOptions = (id: string) => ({
  ...orpc.discounts.get.queryOptions({ input: { id } }),
  retry: false,
});
