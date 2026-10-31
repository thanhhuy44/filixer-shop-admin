import { createFileRoute } from "@tanstack/react-router";

import { ExamplePage } from "@/features/example";
import { exampleListQueryOptions } from "@/features/example/query";
import { exampleSearchParamsSchema } from "@/features/example/schema";

export const Route = createFileRoute("/example")({
  validateSearch: exampleSearchParamsSchema,
  loaderDeps: ({ search }) => ({ ...search }),
  loader: async ({ context: { queryClient }, deps }) => {
    // Blocking SSR prefetch: awaiting here guarantees the entry is in the
    // QueryClient cache before the server renders. `setupRouterSsrQueryIntegration`
    // then dehydrates it into the HTML, and the client hydrates it without an
    // immediate refetch (global `staleTime` is 30s).
    //
    // Uses the same factory as the feature context so the input — and therefore
    // oRPC's derived query key — matches the one `useQuery` reads.
    await queryClient.ensureQueryData(exampleListQueryOptions(deps));
  },
  component: ExamplePage,
});
