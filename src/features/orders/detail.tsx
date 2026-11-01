import type { ReactNode } from "react";

import { ArrowLeftIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { OrderDetail } from "@/orpc/schema/order";

import {
  FINANCIAL_TONE,
  financialLabelKey,
  formatMoney,
  formatOrderDate,
  FULFILLMENT_TONE,
  fulfillmentLabelKey,
  refundableOf,
  STATUS_TONE,
  statusLabelKey,
} from "./model";

/**
 * Order detail — Screen 5 §4.5, read-only half. Three badges, never merged:
 * lifecycle, money and fulfilment answer three different questions ("is this
 * order still active?", "has it been paid?", "has it shipped?").
 *
 * Everything shown is a **snapshot** from the order row — customer name, phone,
 * email, the shipping address and the item titles all come from `orders` /
 * `order_items`, never from the live customer or product, so an old invoice does
 * not change when someone edits a customer afterwards.
 *
 * The action dialogs (fulfil, cancel, refund) arrive with PR B; this screen has
 * no dead buttons in the meantime.
 */

export interface OrderDetailPageProps {
  readonly order: OrderDetail;
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly onBack: () => void;
}

export const OrderDetailPage = ({
  order,
  locale,
  t,
  onBack,
}: OrderDetailPageProps): ReactNode => {
  const refundable = refundableOf(order.totalPrice, order.refunds);

  return (
    <main data-testid="order-detail" className="flex flex-col gap-4 p-6">
      <header className="flex items-start gap-3">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("orders.back_to_list")}
          onClick={onBack}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Button>
        <div className="flex flex-col gap-2">
          <h1 className="font-mono text-lg font-semibold text-foreground">
            {order.orderNumber}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              data-testid="order-detail-status"
              className={`rounded px-1.5 py-0.5 text-xs font-normal ${STATUS_TONE[order.status]}`}
            >
              {t(statusLabelKey(order.status))}
            </Badge>
            <Badge
              data-testid="order-detail-financial"
              className={`rounded px-1.5 py-0.5 text-xs font-semibold ${FINANCIAL_TONE[order.financialStatus]}`}
            >
              {t(financialLabelKey(order.financialStatus))}
            </Badge>
            <Badge
              data-testid="order-detail-fulfillment"
              className={`rounded px-1.5 py-0.5 text-xs font-medium ${FULFILLMENT_TONE[order.fulfillmentStatus]}`}
            >
              {t(fulfillmentLabelKey(order.fulfillmentStatus))}
            </Badge>
            <span className="font-mono text-xs text-muted-foreground">
              {formatOrderDate(order.createdAt, locale)}
            </span>
          </div>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("orders.section_items")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table data-testid="order-items">
                <TableHeader>
                  <TableRow className="h-10 py-0">
                    <TableHead className="py-0">
                      {t("orders.col_product")}
                    </TableHead>
                    <TableHead className="py-0">
                      {t("orders.col_sku")}
                    </TableHead>
                    <TableHead className="py-0 pr-4 text-right">
                      {t("orders.col_unit")}
                    </TableHead>
                    <TableHead className="py-0 pr-4 text-right">
                      {t("orders.col_qty")}
                    </TableHead>
                    <TableHead className="py-0 pr-4 text-right">
                      {t("orders.col_fulfilled")}
                    </TableHead>
                    <TableHead className="py-0 pr-4 text-right">
                      {t("orders.col_line_total")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.items.map((item) => (
                    <TableRow
                      key={item.id}
                      data-testid="order-item-row"
                      className="h-10 py-0"
                    >
                      <TableCell className="py-0">
                        <div className="flex flex-col">
                          <span className="text-sm text-foreground">
                            {item.productTitle}
                          </span>
                          {item.variantTitle ? (
                            <span className="text-xs text-fg-secondary">
                              {item.variantTitle}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="py-0 font-mono text-xs text-muted-foreground">
                        {item.sku}
                      </TableCell>
                      <TableCell className="py-0 pr-4 text-right font-mono text-xs">
                        {formatMoney(item.unitPrice, locale)}
                      </TableCell>
                      <TableCell className="py-0 pr-4 text-right font-mono text-xs">
                        {item.quantity}
                      </TableCell>
                      <TableCell className="py-0 pr-4 text-right font-mono text-xs">
                        {item.fulfilledQuantity}
                      </TableCell>
                      <TableCell className="py-0 pr-4 text-right font-mono text-xs font-semibold">
                        {formatMoney(
                          String(
                            (Number.parseFloat(item.unitPrice) || 0) *
                              item.quantity,
                          ),
                          locale,
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("orders.section_shipping")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-foreground">
                {order.customerName}
              </span>
              <span className="font-mono text-xs text-fg-secondary">
                {order.customerPhone ?? "—"}
                {order.customerEmail ? ` · ${order.customerEmail}` : ""}
              </span>
              <p
                data-testid="order-shipping-address"
                className="mt-1 whitespace-pre-wrap text-sm text-foreground"
              >
                {order.shippingAddress}
              </p>
            </CardContent>
          </Card>

          {order.refunds.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("orders.section_refunds")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {order.refunds.map((refund) => (
                  <div
                    key={refund.id}
                    data-testid="order-refund-row"
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-fg-secondary">
                      {formatOrderDate(refund.createdAt, locale)}
                      {refund.reason ? ` · ${refund.reason}` : ""}
                    </span>
                    <span className="font-mono font-semibold text-foreground">
                      {formatMoney(refund.amount, locale)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("orders.section_totals")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <Row
                label={t("orders.subtotal")}
                value={formatMoney(order.subtotalPrice, locale)}
              />
              <Row
                label={t("orders.discounts")}
                value={`-${formatMoney(order.totalDiscounts, locale)}`}
              />
              <Row
                label={t("orders.tax")}
                value={formatMoney(order.totalTax, locale)}
              />
              <Row
                label={t("orders.shipping")}
                value={formatMoney(order.totalShipping, locale)}
              />
              <div className="mt-1 flex items-center justify-between border-t border-border pt-2">
                <span className="text-fg-secondary">{t("orders.total")}</span>
                <span
                  data-testid="order-total"
                  className="font-mono font-semibold text-foreground"
                >
                  {formatMoney(order.totalPrice, locale)}
                </span>
              </div>
              {order.refunds.length > 0 ? (
                <div className="flex items-center justify-between">
                  <span className="text-fg-secondary">
                    {t("orders.refundable")}
                  </span>
                  <span
                    data-testid="order-refundable"
                    className="font-mono text-foreground"
                  >
                    {formatMoney(String(refundable), locale)}
                  </span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("orders.section_payment")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <Row
                label={t("orders.payment_method")}
                value={t(`orders.payment.${order.paymentMethod}`)}
              />
              <Row
                label={t("orders.discount_code")}
                value={order.discountCode ?? "—"}
              />
              {order.notes ? (
                <p className="whitespace-pre-wrap text-sm text-fg-secondary">
                  {order.notes}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </aside>
      </div>
    </main>
  );
};

const Row = ({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}): ReactNode => (
  <div className="flex items-center justify-between">
    <span className="text-fg-secondary">{label}</span>
    <span className="font-mono text-foreground">{value}</span>
  </div>
);
