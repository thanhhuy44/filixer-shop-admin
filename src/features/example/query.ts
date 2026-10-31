import { orpc } from "@/orpc/client";

import type { ExampleSearchParams } from "./schema";

/**
 * Single source of truth for the list query.
 *
 * The route loader (SSR prefetch) and the feature context (client consumer)
 * MUST build the same input: oRPC derives the query key from the input, so any
 * drift between the two produces a different key, the prefetched entry is never
 * read during hydration, and the page refetches on the client.
 */
export const exampleListQueryOptions = (filters: ExampleSearchParams) => {
  const { search = "", ...rest } = filters;

  return orpc.listExamples.queryOptions({
    input: {
      ...rest,
      search: search.trim() || undefined,
    },
  });
};
