import type { ReactNode } from "react";

import { EyeIcon, ScrollTextIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AuditLogItem } from "@/orpc/schema/audit";

import {
  actionLabelKey,
  actionTone,
  actorInitials,
  clientLabel,
  EMPTY_VALUE,
  entityLabelKey,
  formatAuditTimestamp,
  shortId,
  summarizeChange,
} from "./model";

/**
 * §4.18 ledger table. 40px rows (`h-10 py-0`) per the table standard.
 *
 * There is **no edit and no delete affordance anywhere on this screen**, and
 * that is a design decision, not an omission: `audit_logs` is append-only in the
 * database (a trigger rejects UPDATE and DELETE), so a control that hinted
 * otherwise would be lying about what the ledger is. The only per-row action is
 * "inspect", which opens a read-only diff.
 */

const ROW_HEIGHT = "h-10 py-0";

const SKELETON_ROWS = 8;

export interface AuditLogListProps {
  readonly items: readonly AuditLogItem[];
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly loading?: boolean;
  readonly hasFilters?: boolean;
  readonly onInspect: (item: AuditLogItem) => void;
  readonly onClearFilters?: () => void;
}

const ActorCell = ({
  item,
  t,
}: {
  readonly item: AuditLogItem;
  readonly t: (key: string) => string;
}): ReactNode => (
  <div className="flex min-w-0 items-center gap-2">
    <span
      aria-hidden="true"
      data-testid="audit-actor-avatar"
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-raised font-mono text-2xs font-semibold text-fg-secondary"
    >
      {actorInitials(item.actorName)}
    </span>
    <div className="flex min-w-0 flex-col">
      <span className="truncate text-xs font-semibold text-foreground">
        {item.actorName}
      </span>
      <span className="truncate font-mono text-2xs text-muted-foreground">
        {item.actorEmail ?? t("audit.actor_no_email")}
      </span>
    </div>
  </div>
);

export const AuditLogList = ({
  items,
  locale,
  t,
  loading = false,
  hasFilters = false,
  onInspect,
  onClearFilters,
}: AuditLogListProps): ReactNode => {
  if (loading) {
    return (
      <div data-testid="audit-loading" className="flex flex-col gap-2 p-4">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    // "Nothing has happened yet" and "nothing matches" are different facts: the
    // first is a healthy empty ledger, the second is a filter to relax.
    return (
      <Empty data-testid="audit-empty" className="p-8">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ScrollTextIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            {t(hasFilters ? "audit.empty_filtered_title" : "audit.empty_title")}
          </EmptyTitle>
          <EmptyDescription>
            {t(hasFilters ? "audit.empty_filtered_body" : "audit.empty_body")}
          </EmptyDescription>
        </EmptyHeader>
        {hasFilters && onClearFilters ? (
          <Button
            variant="outline"
            size="sm"
            data-testid="audit-empty-clear"
            onClick={onClearFilters}
          >
            {t("audit.clear_filters")}
          </Button>
        ) : null}
      </Empty>
    );
  }

  return (
    <Table data-testid="audit-table">
      <TableHeader>
        <TableRow className={ROW_HEIGHT}>
          <TableHead className="py-0">{t("audit.col_time")}</TableHead>
          <TableHead className="py-0">{t("audit.col_actor")}</TableHead>
          <TableHead className="py-0">{t("audit.col_action")}</TableHead>
          <TableHead className="py-0">{t("audit.col_entity")}</TableHead>
          <TableHead className="py-0">{t("audit.col_change")}</TableHead>
          <TableHead className="py-0">{t("audit.col_client")}</TableHead>
          <TableHead className="py-0 pr-4 text-right">
            <span className="sr-only">{t("audit.col_inspect")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          const changes = summarizeChange(item);

          return (
            <TableRow
              key={item.id}
              data-testid="audit-row"
              className={ROW_HEIGHT}
            >
              <TableCell className="whitespace-nowrap py-0 font-mono text-xs text-muted-foreground">
                {formatAuditTimestamp(item.occurredAt, locale)}
              </TableCell>

              <TableCell className="py-0">
                <ActorCell item={item} t={t} />
              </TableCell>

              <TableCell className="py-0">
                <Badge
                  variant="outline"
                  data-testid="audit-action"
                  className={`text-2xs font-semibold ${actionTone(item.action)}`}
                >
                  {t(actionLabelKey(item.action))}
                </Badge>
              </TableCell>

              <TableCell className="py-0">
                <div className="flex flex-col">
                  <span className="text-xs text-fg-secondary">
                    {t(entityLabelKey(item.entityType))}
                  </span>
                  <span
                    data-testid="audit-entity-id"
                    className="font-mono text-2xs text-muted-foreground"
                  >
                    {shortId(item.entityId)}
                  </span>
                </div>
              </TableCell>

              <TableCell className="py-0">
                {changes.length === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    {EMPTY_VALUE}
                  </span>
                ) : (
                  <span
                    data-testid="audit-change"
                    className="block max-w-72 truncate font-mono text-2xs text-fg-secondary"
                    title={changes.join(" · ")}
                  >
                    {changes.join(" · ")}
                  </span>
                )}
              </TableCell>

              <TableCell className="whitespace-nowrap py-0 font-mono text-2xs text-muted-foreground">
                {clientLabel(item.ip, item.userAgent)}
              </TableCell>

              <TableCell className="py-0 pr-4 text-right">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  data-testid="audit-inspect"
                  aria-label={t("audit.inspect")}
                  onClick={() => onInspect(item)}
                >
                  <EyeIcon aria-hidden="true" />
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};
