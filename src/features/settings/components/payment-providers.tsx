import type { ReactNode } from "react";
import { useState } from "react";

import { CopyIcon, ShieldCheckIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  PaymentMethodOutput,
  PaymentProvider,
} from "@/orpc/schema/payment";

import { paymentSettingOf, VNPAY_IPN_PATH } from "../model";

/**
 * Payment providers — §4.17 tab `payments`.
 *
 * Three independent cards, one switch each. The card's draft is keyed on
 * `updatedAt`, so a successful save remounts it with the server's values instead
 * of needing an effect to sync state — the same reason the row tables elsewhere
 * re-read after a write.
 *
 * `settings_json` is **public configuration only**: `payments.updateMethod`
 * strips anything containing the VNPay hash secret before it reaches the
 * database, and `getConfig` never returns one. Nothing here can type a secret in,
 * and the VNPay card says so where the operator would look for it.
 */

export interface PaymentProvidersProps {
  readonly methods: readonly PaymentMethodOutput[];
  readonly t: (key: string) => string;
  readonly saving?: boolean;
  /** Owner-only surface (TASK-15.10): a non-owner sees the values, edits none. */
  readonly readOnly?: boolean;
  readonly error?: string | null;
  readonly onUpdate: (
    provider: PaymentProvider,
    patch: {
      readonly title?: string;
      readonly description?: string | null;
      readonly isEnabled?: boolean;
      readonly settingsJson?: Record<string, unknown>;
    },
  ) => void;
}

const PROVIDER_ORDER: readonly PaymentProvider[] = [
  "cod",
  "bank_transfer",
  "vnpay",
];

export const PaymentProviders = ({
  methods,
  t,
  saving = false,
  readOnly = false,
  error = null,
  onUpdate,
}: PaymentProvidersProps): ReactNode => (
  <div className="flex flex-col gap-4" data-testid="payments-tab">
    {readOnly ? (
      <p
        data-testid="payments-readonly-note"
        className="rounded-md border border-border/60 bg-muted/40 p-3 text-xs text-fg-secondary"
      >
        {t("settings.payment_owner_only")}
      </p>
    ) : null}

    {error ? (
      <p
        role="alert"
        data-testid="payments-error"
        className="text-xs text-destructive"
      >
        {error}
      </p>
    ) : null}

    {PROVIDER_ORDER.map((provider) => {
      const method = methods.find((row) => row.provider === provider);

      return method ? (
        <ProviderCard
          // Re-seed the draft from the server every time a save lands.
          key={`${provider}-${method.updatedAt}`}
          method={method}
          t={t}
          saving={saving}
          readOnly={readOnly}
          onUpdate={onUpdate}
        />
      ) : null;
    })}
  </div>
);

