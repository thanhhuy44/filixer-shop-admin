import { useState } from "react";
import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { CampaignsPage } from "@/features/campaigns";
import {
  bannerFormToInput,
  bannerToFormValues,
  campaignFormToInput,
  campaignToFormValues,
  saveErrorKey,
} from "@/features/campaigns/model";
import {
  campaignBannersQueryOptions,
  campaignGetQueryOptions,
  campaignsListQueryOptions,
  createBannerMutationOptions,
  createCampaignMutationOptions,
  deleteBannerMutationOptions,
  deleteCampaignMutationOptions,
  reorderBannersMutationOptions,
  toggleBannerActiveMutationOptions,
  updateBannerMutationOptions,
  updateCampaignMutationOptions,
} from "@/features/campaigns/query";
import {
  CAMPAIGN_SEARCH_DEFAULTS,
  campaignSearchFrom,
} from "@/features/campaigns/schema";
import type {
  BannerFormValues,
  CampaignFormValues,
  CampaignSearch,
} from "@/features/campaigns/schema";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";
import type { CampaignBanner, CampaignListItem } from "@/orpc/schema/campaign";

/**
 * `/admin/campaigns` — Screen 7. Routing, dialog targets and mutations only:
 * every procedure input, key and invalidation lives in `query.ts`.
 *
 * The edit target is kept here, not inside the page, because the dialog reads
 * `campaigns.get` for that id. The query is `enabled` on a real id, so nothing
 * is fetched until a dialog actually opens.
 */

