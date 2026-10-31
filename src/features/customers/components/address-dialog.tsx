import type { ReactNode } from "react";
import { useState } from "react";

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

/**
 * Add-address dialog — Screen 14 §4.14. Only the fields the procedure requires
 * (`addressLine1`, `city`) are mandatory; the rest stay optional so a phone
 * order can be recorded without inventing a province.
 *
 * `isDefault` defaults to true because the first address of a new customer is,
 * by definition, the default one — the server enforces at most one default per
 * customer with a partial unique index, so the UI simply proposes the honest
 * value.
 */

export interface AddressDraft {
  readonly addressLine1: string;
  readonly city: string;
  readonly province?: string;
  readonly phone?: string;
  readonly isDefault: boolean;
}

export interface AddressDialogProps {
  readonly open: boolean;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly t: (key: string) => string;
  readonly onClose: () => void;
  readonly onSave: (draft: AddressDraft) => void;
}

export const AddressDialog = ({
  open,
  saving = false,
  error = null,
  t,
  onClose,
  onSave,
}: AddressDialogProps): ReactNode => {
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [phone, setPhone] = useState("");
  const [isDefault, setIsDefault] = useState(true);

  const invalid = addressLine1.trim() === "" || city.trim() === "";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent data-testid="address-dialog" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("customers.address_title")}</DialogTitle>
          <DialogDescription>
            {t("customers.address_description")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="address-line1">
              {t("customers.address_line1")}
            </FieldLabel>
            <Input
              id="address-line1"
              data-testid="address-line1"
              value={addressLine1}
              onChange={(event) => setAddressLine1(event.target.value)}
            />
          </Field>

          <div className="flex gap-3">
            <Field className="flex-1">
              <FieldLabel htmlFor="address-city">
                {t("customers.address_city")}
              </FieldLabel>
              <Input
                id="address-city"
                data-testid="address-city"
                value={city}
                onChange={(event) => setCity(event.target.value)}
              />
            </Field>
            <Field className="flex-1">
              <FieldLabel htmlFor="address-province">
                {t("customers.address_province")}
              </FieldLabel>
              <Input
                id="address-province"
                value={province}
                onChange={(event) => setProvince(event.target.value)}
              />
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="address-phone">
              {t("customers.address_phone")}
            </FieldLabel>
            <Input
              id="address-phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </Field>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(event) => setIsDefault(event.target.checked)}
            />
            {t("customers.address_is_default")}
          </label>

          {error ? (
            <p
              role="alert"
              data-testid="address-error"
              className="text-xs text-destructive"
            >
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t("customers.cancel")}
          </Button>
          <Button
            data-testid="address-save"
            disabled={invalid || saving}
            onClick={() =>
              onSave({
                addressLine1: addressLine1.trim(),
                city: city.trim(),
                province: province.trim() === "" ? undefined : province.trim(),
                phone: phone.trim() === "" ? undefined : phone.trim(),
                isDefault,
              })
            }
          >
            {t("customers.address_save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
