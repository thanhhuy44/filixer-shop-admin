import type { ReactNode } from "react";

import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { SettingsPage } from "@/features/settings";
import { SettingsProvider } from "@/features/settings/context";
import {
  paymentMethodsQueryOptions,
  shippingRatesQueryOptions,
  shippingZonesQueryOptions,
  taxRatesQueryOptions,
} from "@/features/settings/query";
import {
  SETTINGS_SEARCH_DEFAULTS,
  settingsSearchFrom,
} from "@/features/settings/schema";
import { prefetchRouteQuery } from "@/lib/route-prefetch";

/**
 * `/admin/settings`. The tab lives in the URL (`?tab=shipping|tax|payments`), so
 * the route owns the search contract and the feature owns everything else.
 */
const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();

  return (
    <SettingsProvider>
      <SettingsPage
        search={search}
        onTabChange={(tab) => {
          void navigate({
            to: "/admin/settings",
            search: { tab },
            replace: true,
          });
        }}
      />
    </SettingsProvider>
  );
};

export const Route = createFileRoute("/_authed/admin/settings")({
  validateSearch: settingsSearchFrom,
  // Without this every entry writes `?tab=staff` into the URL, so a shared link
  // would look like someone deliberately opened a tab they never chose.
  search: {
    middlewares: [stripSearchParams(SETTINGS_SEARCH_DEFAULTS)],
  },
  /**
   * All four lists, not just the visible tab: `SettingsPage` mounts every
   * `useQuery` regardless of `?tab=` (the tab only decides which section is
   * drawn), so prefetching one would leave three requests to hydration — the
   * swap-in this task is supposed to remove. None of them reads the URL, so
   * there is no `loaderDeps`.
   */
  loader: ({ context }) =>
    Promise.all([
      prefetchRouteQuery(context.queryClient, shippingZonesQueryOptions()),
      prefetchRouteQuery(context.queryClient, shippingRatesQueryOptions()),
      prefetchRouteQuery(context.queryClient, taxRatesQueryOptions()),
      prefetchRouteQuery(context.queryClient, paymentMethodsQueryOptions()),
    ]),
  component: Page,
});
