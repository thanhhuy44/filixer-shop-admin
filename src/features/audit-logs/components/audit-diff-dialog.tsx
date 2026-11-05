import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AuditLogItem } from "@/orpc/schema/audit";

import {
  actionLabelKey,
  actorInitials,
  clientLabel,
  diffRows,
  EMPTY_VALUE,
  entityLabelKey,
  fieldLabel,
  formatAuditTimestamp,
} from "../model";

/**
 * §4.18 JSON diff inspector — read-only, side by side.
 *
 * Both sides are always rendered, even when one is empty: a `create` has no
 * "before" and a `delete` has no "after", and hiding that column would make the
 * pair look like an edit. An empty side says so in words instead of showing a
 * blank box.
 *
 * Nothing here can modify a row — the footer states the invariant because the
 * user is one click away from thinking "I could fix this here".
 */

export interface AuditDiffDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly item: AuditLogItem | null;
  readonly locale: string;
  readonly t: (key: string) => string;
}

interface ValuePanelProps {
  readonly title: string;
  readonly rows: readonly { readonly key: string; readonly value: string }[];
  readonly tone: "before" | "after";
  readonly sign: string;
  readonly emptyLabel: string;
  readonly testId: string;
}

const PANEL_TONE: Record<"before" | "after", string> = {
  before: "border-destructive/30 bg-destructive-soft/50 text-destructive",
  after: "border-success/30 bg-success-soft/50 text-success",
};

const ValuePanel = ({
  title,
  rows,
  tone,
  sign,
  emptyLabel,
  testId,
}: ValuePanelProps): ReactNode => (
  <section className="flex min-w-0 flex-col gap-2">
    <h3 className="text-xs font-semibold text-fg-secondary">{title}</h3>
    <div
      data-testid={testId}
      className={`min-h-24 overflow-x-auto rounded-md border p-3 font-mono text-xs ${PANEL_TONE[tone]}`}
    >
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{emptyLabel}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {rows.map((row) => (
            <li key={row.key} className="whitespace-pre-wrap break-all">
              <span aria-hidden="true">{sign} </span>
              <span className="font-semibold">{row.key}</span>
              {": "}
              <span>{row.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  </section>
);

export const AuditDiffDialog = ({
  open,
  onOpenChange,
  item,
  locale,
  t,
}: AuditDiffDialogProps): ReactNode => {
  const rows = item === null ? [] : diffRows(item.oldValues, item.newValues);

  // A side that is `null` in the ledger means "there was nothing" / "nothing
  // remains", which is a sentence, not a column of dashes.
  const beforeMissing =
    item === null || item.oldValues === null || item.oldValues === undefined;
  const afterMissing =
    item === null || item.newValues === null || item.newValues === undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="audit-diff-dialog" className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("audit.diff_title")}</DialogTitle>
          <DialogDescription>
            {item === null
              ? EMPTY_VALUE
              : `${t(actionLabelKey(item.action))} · ${item.actorName} · ${formatAuditTimestamp(item.occurredAt, locale)}`}
          </DialogDescription>
        </DialogHeader>

        {item === null ? null : (
          <>
            <dl
              data-testid="audit-diff-meta"
              className="grid grid-cols-1 gap-2 rounded-md border border-border bg-surface-raised p-3 text-xs sm:grid-cols-2"
            >
              <div className="flex flex-col">
                <dt className="text-2xs text-muted-foreground">
                  {t("audit.meta_entity_type")}
                </dt>
                <dd className="font-medium text-foreground">
                  {t(entityLabelKey(item.entityType))}
                </dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-2xs text-muted-foreground">
                  {t("audit.meta_entity_id")}
                </dt>
                <dd className="break-all font-mono text-2xs text-foreground">
                  {item.entityId ?? EMPTY_VALUE}
                </dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-2xs text-muted-foreground">
                  {t("audit.meta_actor")}
                </dt>
                <dd className="flex items-center gap-1.5 text-foreground">
                  <span
                    aria-hidden="true"
                    className="flex size-5 items-center justify-center rounded-full bg-surface text-2xs font-semibold text-fg-secondary"
                  >
                    {actorInitials(item.actorName)}
                  </span>
                  <span className="truncate">{item.actorName}</span>
                </dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-2xs text-muted-foreground">
                  {t("audit.meta_client")}
                </dt>
                <dd className="font-mono text-2xs text-foreground">
                  {clientLabel(item.ip, item.userAgent)}
                </dd>
              </div>
            </dl>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <ValuePanel
                title={t("audit.diff_before")}
                testId="audit-diff-before"
                tone="before"
                sign="-"
                emptyLabel={t("audit.diff_no_before")}
                rows={
                  beforeMissing
                    ? []
                    : rows.map((row) => ({
                        key: fieldLabel(row.key),
                        value: row.before,
                      }))
                }
              />
              <ValuePanel
                title={t("audit.diff_after")}
                testId="audit-diff-after"
                tone="after"
                sign="+"
                emptyLabel={t("audit.diff_no_after")}
                rows={
                  afterMissing
                    ? []
                    : rows.map((row) => ({
                        key: fieldLabel(row.key),
                        value: row.after,
                      }))
                }
              />
            </div>
          </>
        )}

        <DialogFooter className="flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-2xs text-muted-foreground">
            {t("audit.diff_immutable_note")}
          </p>
          <Button
            variant="secondary"
            size="sm"
            data-testid="audit-diff-close"
            onClick={() => onOpenChange(false)}
          >
            {t("audit.diff_close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
