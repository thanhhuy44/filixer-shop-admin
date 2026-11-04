import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { orpc } from "@/orpc/client";

/**
 * `/admin/campaigns` — Screen 7. Thin on purpose: the URL contract lives in
 * `schema.ts`, every procedure input is built in `query.ts` (including the
 * `enabled` flag that keeps the Banners tab from loading until it is opened),
 * and filters are written back to the URL so a filtered view stays shareable.
 *
 * Deleting a campaign also changes the banner list: `campaign_banners.campaign_id`
 * is `on delete set null`, so a deleted campaign's banners reappear in the orphan
 * group. Both lists are invalidated for that reason, not just the campaigns one.
 */
const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t, locale } = useLocale();

  const queryClient = useQueryClient();

  const list = useQuery(campaignsListQueryOptions(search));
  const banners = useQuery(campaignBannersQueryOptions(search));

  const invalidateBanners = (): void => {
    void queryClient.invalidateQueries({
      queryKey: orpc.campaigns.listBanners.key(),
    });
  };

  const removeCampaign = useMutation({
    ...orpc.campaigns.delete.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: orpc.campaigns.list.key(),
      });
      invalidateBanners();
    },
  });

  const removeBanner = useMutation({
    ...orpc.campaigns.deleteBanner.mutationOptions(),
    onSuccess: invalidateBanners,
  });

  const reorder = useMutation({
    ...orpc.campaigns.reorderBanners.mutationOptions(),
    onSuccess: invalidateBanners,
  });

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
      onDeleteCampaign={(id) => removeCampaign.mutate({ id })}
      onDeleteBanner={(id) => removeBanner.mutate({ id })}
      onReorderBanners={(items) => reorder.mutate({ items: [...items] })}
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
