import { orpc } from "@/orpc/client";

import type { CustomerSearch } from "./schema";

/**
 * Single source of truth for the customer queries.
 *
 * `listCustomers` is paginated and takes the filters; `getCustomerDetail` takes
 * just an id. Both factories live here so the route, the list and the detail
 * drawer build their keys exactly once — building an input twice is how a key
 * drifts by one field and a screen stops refreshing after a mutation.
 */

const listInput = (search: CustomerSearch) => ({
  // Empty strings are omitted rather than sent: the procedure treats a missing
  // filter as "no filter", and "" would produce a different cache key for the
  // same screen.
  q: search.q === "" ? undefined : search.q,
  tag: search.tag === "" ? undefined : search.tag,
  page: search.page,
  limit: search.pageSize,
});

export const customersListQueryKey = (search: CustomerSearch) =>
  orpc.customers.list.queryKey({ input: listInput(search) });

export const customersListQueryOptions = (search: CustomerSearch) => ({
  ...orpc.customers.list.queryOptions({ input: listInput(search) }),
  // A 401/403 does not become a 200 on the third attempt, so the default retries
  // only delay the state the user should see immediately. It matters more here
  // than elsewhere: `fulfillment` gets FORBIDDEN on every customer procedure.
  retry: false,
});

export const customerDetailQueryKey = (id: string) =>
  orpc.customers.get.queryKey({ input: { id } });

export const customerDetailQueryOptions = (id: string) => ({
  ...orpc.customers.get.queryOptions({ input: { id } }),
  retry: false,
});
