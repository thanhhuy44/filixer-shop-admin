import type { ReactNode } from "react";
import { useState } from "react";

import { AlertTriangleIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { OrderDetail } from "@/orpc/schema/order";

import {
  CANCEL_REASONS,
  cancelNeedsRefund,
  formatMoney,
  remainingRefundOf,
} from "../model";
import type { CancelReason } from "../model";

/**
 * Cancel order — Screen 5 §4.5, two steps and irreversible.
 *
 * The spec draws a "restock" checkbox here; `CancelOrderInputSchema` has no such
 * field and `cancelOrder` moves no stock (cancelling requires `unfulfilled`, so
 * nothing has left a warehouse). Rendering the checkbox would be a control that
 * silently does nothing, which this project keeps removing — so it is absent, and
 * restock lives in the refund dialog where the procedure actually supports it.
 *
 * A paid order cannot be cancelled without returning the money: the procedure
 * requires `refundRemaining: true`, and the dialog shows that as a stated fact
 * rather than an option that can be wrong.
 */

type Step = "draft" | "confirm";

export interface CancelDialogProps {
  readonly order: OrderDetail;
  readonly open: boolean;
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly onClose: () => void;
  readonly onConfirm: (draft: {
    readonly reason: CancelReason;
    readonly refundRemaining: boolean;
  }) => void;
}

export const CancelDialog = ({
  order,
  open,
  locale,
  t,
  saving = false,
  error = null,
  onClose,
  onConfirm,
}: CancelDialogProps): ReactNode => {
  const [step, setStep] = useState<Step>("draft");
  const [reason, setReason] = useState<CancelReason>("customer_request");

  const refundRemaining = cancelNeedsRefund(order.financialStatus);
  const remaining = remainingRefundOf(order);

  const close = (): void => {
    setStep("draft");
    setReason("customer_request");
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !saving) close();
      }}
    >
      <DialogContent data-testid="cancel-dialog" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {step === "draft"
              ? `${t("orders.cancel.title")} ${order.orderNumber}`
              : t("orders.cancel.confirm_title")}
          </DialogTitle>
          <DialogDescription>
            {step === "draft"
              ? t("orders.cancel.subtitle")
              : t("orders.cancel.confirm_subtitle")}
          </DialogDescription>
        </DialogHeader>

        {step === "draft" ? (
          <div className="flex flex-col gap-4">
            <Field>
              <FieldLabel htmlFor="cancel-reason">
                {t("orders.cancel.reason")}
              </FieldLabel>
              <Select
                value={reason}
                onValueChange={(value) => setReason(value as CancelReason)}
                items={Object.fromEntries(
                  CANCEL_REASONS.map((code) => [
                    code,
                    t(`orders.cancel.reason_${code}`),
                  ]),
                )}
              >
                <SelectTrigger
                  id="cancel-reason"
                  data-testid="cancel-reason"
                  className="h-11 w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CANCEL_REASONS.map((code) => (
                    <SelectItem key={code} value={code}>
                      {t(`orders.cancel.reason_${code}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {refundRemaining ? (
              <div className="flex flex-col gap-1 rounded-md border border-warning/40 bg-warning-soft p-2 text-xs text-warning">
                <span className="font-medium">
                  {t("orders.cancel.refund_required")}
                </span>
                <span className="font-mono">
                  {formatMoney(String(remaining), locale)}
                </span>
              </div>
            ) : null}

            <p className="flex items-center gap-1 text-xs text-destructive">
              <AlertTriangleIcon aria-hidden="true" size={12} />
              {t("orders.cancel.warn")}
            </p>

            {error ? (
              <p
                role="alert"
                data-testid="cancel-server-error"
                className="text-xs text-destructive"
              >
                {error}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-2 rounded-md border border-border/60 bg-muted/40 p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-fg-secondary">
                {t("orders.cancel.reason")}
              </span>
              <span
                data-testid="cancel-summary-reason"
                className="text-foreground"
              >
                {t(`orders.cancel.reason_${reason}`)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-fg-secondary">
                {t("orders.cancel.next_status")}
              </span>
              <span
                data-testid="cancel-summary-status"
                className="text-foreground"
              >
                {t("orders.status.cancelled")}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-fg-secondary">
                {t("orders.cancel.refund_line")}
              </span>
              <span
                data-testid="cancel-summary-refund"
                className="font-mono text-foreground"
              >
                {refundRemaining ? formatMoney(String(remaining), locale) : "—"}
              </span>
            </div>
            {error ? (
              <p
                role="alert"
                data-testid="cancel-server-error"
                className="text-xs text-destructive"
              >
                {error}
              </p>
            ) : null}
          </div>
        )}

        <DialogFooter>
          {step === "draft" ? (
            <>
              <Button
                variant="outline"
                className="h-11"
                disabled={saving}
                onClick={close}
              >
                {t("orders.cancel.dismiss")}
              </Button>
              <Button
                data-testid="cancel-next"
                className="h-11"
                disabled={saving}
                onClick={() => setStep("confirm")}
              >
                {t("orders.cancel.next")}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                className="h-11"
                disabled={saving}
                onClick={() => setStep("draft")}
              >
                {t("orders.cancel.back")}
              </Button>
              <Button
                data-testid="cancel-confirm"
                variant="destructive"
                className="h-11"
                disabled={saving}
                onClick={() => onConfirm({ reason, refundRemaining })}
              >
                {t("orders.cancel.confirm")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
