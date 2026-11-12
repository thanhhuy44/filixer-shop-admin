import { orpc } from "@/orpc/client";

import type { CollectionsSearch } from "./schema";

/**
 * Single source of truth for the collections list query.
 *
 * oRPC derives the query key from the input, so the query, the invalidation
 * after a delete and (later) a route loader must all be built here. Building
 * the input in two places is what makes a list refetch right after a mutation
 * that already succeeded — or never refetch at all, because the keys drifted by
 * one field.
 */

export const COLLECTIONS_PAGE_SIZE = 50;

const listInput = (search: CollectionsSearch) => ({
  page: 1,
  limit: COLLECTIONS_PAGE_SIZE,
  type: search.type,
  status: search.status,
  q: search.q,
});

export const collectionsListQueryKey = (search: CollectionsSearch) =>
  orpc.collections.listCollections.queryKey({ input: listInput(search) });

export const collectionsListQueryOptions = (search: CollectionsSearch) => ({
  ...orpc.collections.listCollections.queryOptions({
    input: listInput(search),
  }),
  // A 401/403 does not become a 200 on the third attempt, so the default
  // retries only delay the correct screen.
  retry: false,
});

/**
 * The editor's single collection query. The detail payload is paginated on the
 * server, so the page window is pinned here once: the loader and the route's
 * `useQuery` must ask for the same first page or the editor mounts from a cache
 * entry nobody read.
 */
export const collectionDetailQueryOptions = (id: string) => ({
  ...orpc.collections.getCollection.queryOptions({
    input: { id, page: 1, limit: 50 },
  }),
  retry: false,
});