const ProviderCard = ({
  method,
  t,
  saving,
  readOnly,
  onUpdate,
}: {
  readonly method: PaymentMethodOutput;
  readonly t: (key: string) => string;
  readonly saving: boolean;
  readonly readOnly: boolean;
  readonly onUpdate: PaymentProvidersProps["onUpdate"];
}): ReactNode => {
  const [title, setTitle] = useState(method.title);
  const [description, setDescription] = useState(method.description ?? "");
  const [bankName, setBankName] = useState(
    paymentSettingOf(method.settingsJson, "bankName"),
  );
  const [accountNumber, setAccountNumber] = useState(
    paymentSettingOf(method.settingsJson, "accountNumber"),
  );
  const [accountName, setAccountName] = useState(
    paymentSettingOf(method.settingsJson, "accountName"),
  );
  const [tmnCode, setTmnCode] = useState(
    paymentSettingOf(method.settingsJson, "tmnCode"),
  );
  const [isSandbox, setIsSandbox] = useState(
    method.settingsJson["isSandbox"] === true,
  );

  const settingsOf = (): Record<string, unknown> => {
    if (method.provider === "bank_transfer") {
      return {
        ...method.settingsJson,
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        accountName: accountName.trim().toUpperCase(),
      };
    }

    if (method.provider === "vnpay") {
      return {
        ...method.settingsJson,
        tmnCode: tmnCode.trim(),
        isSandbox,
      };
    }

    return method.settingsJson;
  };

  const copyIpn = (): void => {
    try {
      // Clipboard access throws on a non-secure origin; the path is still on
      // screen and selectable, so the copy button simply does nothing there.
      void navigator.clipboard.writeText(VNPAY_IPN_PATH);
    } catch {
      return;
    }
  };

  return (
    <Card data-testid={`payment-card-${method.provider}`}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <CardTitle>{t(`settings.provider.${method.provider}`)}</CardTitle>
        <label className="flex h-11 items-center gap-2 text-sm text-foreground">
          <Checkbox
            checked={method.isEnabled}
            disabled={readOnly}
            data-testid={`payment-enabled-${method.provider}`}
            onCheckedChange={(checked) =>
              onUpdate(method.provider, { isEnabled: checked === true })
            }
          />
          {t("settings.payment_enabled")}
        </label>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <Field>
          <FieldLabel htmlFor={`title-${method.provider}`}>
            {t("settings.payment_title")}
          </FieldLabel>
          <Input
            id={`title-${method.provider}`}
            data-testid={`payment-title-${method.provider}`}
            value={title}
            disabled={readOnly}
            maxLength={100}
            className="h-11"
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor={`description-${method.provider}`}>
            {t("settings.payment_instructions")}
          </FieldLabel>
          <Textarea
            id={`description-${method.provider}`}
            data-testid={`payment-description-${method.provider}`}
            value={description}
            disabled={readOnly}
            maxLength={500}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>

        {method.provider === "bank_transfer" ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="bank-name">
                {t("settings.payment_bank_name")}
              </FieldLabel>
              <Input
                id="bank-name"
                data-testid="payment-bank-name"
                value={bankName}
                disabled={readOnly}
                className="h-11"
                onChange={(event) => setBankName(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="bank-account">
                {t("settings.payment_account_number")}
              </FieldLabel>
              <Input
                id="bank-account"
                data-testid="payment-account-number"
                value={accountNumber}
                disabled={readOnly}
                className="h-11 font-mono"
                onChange={(event) => setAccountNumber(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="bank-holder">
                {t("settings.payment_account_name")}
              </FieldLabel>
              <Input
                id="bank-holder"
                data-testid="payment-account-name"
                value={accountName}
                disabled={readOnly}
                className="h-11 uppercase"
                onChange={(event) => setAccountName(event.target.value)}
              />
            </Field>
          </div>
        ) : null}

        {method.provider === "vnpay" ? (
          <div className="flex flex-col gap-3">
            <Field>
              <FieldLabel htmlFor="vnpay-tmn">
                {t("settings.payment_tmn_code")}
              </FieldLabel>
              <Input
                id="vnpay-tmn"
                data-testid="payment-tmn-code"
                value={tmnCode}
                disabled={readOnly}
                className="h-11 font-mono"
                onChange={(event) => setTmnCode(event.target.value)}
              />
            </Field>

            <label className="flex h-11 items-center gap-2 text-sm text-foreground">
              <Checkbox
                checked={isSandbox}
                disabled={readOnly}
                data-testid="payment-sandbox"
                onCheckedChange={(checked) => setIsSandbox(checked === true)}
              />
              {t("settings.payment_sandbox")}
            </label>

            <div className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 bg-muted/40 p-2">
              <span className="text-xs text-fg-secondary">
                {t("settings.payment_ipn")}
              </span>
              <code
                data-testid="payment-ipn-path"
                className="font-mono text-xs text-foreground"
              >
                {VNPAY_IPN_PATH}
              </code>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto h-11"
                data-testid="payment-ipn-copy"
                onClick={copyIpn}
              >
                <CopyIcon aria-hidden="true" size={14} />
                {t("settings.payment_ipn_copy")}
              </Button>
            </div>

            <p className="flex items-center gap-1 text-xs text-fg-secondary">
              <ShieldCheckIcon aria-hidden="true" size={12} />
              {t("settings.payment_secret_note")}
            </p>
          </div>
        ) : null}

        <div className="flex justify-end">
          <Button
            className="h-11"
            data-testid={`payment-save-${method.provider}`}
            disabled={saving || readOnly || title.trim() === ""}
            onClick={() =>
              onUpdate(method.provider, {
                title: title.trim(),
                description: description.trim() === "" ? null : description,
                settingsJson: settingsOf(),
              })
            }
          >
            {t("settings.payment_save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
