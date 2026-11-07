import type { ReactNode } from "react";
import { useState } from "react";

import {
  AlertTriangleIcon,
  MapPinIcon,
  ShieldCheckIcon,
  TruckIcon,
} from "lucide-react";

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
  fulfillableLines,
  resultingFulfillmentStatus,
  shipmentQuantityOf,
  validateFulfillDraft,
} from "../model";
import type { FulfillDraft } from "../model";

/**
 * Fulfil dialog — Screen 5 §4.5, two steps.
 *
 * Step 1 collects what the shipment needs (from which warehouse, which carrier,
 * which tracking number, how many of each line). Step 2 is the confirmation and
 * is not decoration: it restates the impact the operator is about to commit —
 * pieces shipped, resulting fulfilment status — because the ledger write and the
 * stock decrement are irreversible through the UI.
 *
 * The per-line ceiling is `quantity - fulfilledQuantity`, the same number the
 * procedure checks. Stock at the chosen location is **not** checked here: the
 * dialog does not load levels, and a stock shortage is a legitimate server
 * answer ("Insufficient stock at location …") that the operator must see.
 */

type Step = "draft" | "confirm";

const STOCK_PLACEHOLDER = "0";

export interface FulfillDialogProps {
  readonly order: OrderDetail;
  readonly locations: readonly Location[];
  readonly open: boolean;
  readonly t: (key: string) => string;
  readonly saving?: boolean;
  /** Server message shown inside the dialog; the dialog stays open. */
  readonly error?: string | null;
  readonly onClose: () => void;
  readonly onConfirm: (draft: FulfillDraft) => void;
}

