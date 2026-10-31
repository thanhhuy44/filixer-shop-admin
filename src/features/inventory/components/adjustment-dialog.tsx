import type { ReactNode } from "react";
import { useState } from "react";

import { AlertTriangleIcon, ShieldCheckIcon } from "lucide-react";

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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { InventoryLevelItem } from "@/orpc/schema/inventory";

import { MANUAL_ADJUSTMENT_REASONS } from "../model";
import type { AdjustmentReason } from "../model";

/**
 * Adjustment dialog — Screen 12 §4.12. Everything the server enforces is visible
 * here before submit: the resulting quantity is previewed as a formula
 * (`15 + (-3) = 12`), a negative result blocks Save, and a zero delta blocks it
 * too because the procedure rejects `delta = 0` (constraint `delta != 0`).
 *
 * `reason` only offers the four reasons a human may pick. `fulfillment` and
 * `transfer` belong to the order pipeline and the transfer modal: letting
 * someone file a manual adjustment as "transfer" would break the one query that
 * answers "how much moved between these two warehouses".
 */

export interface AdjustmentDialogProps {
  readonly item: InventoryLevelItem | null;
  readonly locationName: string;
  readonly role: string;
  readonly t: (key: string) => string;
  readonly saving?: boolean;
  /** Message shown when the server refused the change; the dialog stays open. */
  readonly error?: string | null;
  readonly onClose: () => void;
  readonly onSave: (input: {
    readonly delta: number;
    readonly reason: AdjustmentReason;
    readonly note?: string;
  }) => void;
}

type Mode = "delta" | "exact";

const NO_CHANGE = 0;

export const AdjustmentDialog = ({
  item,
  locationName,
  role,
  t,
  saving = false,
  error = null,
  onClose,
  onSave,
}: AdjustmentDialogProps): ReactNode => {
  const [mode, setMode] = useState<Mode>("delta");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState<AdjustmentReason>("received");
  const [note, setNote] = useState("");

  const current = item?.quantity ?? 0;
  const parsed = Number.parseInt(amount, 10);
  const hasAmount = Number.isFinite(parsed);
  const next = hasAmount
    ? mode === "delta"
      ? current + parsed
      : parsed
    : current;
  const delta = next - current;
  const negative = hasAmount && next < 0;
  const noChange = hasAmount && delta === NO_CHANGE;
  const invalid = !hasAmount || negative || noChange;

  const formula = `${current} ${mode === "delta" ? (hasAmount && parsed >= 0 ? "+" : "-") : "="} ${hasAmount ? Math.abs(parsed) : t("inventory.adjust_amount")} = ${next}`;

  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="adjustment-dialog" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("inventory.adjust_title")}</DialogTitle>
          <DialogDescription>
            {item
              ? `${item.productTitle}${item.variantLabel ? ` · ${item.variantLabel}` : ""} · ${item.sku} · ${locationName}`
              : null}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Field>
            <FieldLabel>{t("inventory.adjust_mode_label")}</FieldLabel>
            <RadioGroup
              value={mode}
              onValueChange={(value) => setMode(value as Mode)}
              className="flex gap-4"
            >
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="delta" />
                {t("inventory.adjust_mode_delta")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="exact" />
                {t("inventory.adjust_mode_exact")}
              </label>
            </RadioGroup>
          </Field>

          <div className="flex items-end gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-fg-secondary">
                {t("inventory.adjust_current")}
              </span>
              <span
                data-testid="adjustment-current"
                className="font-mono text-sm text-muted-foreground"
              >
                {current}
              </span>
            </div>
            <Field className="flex-1">
              <FieldLabel htmlFor="adjust-amount">
                {t("inventory.adjust_amount")}
              </FieldLabel>
              <Input
                id="adjust-amount"
                data-testid="adjustment-amount"
                type="number"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className="h-10 text-center font-mono text-base font-semibold"
              />
            </Field>
          </div>

          <div className="rounded-md border border-border/60 bg-muted/50 p-2">
            <span className="text-xs text-fg-secondary">
              {t("inventory.adjust_new")}
            </span>{" "}
            <span
              data-testid="adjustment-formula"
              className="font-mono text-sm font-semibold text-foreground"
            >
              {formula}
            </span>
          </div>

          {negative ? (
            <p
              role="alert"
              data-testid="adjustment-negative"
              className="flex items-center gap-1 text-xs text-destructive"
            >
              <AlertTriangleIcon aria-hidden="true" size={12} />
              {t("inventory.adjust_negative")}
            </p>
          ) : null}

          {noChange ? (
            <p
              data-testid="adjustment-no-change"
              className="text-xs text-destructive"
            >
              {t("inventory.adjust_no_change")}
            </p>
          ) : null}

          {error ? (
            <p
              role="alert"
              data-testid="adjustment-error"
              className="text-xs text-destructive"
            >
              {error}
            </p>
          ) : null}

          <Field>
            <FieldLabel htmlFor="adjust-reason">
              {t("inventory.adjust_reason")}
            </FieldLabel>
            <Select
              value={reason}
              onValueChange={(value) => setReason(value as AdjustmentReason)}
              items={Object.fromEntries(
                MANUAL_ADJUSTMENT_REASONS.map((code) => [
                  code,
                  t(`inventory_reasons.${code}`),
                ]),
              )}
            >
              <SelectTrigger id="adjust-reason" className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MANUAL_ADJUSTMENT_REASONS.map((code) => (
                  <SelectItem key={code} value={code}>
                    {t(`inventory_reasons.${code}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel htmlFor="adjust-note">
              {t("inventory.adjust_note")}
            </FieldLabel>
            <Textarea
              id="adjust-note"
              value={note}
              maxLength={255}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t("inventory.adjust_note_placeholder")}
            />
          </Field>

          <div className="flex items-center gap-2 rounded border border-border/60 bg-muted/50 p-2 text-xs text-muted-foreground">
            <ShieldCheckIcon aria-hidden="true" size={14} />
            {t("inventory.adjust_audit")} {role}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t("inventory.cancel")}
          </Button>
          <Button
            data-testid="adjustment-save"
            disabled={invalid || saving}
            onClick={() =>
              onSave({
                delta,
                reason,
                note: note.trim() === "" ? undefined : note.trim(),
              })
            }
          >
            {t("inventory.adjust_save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
