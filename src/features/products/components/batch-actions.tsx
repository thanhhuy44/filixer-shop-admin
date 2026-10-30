import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

/**
 * Floating batch pill — TASK-2.3: appears when at least one row is selected,
 * stays reachable (44px targets) and only offers actions that exist today.
 */

export interface BatchActionsProps {
  readonly count: number;
  readonly t: (key: string) => string;
  readonly onArchive: () => void;
  readonly onDelete: () => void;
  readonly onClear: () => void;
}

export const BatchActions = ({
  count,
  t,
  onArchive,
  onDelete,
  onClear,
}: BatchActionsProps): ReactNode => {
  if (count === 0) return null;

  return (
    <div
      data-testid="batch-actions"
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 shadow-lg"
    >
      <span className="text-sm font-medium">
        {t("products.selected_count").replace("{count}", String(count))}
      </span>
      <Button
        size="sm"
        variant="secondary"
        onClick={onArchive}
        data-testid="batch-archive"
      >
        {t("products.bulk_archive")}
      </Button>
      <Button
        size="sm"
        variant="destructive"
        onClick={onDelete}
        data-testid="batch-delete"
      >
        {t("products.bulk_delete")}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={onClear}
        data-testid="batch-clear"
      >
        {t("products.clear_selection")}
      </Button>
    </div>
  );
};
