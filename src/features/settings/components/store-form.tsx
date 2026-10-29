import type { ReactNode } from "react";
import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { StoreSettings } from "../model";
import {
  CURRENCY_OPTIONS,
  DIMENSION_UNIT_OPTIONS,
  LOCALE_OPTIONS,
  STORE_DEFAULTS,
  TIMEZONE_OPTIONS,
  WEIGHT_UNIT_OPTIONS,
} from "../model";

/**
 * Store settings form — spec §3.2 "General (Store Info)".
 *
 * The field set is exactly the `stores` row from `src/db/schema.ts` (name,
 * contact_email, currency, locale, timezone, weight_unit, dimension_unit), so
 * when `getStoreSettings` / `updateStoreSettings` land the payload maps 1:1.
 * No procedure is called from here.
 */

const storeSchema = z.object({
  name: z.string().trim().min(2),
  contactEmail: z.union([z.literal(""), z.email()]),
  currency: z.enum(["VND", "USD"]),
  locale: z.enum(["vi-VN", "en-US"]),
  timezone: z.enum(["Asia/Ho_Chi_Minh", "Asia/Bangkok", "UTC"]),
  weightUnit: z.enum(["kg", "g"]),
  dimensionUnit: z.enum(["cm", "mm"]),
});

export type StoreFormValues = z.infer<typeof storeSchema>;

export interface StoreFormProps {
  readonly initialValues?: StoreSettings;
  readonly t: (key: string) => string;
  readonly onSubmit: (values: StoreFormValues) => void;
}

export const StoreForm = ({
  initialValues = STORE_DEFAULTS,
  t,
  onSubmit,
}: StoreFormProps): ReactNode => {
  const form = useForm<StoreFormValues>({
    resolver: zodResolver(storeSchema),
    defaultValues: initialValues,
  });

  const submit = form.handleSubmit((values) => {
    onSubmit(values);
  });

  const errors = form.formState.errors;

  return (
    <form
      onSubmit={submit}
      noValidate
      data-testid="store-form"
      className="max-w-xl"
    >
      <FieldGroup>
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor="store-name">
            {t("settings.store_name")}
          </FieldLabel>
          <Input
            id="store-name"
            aria-invalid={Boolean(errors.name)}
            {...form.register("name")}
          />
          {errors.name ? (
            <FieldError>{t("settings.store_name_invalid")}</FieldError>
          ) : null}
        </Field>

        <Field data-invalid={Boolean(errors.contactEmail)}>
          <FieldLabel htmlFor="store-email">
            {t("settings.store_email")}
          </FieldLabel>
          <Input
            id="store-email"
            type="email"
            aria-invalid={Boolean(errors.contactEmail)}
            {...form.register("contactEmail")}
          />
          <FieldDescription>{t("settings.store_email_hint")}</FieldDescription>
          {errors.contactEmail ? (
            <FieldError>{t("settings.store_email_invalid")}</FieldError>
          ) : null}
        </Field>

        <Field>
          <FieldLabel htmlFor="store-currency">
            {t("settings.store_currency")}
          </FieldLabel>
          <Select
            value={form.watch("currency")}
            onValueChange={(value) =>
              form.setValue("currency", value as StoreSettings["currency"], {
                shouldValidate: true,
              })
            }
          >
            <SelectTrigger id="store-currency" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCY_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor="store-locale">
            {t("settings.store_locale")}
          </FieldLabel>
          <Select
            value={form.watch("locale")}
            onValueChange={(value) =>
              form.setValue("locale", value as StoreSettings["locale"], {
                shouldValidate: true,
              })
            }
          >
            <SelectTrigger id="store-locale" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LOCALE_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor="store-timezone">
            {t("settings.store_timezone")}
          </FieldLabel>
          <Select
            value={form.watch("timezone")}
            onValueChange={(value) =>
              form.setValue("timezone", value as StoreSettings["timezone"], {
                shouldValidate: true,
              })
            }
          >
            <SelectTrigger id="store-timezone" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIMEZONE_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel htmlFor="store-weight">
              {t("settings.store_weight_unit")}
            </FieldLabel>
            <Select
              value={form.watch("weightUnit")}
              onValueChange={(value) =>
                form.setValue(
                  "weightUnit",
                  value as StoreSettings["weightUnit"],
                  { shouldValidate: true },
                )
              }
            >
              <SelectTrigger id="store-weight" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEIGHT_UNIT_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel htmlFor="store-dimension">
              {t("settings.store_dimension_unit")}
            </FieldLabel>
            <Select
              value={form.watch("dimensionUnit")}
              onValueChange={(value) =>
                form.setValue(
                  "dimensionUnit",
                  value as StoreSettings["dimensionUnit"],
                  { shouldValidate: true },
                )
              }
            >
              <SelectTrigger id="store-dimension" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIMENSION_UNIT_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </FieldGroup>

      <div className="mt-4 flex justify-end">
        <Button type="submit">{t("settings.store_save")}</Button>
      </div>
    </form>
  );
};
