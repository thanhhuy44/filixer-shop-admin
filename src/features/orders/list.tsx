import type { ReactNode } from "react";

import { MoreHorizontalIcon, ReceiptIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import type { OrderListItem } from "@/orpc/schema/order";

import {
  FINANCIAL_TONE,
  financialLabelKey,
  formatItemCount,
  formatMoney,
  formatOrderDate,
  FULFILLMENT_TONE,
  fulfillmentLabelKey,
  STATUS_TONE,
  statusLabelKey,
} from "./model";

/**
 * Order dispatch table — Screen 16 §4.16. Hard 40px rows (`h-10` row, `py-0`
 * cells), order number in monospace, the two money-related columns right
 * aligned on the F-pattern axis.
 *
 * Money and fulfilment are **two separate badges**, plus the lifecycle badge in
 * the order column: an order can be paid but unshipped, or shipped but unpaid,
 * and one merged badge would hide exactly the state an operator is looking for.
 *
 * The row menu only offers "view detail": cancel and print arrive with PR B and
 * with the print layout, and an action that goes nowhere is dead UI.
 */

export interface OrderListProps {
  readonly items: readonly OrderListItem[];
  readonly locale: string;
  readonly loading?: boolean;
  readonly hasFilters?: boolean;
  readonly t: (key: string) => string;
  readonly onClearFilters?: () => void;
  readonly onView?: (item: OrderListItem) => void;
}

const SKELETON_ROWS = 5;

export const OrderList = ({
  items,
  locale,
  loading = false,
  hasFilters = false,
  t,
  onClearFilters,
  onView,
}: OrderListProps): ReactNode => {
  if (loading) {
    return (
      <div data-testid="orders-loading" className="flex flex-col gap-2 p-4">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <Empty data-testid="orders-empty">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ReceiptIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            {t(hasFilters ? "orders.no_results_title" : "orders.empty_title")}
          </EmptyTitle>
          <EmptyDescription>
            {t(hasFilters ? "orders.no_results_body" : "orders.empty_body")}
          </EmptyDescription>
        </EmptyHeader>
        {hasFilters && onClearFilters ? (
          <Button variant="outline" onClick={onClearFilters}>
            {t("orders.clear_filters")}
          </Button>
        ) : null}
      </Empty>
    );
  }

  return (
    <Table data-testid="orders-table">
      <TableHeader>
        <TableRow className="h-10 py-0">
          <TableHead className="py-0">{t("orders.col_number")}</TableHead>
          <TableHead className="py-0">{t("orders.col_date")}</TableHead>
          <TableHead className="py-0">{t("orders.col_customer")}</TableHead>
          <TableHead className="py-0">{t("orders.col_financial")}</TableHead>
          <TableHead className="py-0">{t("orders.col_fulfillment")}</TableHead>
          <TableHead className="py-0 pr-4 text-right">
            {t("orders.col_items")}
          </TableHead>
          <TableHead className="py-0 pr-4 text-right">
            {t("orders.col_total")}
          </TableHead>
          <TableHead className="w-10 py-0">
            <span className="sr-only">{t("orders.actions_for")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id} data-testid="order-row" className="h-10 py-0">
            <TableCell className="py-0">
              <div className="flex items-center gap-2">
                <span
                  data-testid="order-number"
                  className="font-mono text-xs font-bold text-foreground"
                >
                  {item.orderNumber}
                </span>
                <Badge
                  data-testid="order-status"
                  className={`rounded px-1.5 py-0.5 text-xs font-normal ${STATUS_TONE[item.status]}`}
                >
                  {t(statusLabelKey(item.status))}
                </Badge>
              </div>
            </TableCell>
            <TableCell className="py-0 font-mono text-xs text-muted-foreground">
              {formatOrderDate(item.createdAt, locale)}
            </TableCell>
            <TableCell className="py-0">
              <div className="flex max-w-[160px] flex-col">
                <span className="truncate text-sm font-semibold text-foreground">
                  {item.customerName}
                </span>
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {item.customerPhone ?? item.customerEmail ?? "—"}
                </span>
              </div>
            </TableCell>
            <TableCell className="py-0">
              <Badge
                data-testid="order-financial"
                className={`rounded px-1.5 py-0.5 text-xs font-semibold ${FINANCIAL_TONE[item.financialStatus]}`}
              >
                {t(financialLabelKey(item.financialStatus))}
              </Badge>
            </TableCell>
            <TableCell className="py-0">
              <Badge
                data-testid="order-fulfillment"
                className={`rounded px-1.5 py-0.5 text-xs font-medium ${FULFILLMENT_TONE[item.fulfillmentStatus]}`}
              >
                {t(fulfillmentLabelKey(item.fulfillmentStatus))}
              </Badge>
            </TableCell>
            <TableCell className="py-0 pr-4 text-right font-mono text-xs text-fg-secondary">
              {formatItemCount(item.itemCount, t("orders.items_unit"))}
            </TableCell>
            <TableCell className="py-0 pr-4 text-right font-mono text-xs font-semibold text-foreground">
              {formatMoney(item.totalPrice, locale)}
            </TableCell>
            <TableCell className="py-0">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("orders.actions_for")}
                    />
                  }
                >
                  <MoreHorizontalIcon aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => onView?.(item)}>
                    {t("orders.action_view")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
