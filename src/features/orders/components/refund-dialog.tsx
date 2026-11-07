import type { ReactNode } from "react";
import { useState } from "react";

import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Location } from "@/orpc/schema/inventory";
import type { OrderDetail } from "@/orpc/schema/order";

import {
  formatMoney,
  REFUND_REASONS,
  refundAmountOf,
  remainingRefundOf,
  restockableLines,
  resultingFinancialStatus,
  validateRefundDraft,
} from "../model";
import type { RefundDraft, RefundReason } from "../model";

/**
 * Refund — Screen 5 §4.5, two steps, and the only dialog here that also writes
 * the inventory ledger.
 *
 * The ceiling is **the server's number**: `totalPrice` and `refunds[]` come from
 * `orders.get`, and the same subtraction the procedure performs
 * (`total_price − sum(refunds)` under a row lock) is only *previewed* here. The
 * procedure stays the authority — a second transaction can win the race, and it
 * answers `UNPROCESSABLE_CONTENT` rather than letting the sum overshoot, which
 * the operator sees as an inline message.
 *
 * Restock is a real checkbox because `refundOrder` accepts `restockItems[]`: the
 * units go back to a chosen active warehouse and the ledger records
 * `reason = 'received'` with `reference_id = refund.id`. It only offers lines
 * that actually shipped.
 */

type Step = "draft" | "confirm";

export interface RefundDialogProps {
  readonly order: OrderDetail;
  readonly locations: readonly Location[];
  readonly open: boolean;
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly onClose: () => void;
  readonly onConfirm: (draft: RefundDraft) => void;
}

