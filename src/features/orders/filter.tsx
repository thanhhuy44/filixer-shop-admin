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

import type {
  OrderFinancialFilter,
  OrderFulfillmentFilter,
  OrderSearch,
  OrderStatusFilter,
} from "./schema";
import {
  ORDER_FINANCIAL_STATUSES,
  ORDER_FULFILLMENT_STATUSES,
  ORDER_STATUSES,
} from "./schema";

/**
 * Order filter bar — Screen 16 §4.16. Every control is **URL state**, and the
 * three status axes are three separate controls: the lifecycle tab strip, plus
 * one dropdown each for money and fulfilment. Collapsing them is what the BRD
 * forbids, so the UI cannot offer a single "status" picker either.
 *
 * "All" is a sentinel that never reaches the URL: it maps to the empty string,
 * which `query.ts` drops before calling the procedure.
 */

const ALL = "__all__";

export interface OrderFilterProps {
  readonly search: OrderSearch;
  readonly t: (key: string) => string;
  readonly onSearchChange: (value: string) => void;
  readonly onStatusChange: (value: OrderStatusFilter) => void;
  readonly onFinancialChange: (value: OrderFinancialFilter) => void;
  readonly onFulfillmentChange: (value: OrderFulfillmentFilter) => void;
}

export const OrderFilter = ({
  search,
  t,
  onSearchChange,
  onStatusChange,
  onFinancialChange,
  onFulfillmentChange,
}: OrderFilterProps): ReactNode => (
  <div data-testid="order-filter" className="flex flex-col gap-3">
    <div className="flex flex-col gap-3 md:flex-row md:items-center">
      <div className="relative md:w-72">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-fg-secondary"
        />
        <Input
          data-testid="order-search"
          value={search.q}
          onChange={(event) => onSearchChange(event.target.value)}
          aria-label={t("orders.search_label")}
          placeholder={t("orders.search_placeholder")}
          className="pl-8"
        />
      </div>

      <Tabs
        value={search.status === "" ? ALL : search.status}
        onValueChange={(value) =>
          onStatusChange(value === ALL ? "" : (value as OrderStatusFilter))
        }
      >
        <TabsList>
          <TabsTrigger value={ALL}>{t("orders.status_all")}</TabsTrigger>
          {ORDER_STATUSES.map((status) => (
            <TabsTrigger key={status} value={status}>
              {t(`orders.status.${status}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>

    <div className="flex flex-col gap-3 md:flex-row md:items-center">
      <Select
        value={search.financialStatus === "" ? ALL : search.financialStatus}
        onValueChange={(value) =>
          onFinancialChange(
            value === ALL ? "" : (value as OrderFinancialFilter),
          )
        }
        items={{
          [ALL]: t("orders.financial_all"),
          ...Object.fromEntries(
            ORDER_FINANCIAL_STATUSES.map((status) => [
              status,
              t(`orders.financial.${status}`),
            ]),
          ),
        }}
      >
        <SelectTrigger
          className="w-52"
          aria-label={t("orders.financial_label")}
          data-testid="order-financial-filter"
        >
          <SelectValue placeholder={t("orders.financial_all")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("orders.financial_all")}</SelectItem>
          {ORDER_FINANCIAL_STATUSES.map((status) => (
            <SelectItem key={status} value={status}>
              {t(`orders.financial.${status}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={search.fulfillmentStatus === "" ? ALL : search.fulfillmentStatus}
        onValueChange={(value) =>
          onFulfillmentChange(
            value === ALL ? "" : (value as OrderFulfillmentFilter),
          )
        }
        items={{
          [ALL]: t("orders.fulfillment_all"),
          ...Object.fromEntries(
            ORDER_FULFILLMENT_STATUSES.map((status) => [
              status,
              t(`orders.fulfillment.${status}`),
            ]),
          ),
        }}
      >
        <SelectTrigger
          className="w-52"
          aria-label={t("orders.fulfillment_label")}
          data-testid="order-fulfillment-filter"
        >
          <SelectValue placeholder={t("orders.fulfillment_all")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("orders.fulfillment_all")}</SelectItem>
          {ORDER_FULFILLMENT_STATUSES.map((status) => (
            <SelectItem key={status} value={status}>
              {t(`orders.fulfillment.${status}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  </div>
);
