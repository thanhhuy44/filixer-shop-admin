import type { ReactNode } from "react";

import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { CampaignsPage } from "@/features/campaigns";
import {
  CAMPAIGN_SEARCH_DEFAULTS,
  campaignSearchFrom,
} from "@/features/campaigns/schema";
import { useLocale } from "@/i18n/context";

/**
 * `/admin/campaigns` — Screen 7. The tab lives in the URL; the rows arrive with
 * TASK-9.2 (`campaigns.list`), so the page is assembled with an empty list until
 * that procedure exists rather than with invented data.
 */
const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t, locale } = useLocale();

  return (
    <CampaignsPage
      search={search}
      items={[]}
      locale={locale}
      t={t}
      onTabChange={(tab) => {
        void navigate({
          to: "/admin/campaigns",
          search: { tab },
          replace: true,
        });
      }}
    />
  );
};

export const Route = createFileRoute("/_authed/admin/campaigns")({
  validateSearch: campaignSearchFrom,
  search: {
    middlewares: [stripSearchParams(CAMPAIGN_SEARCH_DEFAULTS)],
  },
  component: Page,
});
