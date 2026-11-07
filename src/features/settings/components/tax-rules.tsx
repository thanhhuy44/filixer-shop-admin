import type { ReactNode } from "react";
import { useState } from "react";

import {
  CheckIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TaxRateOutput } from "@/orpc/schema/tax";

import {
  EMPTY_TAX_DRAFT,
  rateToPercent,
  taxDraftFrom,
  validateTaxDraft,
} from "../model";
import type { TaxDraft } from "../model";

/**
 * Regional tax rates — §4.17 tab `tax`.
 *
 * `is_inclusive` is the **only** source of truth for whether a listed price
 * already contains tax (the store-level switch was dropped: `stores` has nowhere
 * to keep it, and a switch that forgets itself on reload is worse than none), so
 * it is editable right here on the row.
 *
 * `is_compound` is stored but deliberately **not** shown: Vietnamese VAT is a
 * single rate, and BA ruled the field out of the MVP UI. It is preserved on save
 * (`taxPayloadOf` never sends it), so editing a row does not reset a flag the
 * database already had.
 *
 * `rate` is a fraction in `numeric(5,4)`. The input speaks percent and refuses a
 * third decimal, so nothing is rounded behind the operator's back.
 */

export interface TaxRulesProps {
  readonly rates: readonly TaxRateOutput[];
  readonly t: (key: string) => string;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly onSave: (rateId: string | null, draft: TaxDraft) => void;
  readonly onDelete: (rateId: string) => void;
}

const NEW_TAX = "__new__";

