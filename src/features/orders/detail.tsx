import type { ReactNode } from "react";

import {
  ArchiveIcon,
  ArrowLeftIcon,
  MapPinIcon,
  RotateCcwIcon,
  TruckIcon,
  XCircleIcon,
} from "lucide-react";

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
import type { Location } from "@/orpc/schema/inventory";
import type { OrderDetail } from "@/orpc/schema/order";

import { ArchiveDialog } from "./components/archive-dialog";
import { CancelDialog } from "./components/cancel-dialog";
import { FulfillDialog } from "./components/fulfill-dialog";
import { RefundDialog } from "./components/refund-dialog";
import {
  canArchive,
  canCancel,
  canFulfill,
  canRefund,
  FINANCIAL_TONE,
  financialLabelKey,
  formatMoney,
  formatOrderDate,
  FULFILLMENT_TONE,
  fulfillmentLabelKey,
  refundableOf,
  refundReasonLabel,
  remainingRefundOf,
  shipmentLinesOf,
  shipmentsOf,
  STATUS_TONE,
  statusLabelKey,
} from "./model";
import type { CancelReason, FulfillDraft, RefundDraft } from "./model";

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
 * Shipments come from the same `orders.get` payload: `fulfillments[].items[]`
 * carries `orderItemId`, which resolves against `items[]` without a second
 * request.
 *
 * Three write paths, each behind its own guard: fulfil (`orders:write`),
 * refund/cancel/archive (`canManageOrders` — `fulfillment` holds `orders:write`
 * but the server refuses it on all three, so a permission string cannot express
 * this one and the predicate the server uses is the honest mirror).
 */

/** Open/saving/error for one dialog, so the page stays readable. */
export interface OrderActionState {
  readonly open: boolean;
  readonly saving: boolean;
  readonly error: string | null;
}

const IDLE: OrderActionState = { open: false, saving: false, error: null };

export interface OrderDetailPageProps {
  readonly order: OrderDetail;
  readonly locations: readonly Location[];
  readonly locale: string;
  readonly t: (key: string) => string;
  /** `orders:write` — a role without it sees no fulfil button. */
  readonly canWrite: boolean;
  /** Owner/manager only: the same predicate `requireOrderManage` uses. */
  readonly canManage: boolean;
  readonly fulfil: OrderActionState;
  readonly refund?: OrderActionState;
  readonly cancel?: OrderActionState;
  readonly archive?: OrderActionState;
  readonly onBack: () => void;
  readonly onOpenFulfill: () => void;
  readonly onCloseFulfill: () => void;
  readonly onFulfill: (draft: FulfillDraft) => void;
  readonly onOpenRefund: () => void;
  readonly onCloseRefund: () => void;
  readonly onRefund: (draft: RefundDraft) => void;
  readonly onOpenCancel: () => void;
  readonly onCloseCancel: () => void;
  readonly onCancel: (draft: {
    readonly reason: CancelReason;
    readonly refundRemaining: boolean;
  }) => void;
  readonly onOpenArchive: () => void;
  readonly onCloseArchive: () => void;
  readonly onArchive: () => void;
}

