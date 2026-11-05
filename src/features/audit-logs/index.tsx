import { useState } from "react";
import type { ReactNode } from "react";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ShieldCheckIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import type { Translate } from "@/i18n/context";
import type { AuditLogItem } from "@/orpc/schema/audit";

import { AuditDiffDialog } from "./components/audit-diff-dialog";
import { AuditFilterBar } from "./filter";
import { AuditLogList } from "./list";
import type { AuditSearch } from "./schema";

/**
 * `/admin/audit-logs` — §4.18 page assembly.
 *
 * The route owns the query and the URL writes; this file decides what is on
 * screen and which row is open in the inspector.
 *
 * The screen is **read-only by construction**: the only interactive elements it
 * can render are filters, paging and the inspect button. There is no delete, no
 * edit and no purge — not disabled, not hidden, absent. The badge in the header
 * states the invariant the database enforces (a trigger rejects UPDATE/DELETE),
 * so the UI never implies an affordance the ledger does not have.
 */

export interface AuditLogsPageProps {
  readonly search: AuditSearch;
  readonly items: readonly AuditLogItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly locale: string;
  readonly t: Translate;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly isRetrying?: boolean;
  readonly onRetry: () => void;
  readonly onSearchChange: (query: string) => void;
  readonly onActionChange: (action: string) => void;
  readonly onEntityTypeChange: (entityType: string) => void;
  readonly onDateChange: (
    from: string | undefined,
    to: string | undefined,
  ) => void;
  readonly onPageSizeChange: (pageSize: number) => void;
  readonly onPageChange: (page: number) => void;
  readonly onClearFilters: () => void;
}

export const AuditLogsPage = ({
  search,
  items,
  total,
  page,
  pageSize,
  totalPages,
  locale,
  t,
  loading = false,
  error = false,
  isRetrying = false,
  onRetry,
  onSearchChange,
  onActionChange,
  onEntityTypeChange,
  onDateChange,
  onPageSizeChange,
  onPageChange,
  onClearFilters,
}: AuditLogsPageProps): ReactNode => {
  const [inspected, setInspected] = useState<AuditLogItem | null>(null);

  const hasFilters =
    search.q !== "" ||
    search.action !== "all" ||
    search.entityType !== "all" ||
    search.from !== undefined ||
    search.to !== undefined;

  const firstRow = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastRow = Math.min(page * pageSize, total);

  return (
    <main data-testid="audit-page" className="flex flex-col gap-4 p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-foreground">
            {t("audit.title")}
          </h1>
          <p className="text-sm text-fg-secondary">{t("audit.subtitle")}</p>
        </div>
        <Badge
          variant="outline"
          data-testid="audit-immutable-badge"
          className="border-success/40 bg-success-soft text-success"
        >
          <ShieldCheckIcon aria-hidden="true" className="size-3" />
          {t("audit.immutable_badge")}
        </Badge>
      </header>

      <AuditFilterBar
        search={search}
        t={t}
        onSearchChange={onSearchChange}
        onActionChange={onActionChange}
        onEntityTypeChange={onEntityTypeChange}
        onDateChange={onDateChange}
        onPageSizeChange={onPageSizeChange}
        onClearFilters={onClearFilters}
      />

      {error ? (
        <BackendErrorCard t={t} onRetry={onRetry} isRetrying={isRetrying} />
      ) : (
        <Card>
          <CardContent className="p-0">
            <AuditLogList
              items={items}
              locale={locale}
              t={t}
              loading={loading}
              hasFilters={hasFilters}
              onInspect={setInspected}
              onClearFilters={onClearFilters}
            />
          </CardContent>
        </Card>
      )}

      {error ? null : (
        <footer
          data-testid="audit-pagination"
          className="flex flex-wrap items-center justify-between gap-2"
        >
          {/* Composed from parts rather than a template: the project's `t()`
              has no interpolation, and a `{first}` placeholder that nobody
              fills would render literally. */}
          <p className="text-xs text-muted-foreground">
            {firstRow}–{lastRow} {t("audit.of_total")} {total}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              data-testid="audit-prev-page"
              aria-label={t("audit.prev_page")}
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeftIcon aria-hidden="true" />
            </Button>
            <span
              data-testid="audit-page-indicator"
              className="font-mono text-xs text-fg-secondary"
            >
              {page} / {Math.max(totalPages, 1)}
            </span>
            <Button
              variant="outline"
              size="icon-sm"
              data-testid="audit-next-page"
              aria-label={t("audit.next_page")}
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRightIcon aria-hidden="true" />
            </Button>
          </div>
        </footer>
      )}

      <AuditDiffDialog
        open={inspected !== null}
        onOpenChange={(open) => {
          if (!open) setInspected(null);
        }}
        item={inspected}
        locale={locale}
        t={t}
      />
    </main>
  );
};
