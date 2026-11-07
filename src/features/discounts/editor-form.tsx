import type { ReactNode } from "react";

import { ArrowLeftIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import type { DiscountAppliesTo, DiscountType } from "@/orpc/schema/discount";

import type { DiscountDraft, DiscountDraftErrors } from "./editor-model";
import { summaryOf } from "./editor-model";
import { STATUS_TONE, statusLabelKey } from "./model";

/**
 * Discount editor — Screen 6 §4.6. Two thirds of fields on the left (code and
 * title, type and value, scope, minimum requirement, usage limits), the time
 * window, the active switch and the live prose summary in the sidebar, and the
 * sticky footer from the editor pattern once the draft is dirty.
 *
 * Presentational only: the route owns the draft, the mutations and the delete
 * confirmation.
 */

export interface DiscountEditorFormProps {
  readonly mode: "create" | "edit";
  readonly draft: DiscountDraft;
  readonly errors: DiscountDraftErrors;
  readonly dirty: boolean;
  readonly status: keyof typeof STATUS_TONE;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly onChange: (patch: Partial<DiscountDraft>) => void;
  readonly onGenerateCode: () => void;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
  readonly onDelete?: () => void;
  /** Opens the target picker for the two scoped options (§4.6). */
  readonly onPickTargets: () => void;
}

const DISCOUNT_TYPES: readonly DiscountType[] = [
  "percentage",
  "fixed_amount",
  "free_shipping",
];

const SCOPES: readonly DiscountAppliesTo[] = [
  "all_products",
  "specific_collections",
  "specific_products",
];

export const DiscountEditorForm = ({
  mode,
  draft,
  errors,
  dirty,
  status,
  saving = false,
  error = null,
  locale,
  t,
  onChange,
  onGenerateCode,
  onSubmit,
  onCancel,
  onDelete,
  onPickTargets,
}: DiscountEditorFormProps): ReactNode => {
  const segments = summaryOf(draft, locale, t);

  return (
    <main
      data-testid="discount-editor"
      className="flex flex-col gap-4 p-6 pb-24"
    >
      <header className="flex items-start gap-3">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("discounts.back_to_list")}
          onClick={onCancel}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Button>
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-foreground">
            {mode === "create"
              ? t("discounts.new_title")
              : t("discounts.edit_title")}
          </h1>
          <Badge
            data-testid="discount-editor-status"
            className={`w-fit rounded px-1.5 py-0.5 text-xs font-normal ${STATUS_TONE[status]}`}
          >
            {t(statusLabelKey(status))}
          </Badge>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("discounts.section_code")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Field>
                <FieldLabel htmlFor="discount-title">
                  {t("discounts.field_title")}
                </FieldLabel>
                <Input
                  id="discount-title"
                  data-testid="discount-title"
                  value={draft.title}
                  onChange={(event) => onChange({ title: event.target.value })}
                />
                {errors.title ? (
                  <FieldError data-testid="discount-title-error">
                    {t(errors.title)}
                  </FieldError>
                ) : null}
              </Field>

              <Field>
                <FieldLabel htmlFor="discount-code">
                  {t("discounts.field_code")}
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <Input
                    id="discount-code"
                    data-testid="discount-code-input"
                    className="font-mono uppercase"
                    value={draft.code}
                    onChange={(event) => onChange({ code: event.target.value })}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="discount-generate-code"
                    onClick={onGenerateCode}
                  >
                    <RefreshCwIcon aria-hidden="true" />
                    {t("discounts.generate_code")}
                  </Button>
                </div>
                {errors.code ? (
                  <FieldError data-testid="discount-code-error">
                    {t(errors.code)}
                  </FieldError>
                ) : null}
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("discounts.section_value")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <RadioGroup
                value={draft.type}
                onValueChange={(value) =>
                  onChange({ type: value as DiscountType })
                }
                className="flex flex-col gap-2 sm:flex-row"
                aria-label={t("discounts.field_type")}
              >
                {DISCOUNT_TYPES.map((type) => (
                  <label key={type} className="flex items-center gap-2 text-sm">
                    <RadioGroupItem
                      value={type}
                      data-testid={`discount-type-${type}`}
                    />
                    {t(`discounts.type.${type}`)}
                  </label>
                ))}
              </RadioGroup>

              {draft.type === "free_shipping" ? null : (
                <Field>
                  <FieldLabel htmlFor="discount-value">
                    {draft.type === "percentage"
                      ? t("discounts.field_value_percent")
                      : t("discounts.field_value_amount")}
                  </FieldLabel>
                  <Input
                    id="discount-value"
                    data-testid="discount-value"
                    inputMode="decimal"
                    className="font-mono"
                    value={draft.value}
                    onChange={(event) =>
                      onChange({ value: event.target.value })
                    }
                  />
                  {errors.value ? (
                    <FieldError data-testid="discount-value-error">
                      {t(errors.value)}
                    </FieldError>
                  ) : null}
                </Field>
              )}

              <Field>
                <FieldLabel>{t("discounts.field_applies_to")}</FieldLabel>
                <RadioGroup
                  value={draft.appliesTo}
                  onValueChange={(value) =>
                    onChange({ appliesTo: value as DiscountAppliesTo })
                  }
                  className="flex flex-col gap-2"
                  aria-label={t("discounts.field_applies_to")}
                >
                  {SCOPES.map((scope) => (
                    <label
                      key={scope}
                      className="flex items-center gap-2 text-sm"
                    >
                      <RadioGroupItem
                        value={scope}
                        data-testid={`discount-scope-${scope}`}
                      />
                      {t(`discounts.scope.${scope}`)}
                    </label>
                  ))}
                </RadioGroup>

                {draft.appliesTo !== "all_products" ? (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      data-testid="discount-pick-targets"
                      onClick={onPickTargets}
                    >
                      {draft.appliesTo === "specific_collections"
                        ? t("discounts.pick_targets_collections")
                        : t("discounts.pick_targets_products")}
                    </Button>
                    <span
                      data-testid="discount-target-count"
                      className="font-mono text-xs text-fg-secondary"
                    >
                      {draft.targetIds.length}
                    </span>
                  </div>
                ) : null}
                {errors.appliesTo ? (
                  <FieldError data-testid="discount-scope-error">
                    {t(errors.appliesTo)}
                  </FieldError>
                ) : null}
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("discounts.section_minimum")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <RadioGroup
                value={draft.minRequirementType}
                onValueChange={(value) =>
                  onChange({
                    minRequirementType:
                      value as DiscountDraft["minRequirementType"],
                  })
                }
                className="flex flex-col gap-2"
                aria-label={t("discounts.field_minimum")}
              >
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem
                    value="none"
                    data-testid="discount-min-none"
                  />
                  {t("discounts.min_none")}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem
                    value="minimum_amount"
                    data-testid="discount-min-amount"
                  />
                  {t("discounts.min_amount")}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem
                    value="minimum_quantity"
                    data-testid="discount-min-quantity"
                  />
                  {t("discounts.summary_min_quantity")}
                </label>
              </RadioGroup>

              {draft.minRequirementType === "none" ? null : (
                <Field>
                  <FieldLabel htmlFor="discount-minimum">
                    {draft.minRequirementType === "minimum_amount"
                      ? t("discounts.field_value_amount")
                      : t("discounts.summary_min_quantity")}
                  </FieldLabel>
                  <Input
                    id="discount-minimum"
                    data-testid="discount-minimum"
                    inputMode="numeric"
                    className="font-mono"
                    value={draft.minRequirementValue}
                    onChange={(event) =>
                      onChange({ minRequirementValue: event.target.value })
                    }
                  />
                  {errors.minRequirementValue ? (
                    <FieldError data-testid="discount-minimum-error">
                      {t(errors.minRequirementValue)}
                    </FieldError>
                  ) : null}
                </Field>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("discounts.section_usage")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  data-testid="discount-limit-total-toggle"
                  checked={draft.limitTotal}
                  onCheckedChange={(checked) =>
                    onChange({ limitTotal: checked })
                  }
                />
                {t("discounts.field_limit_total")}
              </label>
              {draft.limitTotal ? (
                <Field>
                  <FieldLabel htmlFor="discount-limit-total">
                    {t("discounts.col_used")}
                  </FieldLabel>
                  <Input
                    id="discount-limit-total"
                    data-testid="discount-limit-total"
                    inputMode="numeric"
                    className="font-mono"
                    value={draft.usageLimitTotal}
                    onChange={(event) =>
                      onChange({ usageLimitTotal: event.target.value })
                    }
                  />
                  {errors.usageLimitTotal ? (
                    <FieldError data-testid="discount-limit-total-error">
                      {t(errors.usageLimitTotal)}
                    </FieldError>
                  ) : null}
                </Field>
              ) : null}

              <label className="flex items-center gap-2 text-sm">
                <Switch
                  data-testid="discount-limit-customer-toggle"
                  checked={draft.limitPerCustomer}
                  onCheckedChange={(checked) =>
                    onChange({ limitPerCustomer: checked })
                  }
                />
                {t("discounts.field_limit_customer")}
              </label>
              {draft.limitPerCustomer ? (
                <Field>
                  <FieldLabel htmlFor="discount-limit-customer">
                    {t("discounts.field_limit_customer")}
                  </FieldLabel>
                  <Input
                    id="discount-limit-customer"
                    data-testid="discount-limit-customer"
                    inputMode="numeric"
                    className="font-mono"
                    value={draft.usageLimitPerCustomer}
                    onChange={(event) =>
                      onChange({ usageLimitPerCustomer: event.target.value })
                    }
                  />
                  {errors.usageLimitPerCustomer ? (
                    <FieldError data-testid="discount-limit-customer-error">
                      {t(errors.usageLimitPerCustomer)}
                    </FieldError>
                  ) : null}
                </Field>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("discounts.section_window")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Field>
                <FieldLabel htmlFor="discount-start">
                  {t("discounts.field_start")}
                </FieldLabel>
                <Input
                  id="discount-start"
                  data-testid="discount-start"
                  type="datetime-local"
                  className="font-mono"
                  value={draft.startDate}
                  onChange={(event) =>
                    onChange({ startDate: event.target.value })
                  }
                />
                {errors.startDate ? (
                  <FieldError data-testid="discount-start-error">
                    {t(errors.startDate)}
                  </FieldError>
                ) : null}
              </Field>

              <label className="flex items-center gap-2 text-sm">
                <Switch
                  data-testid="discount-has-end-toggle"
                  checked={draft.hasEndDate}
                  onCheckedChange={(checked) =>
                    onChange({ hasEndDate: checked })
                  }
                />
                {t("discounts.field_has_end")}
              </label>
              {draft.hasEndDate ? (
                <Field>
                  <FieldLabel htmlFor="discount-end">
                    {t("discounts.field_end")}
                  </FieldLabel>
                  <Input
                    id="discount-end"
                    data-testid="discount-end"
                    type="datetime-local"
                    className="font-mono"
                    value={draft.endDate}
                    onChange={(event) =>
                      onChange({ endDate: event.target.value })
                    }
                  />
                  {errors.endDate ? (
                    <FieldError data-testid="discount-end-error">
                      {t(errors.endDate)}
                    </FieldError>
                  ) : null}
                </Field>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("discounts.section_active")}</CardTitle>
            </CardHeader>
            <CardContent>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  data-testid="discount-active-toggle"
                  checked={draft.isActive}
                  onCheckedChange={(checked) => onChange({ isActive: checked })}
                />
                {t("discounts.field_is_active")}
              </label>
              <p className="mt-2 text-xs text-fg-secondary">
                {t("discounts.status_derived_note")}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("discounts.section_summary")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul
                data-testid="discount-summary"
                className="flex flex-col gap-1 text-sm text-fg-secondary"
              >
                {segments.map((segment) => (
                  <li key={segment} className="flex gap-2">
                    <span aria-hidden="true">•</span>
                    <span>{segment}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {mode === "edit" && onDelete ? (
            <Button
              variant="outline"
              data-testid="discount-delete"
              className="text-destructive"
              onClick={onDelete}
            >
              <Trash2Icon aria-hidden="true" />
              {t("discounts.delete_action")}
            </Button>
          ) : null}
        </aside>
      </div>

      {error ? (
        <p
          role="alert"
          data-testid="discount-save-error"
          className="text-xs text-destructive"
        >
          {error}
        </p>
      ) : null}

      {dirty ? (
        <div
          data-testid="discount-editor-footer"
          className="fixed inset-x-0 bottom-0 flex items-center justify-between gap-3 border-t border-border bg-card px-6 py-3"
        >
          <span className="text-xs text-fg-secondary">
            {t("discounts.unsaved")}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onCancel} disabled={saving}>
              {t("discounts.cancel")}
            </Button>
            <Button
              data-testid="discount-save"
              onClick={onSubmit}
              disabled={saving}
            >
              {t("discounts.save")}
            </Button>
          </div>
        </div>
      ) : null}
    </main>
  );
};
