import type { ReactNode } from "react";

import { SearchIcon } from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { InventoryStockStatus } from "./schema";
import { INVENTORY_STOCK_STATUSES } from "./schema";

/**
 * Inventory filter bar — Screen 11 §4.11. Every control is **URL state**: the
 * search box, the location select and the status tabs all write to search
 * params, so the screen is shareable and a reload keeps the view (the project
 * rule is that filters never live in component memory).
 *
 * The location select is controlled from the URL value, not a `defaultValue`
 * seeded from data — that pattern is what made the products category filter
 * claim a filter it never applied.
 */

export interface LocationOption {
  readonly id: string;
  readonly name: string;
}

export interface InventoryFilterProps {
  readonly q: string;
  readonly locationId: string | undefined;
  readonly stockStatus: InventoryStockStatus;
  readonly locations: readonly LocationOption[];
  readonly t: (key: string) => string;
  readonly onSearchChange: (value: string) => void;
  readonly onLocationChange: (locationId: string | undefined) => void;
  readonly onStockStatusChange: (value: InventoryStockStatus) => void;
}

/** Sentinel for the "all locations" option; never written to the URL. */
const ALL_LOCATIONS = "__all__";

export const InventoryFilter = ({
  q,
  locationId,
  stockStatus,
  locations,
  t,
  onSearchChange,
  onLocationChange,
  onStockStatusChange,
}: InventoryFilterProps): ReactNode => (
  <div
    data-testid="inventory-filter"
    className="flex flex-col gap-3 md:flex-row md:items-center"
  >
    <div className="relative md:w-72">
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-fg-secondary"
      />
      <Input
        value={q}
        onChange={(event) => onSearchChange(event.target.value)}
        aria-label={t("inventory.search_label")}
        placeholder={t("inventory.search_placeholder")}
        className="pl-8"
      />
    </div>

    <Tabs
      value={stockStatus}
      onValueChange={(value) =>
        onStockStatusChange(value as InventoryStockStatus)
      }
    >
      <TabsList>
        {INVENTORY_STOCK_STATUSES.map((value) => (
          <TabsTrigger key={value} value={value}>
            {t(`inventory.stock_filter.${value}`)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>

    <div className="md:ml-auto">
      <Select
        value={locationId ?? ALL_LOCATIONS}
        onValueChange={(value) =>
          onLocationChange(
            value === ALL_LOCATIONS ? undefined : (value ?? undefined),
          )
        }
        // Base UI renders `Select.Value` as the raw value unless it knows the
        // labels, which is why the closed trigger showed `__all__` instead of
        // "All locations". `items` is that knowledge (@base-ui/react 1.9.0,
        // select/root/SelectRoot.d.ts:114).
        items={{
          [ALL_LOCATIONS]: t("inventory.location_all"),
          ...Object.fromEntries(
            locations.map((location) => [location.id, location.name]),
          ),
        }}
      >
        <SelectTrigger
          className="w-48"
          aria-label={t("inventory.location_label")}
        >
          <SelectValue placeholder={t("inventory.location_all")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_LOCATIONS}>
            {t("inventory.location_all")}
          </SelectItem>
          {locations.map((location) => (
            <SelectItem key={location.id} value={location.id}>
              {location.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  </div>
);
