import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { InventoryLevelItem } from "@/orpc/schema/inventory";

import { AdjustmentDialog } from "./components/adjustment-dialog";
import { TransferDialog } from "./components/transfer-dialog";
import type { LocationOption } from "./filter";
import { InventoryFilter } from "./filter";
import { InventoryList } from "./list";
import type { AdjustmentReason } from "./model";
import type { InventorySearch, InventoryStockStatus } from "./schema";

/**
 * `/admin/inventory` — screen assembly (TASK-4.2, spec §4.11). No query here:
 * the route owns data fetching and passes rows down, so this file stays a pure
 * "put the pieces in order" component and is testable without oRPC.
 *
 * The adjustment/transfer dialogs are the next PR; this screen ships read-only
 * rather than with buttons that open nothing.
 */

export interface InventoryPageProps {
  readonly search: InventorySearch;
  readonly items: readonly InventoryLevelItem[];
  readonly locations: readonly LocationOption[];
  readonly locationLabels: Readonly<Record<string, string>>;
  readonly total: number;
  readonly totalPages: number;
  readonly loading?: boolean;
  readonly t: (key: string) => string;
  readonly onSearchChange: (value: string) => void;
  readonly onLocationChange: (locationId: string | undefined) => void;
  readonly onStockStatusChange: (value: InventoryStockStatus) => void;
  readonly onPageChange: (page: number) => void;
  readonly onClearFilters: () => void;
  readonly role: string;
  readonly saving?: boolean;
  readonly adjustError?: string | null;
  readonly transferError?: string | null;
  /** Row the adjustment dialog is open for; the route owns this state because
   *  it owns the mutation and must close the dialog on success. */
  readonly adjusting: InventoryLevelItem | null;
  readonly transferring: InventoryLevelItem | null;
  readonly onOpenAdjust: (item: InventoryLevelItem) => void;
  readonly onOpenTransfer: (item: InventoryLevelItem) => void;
  readonly onCloseAdjust: () => void;
  readonly onCloseTransfer: () => void;
  readonly onAdjust: (input: {
    delta: number;
    reason: AdjustmentReason;
    note?: string;
  }) => void;
  readonly onTransfer: (input: {
    toLocationId: string;
    quantity: number;
    note?: string;
  }) => void;
}

export const InventoryPage = ({
  search,
  items,
  locations,
  locationLabels,
  total,
  totalPages,
  loading = false,
  t,
  onSearchChange,
  onLocationChange,
  onStockStatusChange,
  onPageChange,
  onClearFilters,
  role,
  saving = false,
  adjustError = null,
  transferError = null,
  adjusting,
  transferring,
  onOpenAdjust,
  onOpenTransfer,
  onCloseAdjust,
  onCloseTransfer,
  onAdjust,
  onTransfer,
}: InventoryPageProps): ReactNode => {
  const hasFilters =
    search.q !== "" ||
    search.stockStatus !== "all" ||
    search.locationId !== undefined;

  return (
    <main data-testid="inventory-page" className="flex flex-col gap-4 p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold text-foreground">
          {t("inventory.title")}
        </h1>
        <p className="text-sm text-fg-secondary">{t("inventory.subtitle")}</p>
      </header>

      <InventoryFilter
        q={search.q}
        locationId={search.locationId}
        stockStatus={search.stockStatus}
        locations={locations}
        t={t}
        onSearchChange={onSearchChange}
        onLocationChange={onLocationChange}
        onStockStatusChange={onStockStatusChange}
      />

      <div className="rounded-lg border border-border bg-card">
        <InventoryList
          items={items}
          locationLabels={locationLabels}
          loading={loading}
          hasFilters={hasFilters}
          t={t}
          onClearFilters={onClearFilters}
          onAdjust={onOpenAdjust}
          onTransfer={onOpenTransfer}
        />
      </div>

      {items.length > 0 ? (
        <div className="flex items-center justify-between text-xs text-fg-secondary">
          <span data-testid="inventory-total">
            {t("inventory.total_rows")}: {total}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={search.page <= 1}
              onClick={() => onPageChange(search.page - 1)}
            >
              {t("inventory.prev_page")}
            </Button>
            <span className="font-mono">
              {search.page} / {Math.max(totalPages, 1)}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={search.page >= totalPages}
              onClick={() => onPageChange(search.page + 1)}
            >
              {t("inventory.next_page")}
            </Button>
          </div>
        </div>
      ) : null}

      <AdjustmentDialog
        item={adjusting}
        role={role}
        locationName={
          adjusting ? (locationLabels[adjusting.locationId] ?? "") : ""
        }
        t={t}
        saving={saving}
        error={adjustError}
        onClose={onCloseAdjust}
        onSave={onAdjust}
      />

      <TransferDialog
        item={transferring}
        locations={locations}
        t={t}
        saving={saving}
        error={transferError}
        onClose={onCloseTransfer}
        onSave={onTransfer}
      />
    </main>
  );
};
