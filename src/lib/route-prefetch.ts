import type {
  EnsureQueryDataOptions,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";

/**
 * Prefetch one query in a route loader **without** turning its failure into a
 * route error.
 *
 * Every screen already owns its failure state: `BackendErrorCard` with a retry,
 * and the `_authed` shell's `ForbiddenCard` for a role whose RBAC matrix lacks
 * the module. Letting the same error escape the loader would replace that with
 * the router's error boundary, which says less and offers no retry — so the
 * prefetch is best effort by design, and the component's `useQuery` still sees
 * the cached error (the same state it renders today).
 *
 * Awaiting is deliberate: a fire-and-forget prefetch streams to the client but
 * leaves the first HTML response with the skeleton, which is exactly the bug
 * this exists to fix.
 */
export const prefetchRouteQuery = async <
  TQueryFnData,
  TError = Error,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  queryClient: QueryClient,
  options: EnsureQueryDataOptions<TQueryFnData, TError, TData, TQueryKey>,
): Promise<void> => {
  await queryClient.ensureQueryData(options).catch(() => undefined);
};
