import type { ReactNode } from "react";

import { ArrowRightIcon, ReceiptIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import type { DashboardRecentOrder } from "@/orpc/schema/dashboard";

import {
  financialLabel,
  financialTone,
  formatMoney,
  formatOrderDate,
  fulfillmentLabel,
  fulfillmentTone,
} from "../model";

/**
 * §4.1 recent order queue. 40px rows (`h-10 py-0`) per the table standard.
 *
 * Money and fulfilment stay **two badges**: an order can be paid but unshipped,
 * and one merged badge would hide exactly the state an operator scans for. The
 * money columns are right-aligned on the F-pattern axis, as in the orders list.
 */

const ROW_HEIGHT = "h-10 py-0";

const SKELETON_ROWS = 5;

export interface RecentOrdersTableProps {
  readonly items: readonly DashboardRecentOrder[];
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly loading?: boolean;
  readonly onOpenOrder: (id: string) => void;
  readonly onOpenAll: () => void;
}

export const RecentOrdersTable = ({
  items,
  locale,
  t,
  loading = false,
  onOpenOrder,
  onOpenAll,
}: RecentOrdersTableProps): ReactNode => (
  <Card data-testid="recent-orders-card">
    <CardHeader className="flex flex-row items-center justify-between gap-2">
      <CardTitle>{t("dashboard.orders_title")}</CardTitle>
      <Button
        size="xs"
        variant="ghost"
        data-testid="recent-orders-all"
        onClick={onOpenAll}
      >
        {t("dashboard.orders_all")}
        <ArrowRightIcon aria-hidden="true" />
      </Button>
    </CardHeader>
    <CardContent className="p-0">
      {loading ? (
        <div className="flex flex-col gap-2 px-4 pb-4">
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Empty data-testid="recent-orders-empty" className="p-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ReceiptIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{t("dashboard.orders_empty_title")}</EmptyTitle>
            <EmptyDescription>
              {t("dashboard.orders_empty_body")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Table data-testid="recent-orders-table">
          <TableHeader>
            <TableRow className={ROW_HEIGHT}>
              <TableHead className="py-0">
                {t("dashboard.orders_col_number")}
              </TableHead>
              <TableHead className="py-0">
                {t("dashboard.orders_col_date")}
              </TableHead>
              <TableHead className="py-0">
                {t("dashboard.orders_col_customer")}
              </TableHead>
              <TableHead className="py-0">
                {t("dashboard.orders_col_financial")}
              </TableHead>
              <TableHead className="py-0">
                {t("dashboard.orders_col_fulfillment")}
              </TableHead>
              <TableHead className="py-0 text-right">
                {t("dashboard.orders_col_items")}
              </TableHead>
              <TableHead className="py-0 pr-4 text-right">
                {t("dashboard.orders_col_total")}
              </TableHead>
              <TableHead className="py-0 pr-4 text-right">
                <span className="sr-only">
                  {t("dashboard.orders_col_action")}
                </span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((order) => (
              <TableRow
                key={order.id}
                data-testid="recent-order-row"
                className={ROW_HEIGHT}
              >
                <TableCell className="py-0">
                  <button
                    type="button"
                    data-testid="recent-order-number"
                    className="font-mono text-xs font-bold text-accent hover:underline"
                    onClick={() => onOpenOrder(order.id)}
                  >
                    {order.orderNumber}
                  </button>
                </TableCell>
                <TableCell className="py-0 text-xs text-fg-secondary">
                  {formatOrderDate(order.createdAt, locale)}
                </TableCell>
                <TableCell className="py-0 text-xs font-semibold text-foreground">
                  {order.customerName}
                </TableCell>
                <TableCell className="py-0">
                  <Badge
                    variant="outline"
                    data-testid="recent-order-financial"
                    className={`text-2xs ${financialTone(order.financialStatus)}`}
                  >
                    {financialLabel(order.financialStatus, t)}
                  </Badge>
                </TableCell>
                <TableCell className="py-0">
                  <Badge
                    variant="outline"
                    data-testid="recent-order-fulfillment"
                    className={`text-2xs ${fulfillmentTone(order.fulfillmentStatus)}`}
                  >
                    {fulfillmentLabel(order.fulfillmentStatus, t)}
                  </Badge>
                </TableCell>
                <TableCell className="py-0 text-right text-xs text-fg-secondary">
                  {order.itemCount}
                </TableCell>
                <TableCell className="py-0 pr-4 text-right font-mono text-xs font-bold text-foreground">
                  {formatMoney(order.totalPrice, locale)}
                </TableCell>
                <TableCell className="py-0 pr-4 text-right">
                  <Button
                    size="xs"
                    data-testid="recent-order-pack"
                    onClick={() => onOpenOrder(order.id)}
                  >
                    {t("dashboard.orders_pack")}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </CardContent>
  </Card>
);