const EMPTY_BANNER: BannerFormValues = {
  title: "",
  placement: "home_hero",
  campaignId: "",
  targetUrl: "",
  desktopImageUrl: "",
  mobileImageUrl: "",
  isActive: true,
  startsAt: "",
  endsAt: "",
};

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t, locale } = useLocale();

  const queryClient = useQueryClient();

  const [campaignTarget, setCampaignTarget] = useState<
    CampaignListItem | "new" | null
  >(null);
  const [bannerTarget, setBannerTarget] = useState<
    CampaignBanner | "new" | null
  >(null);

  const list = useQuery(campaignsListQueryOptions(search));
  const banners = useQuery(campaignBannersQueryOptions(search));

  const detailId =
    campaignTarget !== null && campaignTarget !== "new"
      ? campaignTarget.id
      : null;
  const detail = useQuery(campaignGetQueryOptions(detailId));

  const removeCampaign = useMutation(
    deleteCampaignMutationOptions(queryClient),
  );
  const removeBanner = useMutation(deleteBannerMutationOptions(queryClient));
  const reorder = useMutation(reorderBannersMutationOptions(queryClient));
  const createCampaign = useMutation(
    createCampaignMutationOptions(queryClient),
  );
  const updateCampaign = useMutation(
    updateCampaignMutationOptions(queryClient),
  );
  const createBanner = useMutation(createBannerMutationOptions(queryClient));
  const updateBanner = useMutation(updateBannerMutationOptions(queryClient));
  const toggleBanner = useMutation(
    toggleBannerActiveMutationOptions(queryClient),
  );

  const campaignKeys = saveErrorKey(
    createCampaign.error ?? updateCampaign.error,
  );
  const bannerKeys = saveErrorKey(createBanner.error ?? updateBanner.error);

  const items = list.data?.items ?? [];
  const bannerItems = banners.data?.items ?? [];

  const setSearch = (patch: Partial<CampaignSearch>): void => {
    void navigate({
      to: "/admin/campaigns",
      search: { ...search, ...patch },
      replace: true,
    });
  };

  const campaignIsNew = campaignTarget === "new";
  const campaignRow =
    campaignTarget !== null && campaignTarget !== "new" ? campaignTarget : null;

  const detailState: "loading" | "error" | "ready" = campaignIsNew
    ? "ready"
    : detailId === null
      ? "ready"
      : detail.isPending
        ? "loading"
        : detail.isError
          ? "error"
          : "ready";

  const submitCampaign = (values: CampaignFormValues): void => {
    const input = campaignFormToInput(values);

    if (campaignIsNew) {
      createCampaign.mutate(input, {
        onSuccess: () => setCampaignTarget(null),
      });
      return;
    }

    if (campaignRow) {
      updateCampaign.mutate(
        { ...input, id: campaignRow.id },
        { onSuccess: () => setCampaignTarget(null) },
      );
    }
  };

  const submitBanner = (values: BannerFormValues): void => {
    if (bannerTarget !== "new" && bannerTarget !== null) {
      updateBanner.mutate(
        {
          ...bannerFormToInput(values, bannerTarget.position),
          id: bannerTarget.id,
        },
        { onSuccess: () => setBannerTarget(null) },
      );
      return;
    }

    const groupSize = bannerItems.filter(
      (banner) => banner.placement === values.placement,
    ).length;

    createBanner.mutate(bannerFormToInput(values, groupSize), {
      onSuccess: () => setBannerTarget(null),
    });
  };

  return (
    <CampaignsPage
      search={search}
      items={items}
      banners={bannerItems}
      locale={locale}
      t={t}
      loading={list.isPending}
      bannersLoading={banners.isPending}
      campaignDialog={{
        open: campaignTarget !== null,
        mode: campaignIsNew ? "create" : "edit",
        initial: campaignIsNew
          ? null
          : detail.data
            ? campaignToFormValues(detail.data)
            : campaignRow
              ? campaignToFormValues(campaignRow)
              : null,
        formKey: campaignIsNew ? "new" : (campaignRow?.id ?? "edit"),
        detailState,
        detailError: detail.isError ? detail.error.message : null,
        utmLocked: (campaignRow?.attributedOrders ?? 0) > 0,
        saving: createCampaign.isPending || updateCampaign.isPending,
        submitError: campaignKeys === null ? null : t(campaignKeys),
      }}
      bannerDialog={{
        open: bannerTarget !== null,
        mode: bannerTarget === "new" ? "create" : "edit",
        initial:
          bannerTarget !== null && bannerTarget !== "new"
            ? bannerToFormValues(bannerTarget)
            : EMPTY_BANNER,
        formKey:
          bannerTarget !== null && bannerTarget !== "new"
            ? bannerTarget.id
            : "new-banner",
        saving: createBanner.isPending || updateBanner.isPending,
        submitError: bannerKeys === null ? null : t(bannerKeys),
      }}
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
      onReorderBanners={(positioned) =>
        reorder.mutate({ items: [...positioned] })
      }
      onToggleActiveBanner={(banner, isActive) =>
        toggleBanner.mutate({ id: banner.id, isActive })
      }
      pendingToggleId={
        toggleBanner.isPending ? toggleBanner.variables.id : null
      }
      toggleError={
        toggleBanner.error === null ? null : t("campaigns.toggle_failed")
      }
      // The mutation owns the message: dismissing it clears the error so the
      // banner does not outlive the attempt it describes.
      onDismissToggleError={() => toggleBanner.reset()}
      // Banner assets share the storage contract with product media: while the
      // status is unknown or a key is missing there is no seam at all, and the
      // uploader disables itself with the reason (BUG-1).
      onRetryCampaignDetail={() => {
        void detail.refetch();
      }}
      onOpenCreateCampaign={() => setCampaignTarget("new")}
      onOpenEditCampaign={(campaign) => setCampaignTarget(campaign)}
      onCampaignDialogChange={(open) => {
        if (!open) setCampaignTarget(null);
      }}
      onSubmitCampaign={submitCampaign}
      onOpenCreateBanner={() => setBannerTarget("new")}
      onOpenEditBanner={(banner) => setBannerTarget(banner)}
      onBannerDialogChange={(open) => {
        if (!open) setBannerTarget(null);
      }}
      onSubmitBanner={submitBanner}
    />
  );
};

export const Route = createFileRoute("/_authed/admin/campaigns")({
  validateSearch: campaignSearchFrom,
  search: {
    middlewares: [stripSearchParams(CAMPAIGN_SEARCH_DEFAULTS)],
  },
  loaderDeps: ({ search }) => search,
  /**
   * The list always; the banners only on their tab, because
   * `campaignBannersQueryOptions` is `enabled` on `tab === "banners"` and
   * `ensureQueryData` ignores `enabled` — prefetching it unconditionally would
   * fetch exactly what the component is written not to ask for.
   *
   * `campaigns.get` stays client-only on purpose: its `enabled` flag is a dialog
   * target (`campaignTarget`), which is local state, so there is nothing for a
   * loader to know before the operator clicks a row.
   */
  loader: async ({ context, deps }) => {
    await prefetchRouteQuery(
      context.queryClient,
      campaignsListQueryOptions(deps),
    );

    if (deps.tab === "banners") {
      await prefetchRouteQuery(
        context.queryClient,
        campaignBannersQueryOptions(deps),
      );
    }
  },
  component: Page,
});
