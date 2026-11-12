import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { OrdersPage } from "@/features/orders";
import { ordersListQueryOptions } from "@/features/orders/query";
import type { OrderSearch } from "@/features/orders/schema";
import {
  ORDER_SEARCH_DEFAULTS,
  orderSearchFrom,
} from "@/features/orders/schema";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";

/**
 * `/admin/orders` — Screen 16 (spec §4.16). Thin: URL contract in `schema.ts`,
 * query options in `query.ts`, screens in the feature root.
 *
 * One query is enough: `orders.list` already carries the customer snapshot, the
 * three statuses, the summed `itemCount` and `totalPrice`, so the table never
 * fans out per row.
 */

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t, locale } = useLocale();

  const list = useQuery(ordersListQueryOptions(search));

  const setSearch = (patch: Partial<OrderSearch>): void => {
    void navigate({
      to: "/admin/orders",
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
    <OrdersPage
      search={search}
      items={list.data?.items ?? []}
      locale={locale}
      total={list.data?.total ?? 0}
      totalPages={list.data?.totalPages ?? 1}
      loading={list.isPending}
      t={t}
      onSearchChange={(q) => setSearch({ q, page: 1 })}
      onStatusChange={(status) => setSearch({ status, page: 1 })}
      onFinancialChange={(financialStatus) =>
        setSearch({ financialStatus, page: 1 })
      }
      onFulfillmentChange={(fulfillmentStatus) =>
        setSearch({ fulfillmentStatus, page: 1 })
      }
      onPageChange={(page) => setSearch({ page })}
      onClearFilters={() =>
        setSearch({
          q: ORDER_SEARCH_DEFAULTS.q,
          status: ORDER_SEARCH_DEFAULTS.status,
          financialStatus: ORDER_SEARCH_DEFAULTS.financialStatus,
          fulfillmentStatus: ORDER_SEARCH_DEFAULTS.fulfillmentStatus,
          page: 1,
        })
      }
      onView={(item) => {
        void navigate({
          to: "/admin/orders/$orderId",
          params: { orderId: item.id },
        });
      }}
    />
  );
};

export const Route = createFileRoute("/_authed/admin/orders")({
  validateSearch: orderSearchFrom,
  // Defaults resolved by `validateSearch` would otherwise be written into every
  // URL, so a shared link would look filtered when nothing is filtered.
  search: {
    middlewares: [stripSearchParams(ORDER_SEARCH_DEFAULTS)],
  },
  // Four status filters and the page window all reach the factory's input.
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    prefetchRouteQuery(context.queryClient, ordersListQueryOptions(deps)),
  component: Page,
});
