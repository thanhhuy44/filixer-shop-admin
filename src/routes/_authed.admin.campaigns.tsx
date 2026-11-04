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
import type { CampaignSearch } from "@/features/campaigns/schema";
import { useLocale } from "@/i18n/context";

/**
 * `/admin/campaigns` — Screen 7. Thin on purpose: the URL contract lives in
 * `schema.ts`, every procedure input is built in `query.ts` (including the
 * `enabled` flag that keeps the Banners tab from loading until it is opened),
 * and filters are written back to the URL so a filtered view stays shareable.
 *
 * Filter changes use `replace`, so typing in the search box does not stack a
 * history entry per debounce tick; the tab switch keeps `push` semantics.
 */
const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t, locale } = useLocale();

  const list = useQuery(campaignsListQueryOptions(search));
  const banners = useQuery(campaignBannersQueryOptions(search));

  const setSearch = (patch: Partial<CampaignSearch>): void => {
    void navigate({
      to: "/admin/campaigns",
      search: { ...search, ...patch },
      replace: true,
    });
  };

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
          search: { ...search, tab },
          replace: true,
        });
      }}
      onSearchChange={(q) => setSearch({ q })}
      onStatusChange={(status) => setSearch({ status })}
      onSortChange={(sortBy) => setSearch({ sortBy })}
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