export const FulfillDialog = ({
  order,
  locations,
  open,
  t,
  saving = false,
  error = null,
  onClose,
  onConfirm,
}: FulfillDialogProps): ReactNode => {
  const [step, setStep] = useState<Step>("draft");
  const [locationId, setLocationId] = useState("");
  const [trackingCompany, setTrackingCompany] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const lines = fulfillableLines(order.items);
  // The procedure accepts any location that is active; an inactive one is a
  // `NOT_FOUND` ("not found or inactive"), so the picker never offers it.
  const origins = locations.filter((location) => location.isActive);
  const draft: FulfillDraft = {
    locationId,
    trackingCompany,
    trackingNumber,
    quantities,
  };
  const draftError = validateFulfillDraft(draft, lines);
  const chosen = lines.filter(
    (line) => (quantities[line.orderItemId] ?? 0) > 0,
  );
  const pieces = shipmentQuantityOf(draft, lines);
  const nextStatus = resultingFulfillmentStatus(order.items, draft);
  const origin = origins.find((location) => location.id === locationId) ?? null;

  const reset = (): void => {
    setStep("draft");
    setLocationId("");
    setTrackingCompany("");
    setTrackingNumber("");
    setQuantities({});
  };

  const close = (): void => {
    reset();
    onClose();
  };

  const setQuantity = (orderItemId: string, raw: string): void => {
    const parsed = Number.parseInt(raw, 10);

    setQuantities((previous) => ({
      ...previous,
      [orderItemId]: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
    }));
  };

  const shipEverything = (): void => {
    setQuantities(
      Object.fromEntries(
        lines.map((line) => [line.orderItemId, line.remaining]),
      ),
    );
  };

  const errorText =
    draftError === null ? null : t(`orders.fulfill.error_${draftError}`);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !saving) close();
      }}
    >
      <DialogContent data-testid="fulfill-dialog" className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {step === "draft"
              ? t("orders.fulfill.title")
              : t("orders.fulfill.confirm_title")}
          </DialogTitle>
          <DialogDescription>
            {step === "draft"
              ? `${order.orderNumber} · ${t("orders.fulfill.subtitle")}`
              : `${order.orderNumber} · ${t("orders.fulfill.confirm_subtitle")}`}
          </DialogDescription>
        </DialogHeader>

        {step === "draft" ? (
          <div className="flex flex-col gap-4">
            <Field>
              <FieldLabel htmlFor="fulfill-location">
                {t("orders.fulfill.location")}
              </FieldLabel>
              <Select
                value={locationId}
                onValueChange={(value) => setLocationId(value ?? "")}
                items={Object.fromEntries(
                  origins.map((location) => [location.id, location.name]),
                )}
              >
                <SelectTrigger
                  id="fulfill-location"
                  data-testid="fulfill-location"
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

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="fulfill-carrier">
                  {t("orders.fulfill.carrier")}
                </FieldLabel>
                <Input
                  id="fulfill-carrier"
                  data-testid="fulfill-carrier"
                  value={trackingCompany}
                  maxLength={120}
                  placeholder={t("orders.fulfill.carrier_placeholder")}
                  onChange={(event) => setTrackingCompany(event.target.value)}
                  className="h-11"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="fulfill-tracking">
                  {t("orders.fulfill.tracking")}
                </FieldLabel>
                <Input
                  id="fulfill-tracking"
                  data-testid="fulfill-tracking"
                  value={trackingNumber}
                  maxLength={120}
                  placeholder={t("orders.fulfill.tracking_placeholder")}
                  onChange={(event) => setTrackingNumber(event.target.value)}
                  className="h-11"
                />
              </Field>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">
                  {t("orders.fulfill.items")}
                </span>
                <Button
                  variant="link"
                  size="sm"
                  data-testid="fulfill-all"
                  disabled={lines.length === 0 || saving}
                  onClick={shipEverything}
                >
                  {t("orders.fulfill.ship_all")}
                </Button>
              </div>

              {lines.length === 0 ? (
                <p className="text-xs text-fg-secondary">
                  {t("orders.fulfill.nothing_left")}
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-border/60 rounded-md border border-border/60">
                  {lines.map((line) => {
                    const value = quantities[line.orderItemId] ?? 0;
                    const over = value > line.remaining;

                    return (
                      <div
                        key={line.orderItemId}
                        data-testid="fulfill-line"
                        className="flex items-center gap-3 px-3 py-2"
                      >
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-sm text-foreground">
                            {line.productTitle}
                          </span>
                          <span className="truncate font-mono text-xs text-fg-secondary">
                            {line.sku} · {t("orders.fulfill.remaining")}{" "}
                            {line.remaining}/{line.ordered}
                          </span>
                        </div>
                        <Input
                          aria-label={`${line.productTitle} ${line.sku}`}
                          data-testid="fulfill-qty"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={line.remaining}
                          value={value === 0 ? "" : String(value)}
                          placeholder={STOCK_PLACEHOLDER}
                          onChange={(event) =>
                            setQuantity(line.orderItemId, event.target.value)
                          }
                          className={`h-11 w-20 text-center font-mono ${over ? "border-destructive" : ""}`}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {errorText ? (
              <p
                role="alert"
                data-testid="fulfill-draft-error"
                className="flex items-center gap-1 text-xs text-destructive"
              >
                <AlertTriangleIcon aria-hidden="true" size={12} />
                {errorText}
              </p>
            ) : null}

            {error ? (
              <p
                role="alert"
                data-testid="fulfill-server-error"
                className="text-xs text-destructive"
              >
                {error}
              </p>
            ) : null}

            <div className="flex items-center gap-2 rounded border border-border/60 bg-muted/50 p-2 text-xs text-muted-foreground">
              <ShieldCheckIcon aria-hidden="true" size={14} />
              {t("orders.fulfill.stock_note")}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 rounded-md border border-border/60 bg-muted/40 p-3 text-sm">
              <div className="flex items-center gap-2">
                <MapPinIcon aria-hidden="true" size={14} />
                <span className="text-fg-secondary">
                  {t("orders.fulfill.location")}
                </span>
                <span
                  data-testid="fulfill-summary-location"
                  className="ml-auto font-medium text-foreground"
                >
                  {origin?.name ?? "—"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <TruckIcon aria-hidden="true" size={14} />
                <span className="text-fg-secondary">
                  {t("orders.fulfill.carrier")}
                </span>
                <span
                  data-testid="fulfill-summary-carrier"
                  className="ml-auto font-mono text-xs text-foreground"
                >
                  {trackingCompany.trim()} · {trackingNumber.trim()}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border/60 pt-2">
                <span className="text-fg-secondary">
                  {t("orders.fulfill.pieces")}
                </span>
                <span
                  data-testid="fulfill-summary-pieces"
                  className="font-mono font-semibold text-foreground"
                >
                  {pieces}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-fg-secondary">
                  {t("orders.fulfill.next_status")}
                </span>
                <span
                  data-testid="fulfill-summary-status"
                  className="text-foreground"
                >
                  {t(`orders.fulfillment.${nextStatus}`)}
                </span>
              </div>
            </div>

            <div className="flex flex-col divide-y divide-border/60 rounded-md border border-border/60">
              {chosen.map((line) => (
                <div
                  key={line.orderItemId}
                  data-testid="fulfill-summary-line"
                  className="flex items-center gap-3 px-3 py-2 text-sm"
                >
                  <span className="min-w-0 flex-1 truncate text-foreground">
                    {line.productTitle}
                  </span>
                  <span className="font-mono text-xs text-fg-secondary">
                    {line.sku}
                  </span>
                  <span className="w-12 text-right font-mono font-semibold text-foreground">
                    ×{quantities[line.orderItemId] ?? 0}
                  </span>
                </div>
              ))}
            </div>

            {error ? (
              <p
                role="alert"
                data-testid="fulfill-server-error"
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
                onClick={close}
                disabled={saving}
              >
                {t("orders.fulfill.cancel")}
              </Button>
              <Button
                data-testid="fulfill-next"
                className="h-11"
                disabled={draftError !== null || saving}
                onClick={() => setStep("confirm")}
              >
                {t("orders.fulfill.next")}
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
                {t("orders.fulfill.back")}
              </Button>
              <Button
                data-testid="fulfill-confirm"
                className="h-11"
                disabled={saving}
                onClick={() =>
                  onConfirm({
                    ...draft,
                    // The form owns normalisation: the trailing space a phone
                    // keyboard adds must not reach the ledger.
                    trackingCompany: draft.trackingCompany.trim(),
                    trackingNumber: draft.trackingNumber.trim(),
                  })
                }
              >
                {t("orders.fulfill.confirm")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
