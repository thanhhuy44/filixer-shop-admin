import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { CampaignsPage } from "@/features/campaigns";
import {
  campaignBannersQueryOptions,
  campaignsListQueryOptions,
} from "@/features/campaigns/query";
import {
  CAMPAIGN_SEARCH_DEFAULTS,
  campaignSearchFrom,
} from "@/features/campaigns/schema";
import { useLocale } from "@/i18n/context";

/**
 * `/admin/campaigns` — Screen 7. Thin on purpose: the URL contract lives in
 * `schema.ts` and every procedure input is built in `query.ts`, so `useQuery`
 * here receives a factory result and never sees `orpc.campaigns.*`.
 *
 * Both tabs query on mount rather than behind a `tab === …` condition: the
 * Banners tab is a sibling of a table with its own pagination, and switching
 * tabs should not blank out and refetch what was already loaded.
 */
const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t, locale } = useLocale();

  const list = useQuery(campaignsListQueryOptions());
  const banners = useQuery(campaignBannersQueryOptions());

  return (
    <CampaignsPage
      search={search}
      items={list.data?.items ?? []}
      banners={banners.data?.items ?? []}
      locale={locale}
      t={t}
      loading={list.isPending}
      bannersLoading={banners.isPending}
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