export const RefundDialog = ({
  order,
  locations,
  open,
  locale,
  t,
  saving = false,
  error = null,
  onClose,
  onConfirm,
}: RefundDialogProps): ReactNode => {
  const [step, setStep] = useState<Step>("draft");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState<RefundReason>("customer_request");
  const [restock, setRestock] = useState(false);
  const [restockLocationId, setRestockLocationId] = useState("");
  const [restockQuantities, setRestockQuantities] = useState<
    Record<string, number>
  >({});

  const remaining = remainingRefundOf(order);
  // "Already refunded" is the sum of the refund rows the server returned, not a
  // subtraction that could pick up float noise.
  const refunded = order.refunds.reduce(
    (sum, row) => sum + (Number.parseFloat(row.amount) || 0),
    0,
  );
  const restockables = restockableLines(order.items);
  const origins = locations.filter((location) => location.isActive);
  const draft: RefundDraft = {
    amount,
    reason,
    restock,
    restockLocationId,
    restockQuantities,
  };
  const draftError = validateRefundDraft(draft, remaining, restockables);
  const nextStatus = resultingFinancialStatus(remaining, draft);
  const restocking =
    restock &&
    restockables.some((line) => (restockQuantities[line.orderItemId] ?? 0) > 0);

  const close = (): void => {
    setStep("draft");
    setAmount("");
    setReason("customer_request");
    setRestock(false);
    setRestockLocationId("");
    setRestockQuantities({});
    onClose();
  };

  const setQuantity = (orderItemId: string, raw: string): void => {
    const parsed = Number.parseInt(raw, 10);

    setRestockQuantities((previous) => ({
      ...previous,
      [orderItemId]: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
    }));
  };

  const errorText =
    draftError === null ? null : t(`orders.refund.error_${draftError}`);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !saving) close();
      }}
    >
      <DialogContent data-testid="refund-dialog" className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {step === "draft"
              ? `${t("orders.refund.title")} ${order.orderNumber}`
              : t("orders.refund.confirm_title")}
          </DialogTitle>
          <DialogDescription>
            {step === "draft"
              ? t("orders.refund.subtitle")
              : t("orders.refund.confirm_subtitle")}
          </DialogDescription>
        </DialogHeader>

        {step === "draft" ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1 rounded-md border border-border/60 bg-muted/40 p-3 text-sm">
              <Line
                label={t("orders.refund.total")}
                value={formatMoney(order.totalPrice, locale)}
              />
              <Line
                label={t("orders.refund.refunded")}
                value={formatMoney(String(refunded), locale)}
              />
              <Line
                label={t("orders.refund.remaining")}
                value={formatMoney(String(remaining), locale)}
                testId="refund-remaining"
                strong
              />
            </div>

            <Field>
              <FieldLabel htmlFor="refund-amount">
                {t("orders.refund.amount")}
              </FieldLabel>
              <div className="flex items-center gap-2">
                <Input
                  id="refund-amount"
                  data-testid="refund-amount"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={remaining}
                  value={amount}
                  placeholder="0"
                  onChange={(event) => setAmount(event.target.value)}
                  className="h-11 font-mono"
                />
                <Button
                  variant="outline"
                  className="h-11 shrink-0"
                  data-testid="refund-max"
                  onClick={() => setAmount(String(remaining))}
                >
                  {t("orders.refund.max")}
                </Button>
              </div>
            </Field>

            <Field>
              <FieldLabel htmlFor="refund-reason">
                {t("orders.refund.reason")}
              </FieldLabel>
              <Select
                value={reason}
                onValueChange={(value) => setReason(value as RefundReason)}
                items={Object.fromEntries(
                  REFUND_REASONS.map((code) => [
                    code,
                    t(`orders.refund.reason_${code}`),
                  ]),
                )}
              >
                <SelectTrigger
                  id="refund-reason"
                  data-testid="refund-reason"
                  className="h-11 w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REFUND_REASONS.map((code) => (
                    <SelectItem key={code} value={code}>
                      {t(`orders.refund.reason_${code}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {restockables.length > 0 ? (
              <div className="flex flex-col gap-2">
                <label className="flex h-11 items-center gap-2 text-sm text-foreground">
                  <Checkbox
                    checked={restock}
                    data-testid="refund-restock"
                    onCheckedChange={(checked) => setRestock(checked === true)}
                  />
                  {t("orders.refund.restock")}
                </label>

                {restock ? (
                  <div className="flex flex-col gap-2 rounded-md border border-border/60 p-2">
                    <Field>
                      <FieldLabel htmlFor="refund-restock-location">
                        {t("orders.refund.restock_location")}
                      </FieldLabel>
                      <Select
                        value={restockLocationId}
                        onValueChange={(value) =>
                          setRestockLocationId(value ?? "")
                        }
                        items={Object.fromEntries(
                          origins.map((location) => [
                            location.id,
                            location.name,
                          ]),
                        )}
                      >
                        <SelectTrigger
                          id="refund-restock-location"
                          data-testid="refund-restock-location"
                          className="h-11 w-full"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {origins.map((location) => (
                            <SelectItem key={location.id} value={location.id}>
                              {location.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>

                    {restockables.map((line) => {
                      const value = restockQuantities[line.orderItemId] ?? 0;

                      return (
                        <div
                          key={line.orderItemId}
                          data-testid="refund-restock-line"
                          className="flex items-center gap-3 px-1"
                        >
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-sm text-foreground">
                              {line.productTitle}
                            </span>
                            <span className="font-mono text-xs text-fg-secondary">
                              {line.sku} · {t("orders.refund.shipped")}{" "}
                              {line.shipped}
                            </span>
                          </div>
                          <Input
                            aria-label={`${line.productTitle} ${line.sku}`}
                            data-testid="refund-restock-qty"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={line.shipped}
                            value={value === 0 ? "" : String(value)}
                            placeholder="0"
                            onChange={(event) =>
                              setQuantity(line.orderItemId, event.target.value)
                            }
                            className="h-11 w-20 text-center font-mono"
                          />
                        </div>
                      );
                    })}

                    <p className="flex items-center gap-1 text-xs text-fg-secondary">
                      <RotateCcwIcon aria-hidden="true" size={12} />
                      {t("orders.refund.restock_hint")}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {errorText ? (
              <p
                role="alert"
                data-testid="refund-draft-error"
                className="flex items-center gap-1 text-xs text-destructive"
              >
                <AlertTriangleIcon aria-hidden="true" size={12} />
                {errorText}
              </p>
            ) : null}

            {error ? (
              <p
                role="alert"
                data-testid="refund-server-error"
                className="text-xs text-destructive"
              >
                {error}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-2 rounded-md border border-border/60 bg-muted/40 p-3 text-sm">
            <Line
              label={t("orders.refund.amount")}
              value={formatMoney(String(refundAmountOf(draft)), locale)}
              testId="refund-summary-amount"
              strong
            />
            <Line
              label={t("orders.refund.reason")}
              value={t(`orders.refund.reason_${reason}`)}
              testId="refund-summary-reason"
            />
            <Line
              label={t("orders.refund.next_status")}
              value={t(`orders.financial.${nextStatus}`)}
              testId="refund-summary-status"
            />
            <Line
              label={t("orders.refund.restock")}
              value={
                restocking
                  ? `${t("orders.refund.restock_on")} · ${origins.find((location) => location.id === restockLocationId)?.name ?? "—"}`
                  : t("orders.refund.restock_off")
              }
              testId="refund-summary-restock"
            />
            {error ? (
              <p
                role="alert"
                data-testid="refund-server-error"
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
                {t("orders.refund.dismiss")}
              </Button>
              <Button
                data-testid="refund-next"
                className="h-11"
                disabled={draftError !== null || saving}
                onClick={() => setStep("confirm")}
              >
                {t("orders.refund.next")}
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
                {t("orders.refund.back")}
              </Button>
              <Button
                data-testid="refund-confirm"
                className="h-11"
                disabled={saving}
                onClick={() =>
                  onConfirm({
                    ...draft,
                    // Normalised here so the caller never has to know that the
                    // restock array is only sent when it has lines.
                    restockQuantities: Object.fromEntries(
                      Object.entries(draft.restockQuantities).filter(
                        ([, quantity]) => quantity > 0,
                      ),
                    ),
                  })
                }
              >
                {t("orders.refund.confirm")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const Line = ({
  label,
  value,
  testId,
  strong = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly testId?: string;
  readonly strong?: boolean;
}): ReactNode => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-fg-secondary">{label}</span>
    <span
      data-testid={testId}
      className={`font-mono text-foreground ${strong ? "font-semibold" : ""}`}
    >
      {value}
    </span>
  </div>
);
