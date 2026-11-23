import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { DiscountsPage } from "@/features/discounts";
import { discountsListQueryOptions } from "@/features/discounts/query";
import type { DiscountSearch } from "@/features/discounts/schema";
import {
  DISCOUNT_SEARCH_DEFAULTS,
  discountSearchFrom,
} from "@/features/discounts/schema";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";

/**
 * `/admin/discounts` — Screen 15 (spec §4.15). Thin: URL contract in
 * `schema.ts`, query options in `query.ts`, screens in the feature root.
 *
 * The status badge is derived in the list with the shared `discountStatusOf`,
 * not read from a stored column — `is_active` plus the two dates are the only
 * persisted truth.
 */

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t, locale } = useLocale();

  const list = useQuery(discountsListQueryOptions(search));

  const setSearch = (patch: Partial<DiscountSearch>): void => {
    void navigate({
      to: "/admin/discounts",
      search: { ...search, ...patch },
      replace: true,
    });
  };

  if (list.isError) {
    return (
      <main className="p-6">
        <BackendErrorCard
          t={t}
          isRetrying={list.isFetching}
          onRetry={() => {
            void list.refetch();
          }}
        />
      </main>
    );
  }

  return (
    <DiscountsPage
      search={search}
      items={list.data?.items ?? []}
      locale={locale}
      total={list.data?.total ?? 0}
      totalPages={list.data?.totalPages ?? 1}
      loading={list.isPending}
      t={t}
      onSearchChange={(q) => setSearch({ q, page: 1 })}
      onTypeChange={(type) => setSearch({ type, page: 1 })}
      onStatusChange={(status) => setSearch({ status, page: 1 })}
      onPageChange={(page) => setSearch({ page })}
      onCreate={() => {
        void navigate({ to: "/admin/discounts/new" });
      }}
      onView={(item) => {
        void navigate({
          to: "/admin/discounts/$discountId",
          params: { discountId: item.id },
        });
      }}
      onClearFilters={() =>
        setSearch({
          q: DISCOUNT_SEARCH_DEFAULTS.q,
          type: DISCOUNT_SEARCH_DEFAULTS.type,
          status: DISCOUNT_SEARCH_DEFAULTS.status,
          page: 1,
        })
      }
    />
  );
};

export const Route = createFileRoute("/_authed/admin/discounts")({
  validateSearch: discountSearchFrom,
  // Defaults resolved by `validateSearch` would otherwise be written into every
  // URL, so a shared link would look filtered when nothing is filtered.
  search: {
    middlewares: [stripSearchParams(DISCOUNT_SEARCH_DEFAULTS)],
  },
  // The factory reads every filter plus the page window, so the search is the
  // dependency as a whole.
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    prefetchRouteQuery(context.queryClient, discountsListQueryOptions(deps)),
  component: Page,
});
