import type { ReactNode } from "react";
import { useState } from "react";

import { AlertTriangleIcon, ArrowRightIcon } from "lucide-react";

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
import { Textarea } from "@/components/ui/textarea";
import type { InventoryLevelItem } from "@/orpc/schema/inventory";

import type { LocationOption } from "../filter";

/**
 * Location transfer modal — Screen 12 §4.12. The source is the row the dialog
 * was opened from, so the dialog never has to ask "which variant"; the
 * destination list excludes the source, and the quantity is validated against
 * the **available** stock shown on screen, not against on-hand (the server
 * enforces the same rule inside the transaction).
 */

export interface TransferDialogProps {
  readonly item: InventoryLevelItem | null;
  readonly locations: readonly LocationOption[];
  readonly t: (key: string) => string;
  readonly saving?: boolean;
  /** Message shown when the server refused the change; the dialog stays open. */
  readonly error?: string | null;
  readonly onClose: () => void;
  readonly onSave: (input: {
    readonly toLocationId: string;
    readonly quantity: number;
    readonly note?: string;
  }) => void;
}

export const TransferDialog = ({
  item,
  locations,
  t,
  saving = false,
  error = null,
  onClose,
  onSave,
}: TransferDialogProps): ReactNode => {
  const [toLocationId, setToLocationId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");

  const available = item?.available ?? 0;
  const parsed = Number.parseInt(quantity, 10);
  const hasQuantity = Number.isFinite(parsed);
  const tooMany = hasQuantity && parsed > available;
  const notPositive = !hasQuantity || parsed <= 0;
  const destinations = locations.filter(
    (location) => location.id !== item?.locationId,
  );
  const invalid = notPositive || tooMany || toLocationId === "";

  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="transfer-dialog" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("inventory.transfer_title")}</DialogTitle>
          <DialogDescription>
            {item ? `${item.productTitle} · ${item.sku}` : null}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 text-sm">
            <span className="font-mono text-xs text-fg-secondary">
              {t("inventory.transfer_available")}: {available}
            </span>
            <ArrowRightIcon aria-hidden="true" size={14} />
            <span className="text-xs text-fg-secondary">
              {t("inventory.transfer_destination")}
            </span>
          </div>

          {error ? (
            <p
              role="alert"
              data-testid="transfer-error"
              className="text-xs text-destructive"
            >
              {error}
            </p>
          ) : null}

          <Field>
            <FieldLabel htmlFor="transfer-destination">
              {t("inventory.transfer_destination")}
            </FieldLabel>
            <Select
              value={toLocationId}
              onValueChange={(value) => setToLocationId(value ?? "")}
              items={Object.fromEntries(
                destinations.map((location) => [location.id, location.name]),
              )}
            >
              <SelectTrigger id="transfer-destination" className="h-10 w-full">
                <SelectValue
                  placeholder={t("inventory.transfer_destination_placeholder")}
                />
              </SelectTrigger>
              <SelectContent>
                {destinations.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel htmlFor="transfer-quantity">
              {t("inventory.transfer_quantity")}
            </FieldLabel>
            <Input
              id="transfer-quantity"
              data-testid="transfer-quantity"
              type="number"
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className="h-10 text-center font-mono text-base font-semibold"
            />
          </Field>

          {tooMany ? (
            <p
              role="alert"
              data-testid="transfer-too-many"
              className="flex items-center gap-1 text-xs text-destructive"
            >
              <AlertTriangleIcon aria-hidden="true" size={12} />
              {t("inventory.transfer_insufficient")}
            </p>
          ) : null}

          <Field>
            <FieldLabel htmlFor="transfer-note">
              {t("inventory.transfer_note")}
            </FieldLabel>
            <Textarea
              id="transfer-note"
              value={note}
              maxLength={255}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t("inventory.transfer_note_placeholder")}
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t("inventory.cancel")}
          </Button>
          <Button
            data-testid="transfer-save"
            disabled={invalid || saving}
            onClick={() =>
              onSave({
                toLocationId,
                quantity: parsed,
                note: note.trim() === "" ? undefined : note.trim(),
              })
            }
          >
            {t("inventory.transfer_save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