export const OrderDetailPage = ({
  order,
  locations,
  locale,
  t,
  canWrite,
  canManage,
  fulfil,
  refund = IDLE,
  cancel = IDLE,
  archive = IDLE,
  onBack,
  onOpenFulfill,
  onCloseFulfill,
  onFulfill,
  onOpenRefund,
  onCloseRefund,
  onRefund,
  onOpenCancel,
  onCloseCancel,
  onCancel,
  onOpenArchive,
  onCloseArchive,
  onArchive,
}: OrderDetailPageProps): ReactNode => {
  const refundable = refundableOf(order.totalPrice, order.refunds);
  const remaining = remainingRefundOf(order);
  const shipments = shipmentsOf(order);
  const showFulfill =
    canWrite && canFulfill(order.status, order.fulfillmentStatus);
  const showRefund =
    canManage && canRefund(order.financialStatus) && remaining > 0;
  const showCancel =
    canManage && canCancel(order.status, order.fulfillmentStatus);
  const showArchive =
    canManage &&
    canArchive(order.status, order.fulfillmentStatus, order.financialStatus);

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
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {showRefund ? (
            <Button
              variant="outline"
              data-testid="order-refund-open"
              className="h-11"
              onClick={onOpenRefund}
            >
              <RotateCcwIcon aria-hidden="true" size={16} />
              {t("orders.refund.open")}
            </Button>
          ) : null}
          {showArchive ? (
            <Button
              variant="outline"
              data-testid="order-archive-open"
              className="h-11"
              onClick={onOpenArchive}
            >
              <ArchiveIcon aria-hidden="true" size={16} />
              {t("orders.archive.open")}
            </Button>
          ) : null}
          {showCancel ? (
            <Button
              variant="outline"
              data-testid="order-cancel-open"
              className="h-11 text-destructive"
              onClick={onOpenCancel}
            >
              <XCircleIcon aria-hidden="true" size={16} />
              {t("orders.cancel.open")}
            </Button>
          ) : null}
          {showFulfill ? (
            <Button
              data-testid="order-fulfill-open"
              className="h-11"
              onClick={onOpenFulfill}
            >
              <TruckIcon aria-hidden="true" size={16} />
              {t("orders.fulfill.open")}
            </Button>
          ) : null}
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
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

          {shipments.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("orders.section_shipments")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {shipments.map((shipment) => (
                  <div
                    key={shipment.id}
                    data-testid="order-shipment-row"
                    className="flex flex-col gap-1 rounded-md border border-border/60 p-2"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <TruckIcon aria-hidden="true" size={12} />
                      <span className="font-mono font-semibold text-foreground">
                        {shipment.trackingCompany}
                      </span>
                      <span
                        data-testid="order-shipment-tracking"
                        className="font-mono text-fg-secondary"
                      >
                        {shipment.trackingNumber}
                      </span>
                      <span className="flex items-center gap-1 text-fg-secondary">
                        <MapPinIcon aria-hidden="true" size={12} />
                        {shipment.locationName}
                      </span>
                      <span className="ml-auto font-mono text-fg-secondary">
                        {formatOrderDate(shipment.createdAt, locale)}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      {shipmentLinesOf(shipment, order.items).map((line) => (
                        <div
                          key={`${shipment.id}-${line.orderItemId}`}
                          className="flex items-center gap-2 text-xs"
                        >
                          <span className="min-w-0 flex-1 truncate text-foreground">
                            {line.productTitle}
                            {line.variantTitle ? (
                              <span className="text-fg-secondary">
                                {" "}
                                · {line.variantTitle}
                              </span>
                            ) : null}
                          </span>
                          <span className="font-mono text-fg-secondary">
                            {line.sku}
                          </span>
                          <span className="w-10 text-right font-mono text-foreground">
                            ×{line.quantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {order.refunds.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("orders.section_refunds")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {order.refunds.map((row) => (
                  <div
                    key={row.id}
                    data-testid="order-refund-row"
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-fg-secondary">
                      {formatOrderDate(row.createdAt, locale)}
                      {row.reason
                        ? ` · ${refundReasonLabel(row.reason, t)}`
                        : ""}
                    </span>
                    <span className="font-mono font-semibold text-foreground">
                      {formatMoney(row.amount, locale)}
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

      <FulfillDialog
        order={order}
        locations={locations}
        open={fulfil.open}
        t={t}
        saving={fulfil.saving}
        error={fulfil.error}
        onClose={onCloseFulfill}
        onConfirm={onFulfill}
      />

      <RefundDialog
        order={order}
        locations={locations}
        open={refund.open}
        locale={locale}
        t={t}
        saving={refund.saving}
        error={refund.error}
        onClose={onCloseRefund}
        onConfirm={onRefund}
      />

      <CancelDialog
        order={order}
        open={cancel.open}
        locale={locale}
        t={t}
        saving={cancel.saving}
        error={cancel.error}
        onClose={onCloseCancel}
        onConfirm={onCancel}
      />

      <ArchiveDialog
        order={order}
        open={archive.open}
        t={t}
        saving={archive.saving}
        error={archive.error}
        onClose={onCloseArchive}
        onConfirm={onArchive}
      />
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
