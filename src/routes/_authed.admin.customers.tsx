import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { CustomersPage } from "@/features/customers";
import { customersListQueryOptions } from "@/features/customers/query";
import type { CustomerSearch } from "@/features/customers/schema";
import {
  CUSTOMER_SEARCH_DEFAULTS,
  customerSearchFrom,
} from "@/features/customers/schema";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useLocale } from "@/i18n/context";

/**
 * `/admin/customers` — Screen 13 (spec §4.13). Thin: URL contract in
 * `schema.ts`, query options in `query.ts`, screens in the feature root.
 *
 * One query is enough: `customers.list` already returns `defaultAddress` for the
 * city column. `fulfillment` never reaches this route (nav hides it and the
 * server answers FORBIDDEN on all six procedures), so the page does not need a
 * read-only variant of itself.
 */

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t, locale } = useLocale();

  const list = useQuery(customersListQueryOptions(search));

  const setSearch = (patch: Partial<CustomerSearch>): void => {
    void navigate({
      to: "/admin/customers",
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
    <CustomersPage
      search={search}
      customers={list.data?.items ?? []}
      locale={locale}
      total={list.data?.total ?? 0}
      totalPages={list.data?.totalPages ?? 1}
      loading={list.isPending}
      t={t}
      onSearchChange={(q) => setSearch({ q, page: 1 })}
      onTagChange={(tag) => setSearch({ tag, page: 1 })}
      onPageChange={(page) => setSearch({ page })}
      onClearFilters={() =>
        setSearch({
          q: CUSTOMER_SEARCH_DEFAULTS.q,
          tag: CUSTOMER_SEARCH_DEFAULTS.tag,
          page: 1,
        })
      }
    />
  );
};

export const Route = createFileRoute("/_authed/admin/customers")({
  validateSearch: customerSearchFrom,
  // Defaults resolved by `validateSearch` would otherwise be written into every
  // URL, so a shared link would look filtered when nothing is filtered.
  search: {
    middlewares: [stripSearchParams(CUSTOMER_SEARCH_DEFAULTS)],
  },
  component: Page,
});
