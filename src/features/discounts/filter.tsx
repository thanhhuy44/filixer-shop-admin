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

import type {
  DiscountSearch,
  DiscountStatusFilter,
  DiscountTypeFilter,
} from "./schema";
import { DISCOUNT_STATUSES, DISCOUNT_TYPES } from "./schema";

/**
 * Discount filter bar — Screen 15 §4.15. Every control is **URL state**: the
 * search box and both selects write to search params, so the screen is
 * shareable and a reload keeps the view (filters never live in component
 * memory).
 *
 * The "all" option is a sentinel that never reaches the URL: it maps to the
 * empty string, which `query.ts` drops before calling the procedure.
 */

/** Sentinel for the "all types/statuses" option; never written to the URL. */
const ALL = "__all__";

export interface DiscountFilterProps {
  readonly search: DiscountSearch;
  readonly t: (key: string) => string;
  readonly onSearchChange: (value: string) => void;
  readonly onTypeChange: (value: DiscountTypeFilter) => void;
  readonly onStatusChange: (value: DiscountStatusFilter) => void;
}

export const DiscountFilter = ({
  search,
  t,
  onSearchChange,
  onTypeChange,
  onStatusChange,
}: DiscountFilterProps): ReactNode => (
  <div
    data-testid="discount-filter"
    className="flex flex-col gap-3 md:flex-row md:items-center"
  >
    <div className="relative md:w-72">
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-fg-secondary"
      />
      <Input
        data-testid="discount-search"
        value={search.q}
        onChange={(event) => onSearchChange(event.target.value)}
        aria-label={t("discounts.search_label")}
        placeholder={t("discounts.search_placeholder")}
        className="pl-8"
      />
    </div>

    <Select
      value={search.type === "" ? ALL : search.type}
      onValueChange={(value) =>
        onTypeChange(value === ALL ? "" : (value as DiscountTypeFilter))
      }
      // Base UI renders `Select.Value` as the raw value unless it knows the
      // labels, which is why the closed trigger showed `__all__` in inventory
      // before `items` was passed (@base-ui/react 1.9.0,
      // select/root/SelectRoot.d.ts:114).
      items={{
        [ALL]: t("discounts.type_all"),
        ...Object.fromEntries(
          DISCOUNT_TYPES.map((type) => [type, t(`discounts.type.${type}`)]),
        ),
      }}
    >
      <SelectTrigger
        className="w-44"
        aria-label={t("discounts.type_label")}
        data-testid="discount-type-filter"
      >
        <SelectValue placeholder={t("discounts.type_all")} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t("discounts.type_all")}</SelectItem>
        {DISCOUNT_TYPES.map((type) => (
          <SelectItem key={type} value={type}>
            {t(`discounts.type.${type}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>

    <Select
      value={search.status === "" ? ALL : search.status}
      onValueChange={(value) =>
        onStatusChange(value === ALL ? "" : (value as DiscountStatusFilter))
      }
      items={{
        [ALL]: t("discounts.status_all"),
        ...Object.fromEntries(
          DISCOUNT_STATUSES.map((status) => [
            status,
            t(`discounts.status.${status}`),
          ]),
        ),
      }}
    >
      <SelectTrigger
        className="w-44"
        aria-label={t("discounts.status_label")}
        data-testid="discount-status-filter"
      >
        <SelectValue placeholder={t("discounts.status_all")} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t("discounts.status_all")}</SelectItem>
        {DISCOUNT_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {t(`discounts.status.${status}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);
