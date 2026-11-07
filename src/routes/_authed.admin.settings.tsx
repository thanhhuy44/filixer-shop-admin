import type { ReactNode } from "react";

import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { SettingsPage } from "@/features/settings";
import { SettingsProvider } from "@/features/settings/context";
import {
  SETTINGS_SEARCH_DEFAULTS,
  settingsSearchFrom,
} from "@/features/settings/schema";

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
  component: Page,
});
