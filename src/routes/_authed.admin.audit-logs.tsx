import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { AuditLogsPage } from "@/features/audit-logs";
import { auditLogsQueryOptions } from "@/features/audit-logs/query";
import {
  AUDIT_SEARCH_DEFAULTS,
  auditSearchFrom,
} from "@/features/audit-logs/schema";
import type { AuditSearch } from "@/features/audit-logs/schema";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";

/**
 * `/admin/audit-logs` — Screen 18. Thin route: URL contract, one query, and the
 * URL writes. Everything the screen draws lives in `src/features/audit-logs/`.
 *
 * RBAC is **not** re-checked here: `audit.listAuditLogs` is behind
 * `requireModule("audit_logs")`, and the `_authed` shell already renders
 * `ForbiddenCard` for a role whose matrix lacks the module. A second client-side
 * gate would be a copy of the matrix, and copies drift.
 */

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { t, locale } = useLocale();

  const list = useQuery(auditLogsQueryOptions(search));

  const setSearch = (patch: Partial<AuditSearch>): void => {
    void navigate({
      to: "/admin/audit-logs",
      search: { ...search, ...patch },
      replace: true,
    });
  };

  return (
    <AuditLogsPage
      search={search}
      items={list.data?.items ?? []}
      total={list.data?.total ?? 0}
      page={list.data?.page ?? search.page}
      pageSize={list.data?.pageSize ?? search.pageSize}
      totalPages={list.data?.totalPages ?? 0}
      locale={locale}
      t={t}
      loading={list.isPending}
      error={list.isError}
      isRetrying={list.isFetching}
      onRetry={() => {
        void list.refetch();
      }}
      onSearchChange={(q) => setSearch({ q, page: 1 })}
      onActionChange={(action) =>
        setSearch({ action: action as AuditSearch["action"], page: 1 })
      }
      onEntityTypeChange={(entityType) =>
        setSearch({
          entityType: entityType as AuditSearch["entityType"],
          page: 1,
        })
      }
      onDateChange={(from, to) => setSearch({ from, to, page: 1 })}
      // `pageSize` is `number` in the contract (the refine narrows nothing), so
      // no assertion is needed here — the schema rejects a bad value anyway.
      onPageSizeChange={(pageSize) => setSearch({ pageSize, page: 1 })}
      onPageChange={(page) => setSearch({ page })}
      onClearFilters={() => {
        void navigate({
          to: "/admin/audit-logs",
          search: AUDIT_SEARCH_DEFAULTS,
          replace: true,
        });
      }}
    />
  );
};

export const Route = createFileRoute("/_authed/admin/audit-logs")({
  validateSearch: auditSearchFrom,
  // The defaults are resolved by `validateSearch`, so without this every visit
  // would write `?q=&action=all&page=1&pageSize=50` into the URL.
  search: {
    middlewares: [stripSearchParams(AUDIT_SEARCH_DEFAULTS)],
  },
  // Every filter, the page and the page size are part of the input the factory
  // builds, so the whole search is the dependency.
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    prefetchRouteQuery(context.queryClient, auditLogsQueryOptions(deps)),
  component: Page,
});