export const TaxRules = ({
  rates,
  t,
  saving = false,
  error = null,
  onSave,
  onDelete,
}: TaxRulesProps): ReactNode => {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<TaxDraft>(EMPTY_TAX_DRAFT);

  const draftError = validateTaxDraft(draft);
  const errorText =
    draftError === null ? null : t(`settings.tax_error_${draftError}`);

  const startEdit = (rate: TaxRateOutput): void => {
    setEditing(rate.id);
    setDraft(taxDraftFrom(rate));
  };

  const cancel = (): void => {
    setEditing(null);
    setDraft(EMPTY_TAX_DRAFT);
  };

  const patch = (next: Partial<TaxDraft>): void =>
    setDraft((previous) => ({ ...previous, ...next }));

  return (
    <Card data-testid="tax-tab">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{t("settings.tax_heading")}</CardTitle>
        <Button
          variant="outline"
          size="sm"
          data-testid="tax-add"
          className="h-11"
          disabled={saving}
          onClick={() => {
            setEditing(NEW_TAX);
            setDraft(EMPTY_TAX_DRAFT);
          }}
        >
          <PlusIcon aria-hidden="true" size={16} />
          {t("settings.tax_add")}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {error ? (
          <p
            role="alert"
            data-testid="tax-error"
            className="text-xs text-destructive"
          >
            {error}
          </p>
        ) : null}

        <Table data-testid="tax-table">
          <TableHeader>
            <TableRow className="h-10 py-0">
              <TableHead className="py-0">{t("settings.tax_name")}</TableHead>
              <TableHead className="py-0">{t("settings.tax_region")}</TableHead>
              <TableHead className="py-0 pr-4 text-right">
                {t("settings.tax_rate")}
              </TableHead>
              <TableHead className="py-0">
                {t("settings.tax_inclusive")}
              </TableHead>
              <TableHead className="py-0" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rates.length === 0 && editing !== NEW_TAX ? (
              <TableRow className="h-10 py-0">
                <TableCell
                  colSpan={5}
                  className="py-0 text-xs text-fg-secondary"
                >
                  {t("settings.tax_empty")}
                </TableCell>
              </TableRow>
            ) : null}

            {rates.map((rate) =>
              editing === rate.id ? (
                <TaxEditRow
                  key={rate.id}
                  model={draft}
                  t={t}
                  saving={saving}
                  error={errorText}
                  onPatch={patch}
                  onSave={() => onSave(rate.id, draft)}
                  onCancel={cancel}
                />
              ) : (
                <TableRow
                  key={rate.id}
                  data-testid={`tax-row-${rate.id}`}
                  className="h-10 py-0"
                >
                  <TableCell className="py-0 text-sm">
                    {rate.name}
                    {!rate.isActive ? (
                      <span className="ml-2 text-xs text-fg-secondary">
                        {t("settings.tax_inactive")}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="py-0 font-mono text-xs text-fg-secondary">
                    {rate.country}
                    {rate.province ? ` / ${rate.province}` : ""}
                  </TableCell>
                  <TableCell className="py-0 pr-4 text-right font-mono text-xs">
                    {rateToPercent(rate.rate)}%
                  </TableCell>
                  <TableCell className="py-0">
                    <Badge
                      data-testid={`tax-inclusive-badge-${rate.id}`}
                      className={
                        rate.isInclusive
                          ? "rounded bg-accent-soft px-1.5 py-0.5 text-xs text-accent"
                          : "rounded bg-surface-raised px-1.5 py-0.5 text-xs text-fg-secondary"
                      }
                    >
                      {rate.isInclusive
                        ? t("settings.tax_inclusive_on")
                        : t("settings.tax_inclusive_off")}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-0 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${t("settings.tax_edit")} ${rate.name}`}
                        data-testid={`tax-edit-${rate.id}`}
                        onClick={() => startEdit(rate)}
                      >
                        <PencilIcon aria-hidden="true" size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${t("settings.tax_delete")} ${rate.name}`}
                        data-testid={`tax-delete-${rate.id}`}
                        disabled={saving}
                        onClick={() => onDelete(rate.id)}
                      >
                        <Trash2Icon aria-hidden="true" size={14} />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ),
            )}

            {editing === NEW_TAX ? (
              <TaxEditRow
                model={draft}
                t={t}
                saving={saving}
                error={errorText}
                onPatch={patch}
                onSave={() => onSave(null, draft)}
                onCancel={cancel}
              />
            ) : null}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};

const TaxEditRow = ({
  model,
  t,
  saving,
  error,
  onPatch,
  onSave,
  onCancel,
}: {
  readonly model: TaxDraft;
  readonly t: (key: string) => string;
  readonly saving: boolean;
  readonly error: string | null;
  readonly onPatch: (next: Partial<TaxDraft>) => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
}): ReactNode => (
  <TableRow data-testid="tax-edit-row" className="py-2">
    <TableCell className="py-2">
      <Input
        aria-label={t("settings.tax_name")}
        data-testid="tax-name-input"
        value={model.name}
        maxLength={100}
        className="h-11"
        onChange={(event) => onPatch({ name: event.target.value })}
      />
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </TableCell>
    <TableCell className="py-2">
      <div className="flex items-center gap-1">
        <Input
          aria-label={t("settings.tax_country")}
          data-testid="tax-country-input"
          value={model.country}
          maxLength={2}
          className="h-11 w-16 text-center font-mono uppercase"
          onChange={(event) => onPatch({ country: event.target.value })}
        />
        <Input
          aria-label={t("settings.tax_province")}
          data-testid="tax-province-input"
          value={model.province}
          className="h-11 w-28"
          onChange={(event) => onPatch({ province: event.target.value })}
        />
      </div>
    </TableCell>
    <TableCell className="py-2 pr-4">
      <Input
        aria-label={t("settings.tax_rate")}
        data-testid="tax-rate-input"
        type="number"
        inputMode="decimal"
        step="0.01"
        value={model.ratePercent}
        className="h-11 w-24 text-right font-mono"
        onChange={(event) => onPatch({ ratePercent: event.target.value })}
      />
    </TableCell>
    <TableCell className="py-2">
      <div className="flex flex-col gap-1">
        <label className="flex h-11 items-center gap-2 text-xs text-foreground">
          <Checkbox
            checked={model.isInclusive}
            data-testid="tax-inclusive-input"
            onCheckedChange={(checked) =>
              onPatch({ isInclusive: checked === true })
            }
          />
          {t("settings.tax_inclusive_on")}
        </label>
        <label className="flex h-11 items-center gap-2 text-xs text-foreground">
          <Checkbox
            checked={model.isActive}
            data-testid="tax-active-input"
            onCheckedChange={(checked) =>
              onPatch({ isActive: checked === true })
            }
          />
          {t("settings.tax_active_on")}
        </label>
      </div>
    </TableCell>
    <TableCell className="py-2 text-right">
      <div className="flex items-center justify-end gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("settings.tax_save")}
          data-testid="tax-save"
          disabled={saving || error !== null}
          onClick={onSave}
        >
          <CheckIcon aria-hidden="true" size={14} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("settings.tax_cancel")}
          data-testid="tax-cancel"
          disabled={saving}
          onClick={onCancel}
        >
          <XIcon aria-hidden="true" size={14} />
        </Button>
      </div>
    </TableCell>
  </TableRow>
);
