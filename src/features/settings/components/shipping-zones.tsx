import type { ReactNode } from "react";
import { useState } from "react";

import {
  CheckIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  ShippingRateOutput,
  ShippingRateType,
  ShippingZoneOutput,
} from "@/orpc/schema/shipping";

import {
  EMPTY_RATE_DRAFT,
  formatVnd,
  rateDraftFrom,
  rateTypeLabelKey,
  SHIPPING_RATE_TYPES,
  validateRateDraft,
} from "../model";
import type { RateDraft } from "../model";

/**
 * Shipping zones and their rate tables — §4.17 tab `shipping`.
 *
 * Rates are edited **in place**: the row turns into inputs with save/cancel, so
 * the operator keeps the table in view while changing one tier. Validation runs
 * on every keystroke through `validateRateDraft`, which mirrors the Zod refine
 * in `CreateShippingRateInputSchema`: a flat rate cannot carry a threshold, and a
 * tier needs `maxValue >= minValue` (`min = max` is a legal single-value tier).
 *
 * Thresholds only make sense for the two tiered types, so the inputs are hidden
 * for `flat` rather than shown and ignored.
 */

export interface ShippingZonesProps {
  readonly zones: readonly ShippingZoneOutput[];
  readonly rates: readonly ShippingRateOutput[];
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly onCreateZone: (input: {
    readonly name: string;
    readonly countries: readonly string[];
  }) => void;
  readonly onSaveRate: (
    zoneId: string,
    rateId: string | null,
    draft: RateDraft,
  ) => void;
  readonly onDeleteRate: (rateId: string) => void;
}

const NEW_RATE = "__new__";

export const ShippingZones = ({
  zones,
  rates,
  locale,
  t,
  saving = false,
  error = null,
  onCreateZone,
  onSaveRate,
  onDeleteRate,
}: ShippingZonesProps): ReactNode => {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<RateDraft>(EMPTY_RATE_DRAFT);
  const [zoneName, setZoneName] = useState("");
  const [zoneCountries, setZoneCountries] = useState("");

  const draftError = validateRateDraft(draft);
  const errorText =
    draftError === null ? null : t(`settings.rate_error_${draftError}`);
  const zoneCountriesList = zoneCountries
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter((code) => code !== "");
  const zoneValid =
    zoneName.trim() !== "" &&
    zoneCountriesList.length > 0 &&
    zoneCountriesList.every((code) => code.length === 2);

  const startEdit = (rate: ShippingRateOutput): void => {
    setEditing(rate.id);
    setDraft(rateDraftFrom(rate));
  };

  const startCreate = (): void => {
    setEditing(NEW_RATE);
    setDraft(EMPTY_RATE_DRAFT);
  };

  const cancel = (): void => {
    setEditing(null);
    setDraft(EMPTY_RATE_DRAFT);
  };

  const patch = (next: Partial<RateDraft>): void =>
    setDraft((previous) => ({ ...previous, ...next }));

  return (
    <div className="flex flex-col gap-4" data-testid="shipping-tab">
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.zone_new")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field className="flex-1">
            <FieldLabel htmlFor="zone-name">
              {t("settings.zone_name")}
            </FieldLabel>
            <Input
              id="zone-name"
              data-testid="zone-name"
              value={zoneName}
              maxLength={100}
              className="h-11"
              onChange={(event) => setZoneName(event.target.value)}
            />
          </Field>
          <Field className="flex-1">
            <FieldLabel htmlFor="zone-countries">
              {t("settings.zone_countries")}
            </FieldLabel>
            <Input
              id="zone-countries"
              data-testid="zone-countries"
              value={zoneCountries}
              placeholder="VN"
              className="h-11 font-mono uppercase"
              onChange={(event) => setZoneCountries(event.target.value)}
            />
          </Field>
          <Button
            data-testid="zone-create"
            className="h-11"
            disabled={!zoneValid || saving}
            onClick={() => {
              onCreateZone({
                name: zoneName.trim(),
                countries: zoneCountriesList,
              });
              setZoneName("");
              setZoneCountries("");
            }}
          >
            <PlusIcon aria-hidden="true" size={16} />
            {t("settings.zone_create")}
          </Button>
        </CardContent>
      </Card>

      {error ? (
        <p
          role="alert"
          data-testid="shipping-error"
          className="text-xs text-destructive"
        >
          {error}
        </p>
      ) : null}

      {zones.length === 0 ? (
        <p className="text-sm text-fg-secondary">{t("settings.zone_empty")}</p>
      ) : null}

      {zones.map((zone) => {
        const zoneRates = rates.filter((rate) => rate.zoneId === zone.id);

        return (
          <Card key={zone.id} data-testid={`zone-card-${zone.id}`}>
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex flex-col gap-1">
                <CardTitle>{zone.name}</CardTitle>
                <span className="font-mono text-xs text-fg-secondary">
                  {zone.countries.join(", ")} · {zoneRates.length}{" "}
                  {t("settings.rate_count")}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                data-testid={`rate-add-${zone.id}`}
                className="h-11"
                disabled={saving}
                onClick={startCreate}
              >
                <PlusIcon aria-hidden="true" size={16} />
                {t("settings.rate_add")}
              </Button>
            </CardHeader>
            <CardContent>
              <Table data-testid={`rates-table-${zone.id}`}>
                <TableHeader>
                  <TableRow className="h-10 py-0">
                    <TableHead className="py-0">
                      {t("settings.rate_name")}
                    </TableHead>
                    <TableHead className="py-0">
                      {t("settings.rate_type")}
                    </TableHead>
                    <TableHead className="py-0 text-right">
                      {t("settings.rate_thresholds")}
                    </TableHead>
                    <TableHead className="py-0 pr-4 text-right">
                      {t("settings.rate_price")}
                    </TableHead>
                    <TableHead className="py-0" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {zoneRates.length === 0 && editing !== NEW_RATE ? (
                    <TableRow className="h-10 py-0">
                      <TableCell
                        colSpan={5}
                        className="py-0 text-xs text-fg-secondary"
                      >
                        {t("settings.rate_empty")}
                      </TableCell>
                    </TableRow>
                  ) : null}

                  {zoneRates.map((rate) =>
                    editing === rate.id ? (
                      <RateEditRow
                        key={rate.id}
                        draft={draft}
                        t={t}
                        saving={saving}
                        error={errorText}
                        onPatch={patch}
                        onSave={() => onSaveRate(zone.id, rate.id, draft)}
                        onCancel={cancel}
                      />
                    ) : (
                      <TableRow
                        key={rate.id}
                        data-testid={`rate-row-${rate.id}`}
                        className="h-10 py-0"
                      >
                        <TableCell className="py-0 text-sm">
                          {rate.name}
                        </TableCell>
                        <TableCell className="py-0 text-xs text-fg-secondary">
                          {t(rateTypeLabelKey(rate.type))}
                        </TableCell>
                        <TableCell className="py-0 pr-4 text-right font-mono text-xs">
                          {rate.type === "flat"
                            ? "—"
                            : `${rate.minValue ?? 0} – ${rate.maxValue ?? "∞"}`}
                        </TableCell>
                        <TableCell className="py-0 pr-4 text-right font-mono text-xs">
                          {formatVnd(rate.price, locale)}
                        </TableCell>
                        <TableCell className="py-0 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`${t("settings.rate_edit")} ${rate.name}`}
                              data-testid={`rate-edit-${rate.id}`}
                              onClick={() => startEdit(rate)}
                            >
                              <PencilIcon aria-hidden="true" size={14} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`${t("settings.rate_delete")} ${rate.name}`}
                              data-testid={`rate-delete-${rate.id}`}
                              disabled={saving}
                              onClick={() => onDeleteRate(rate.id)}
                            >
                              <Trash2Icon aria-hidden="true" size={14} />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ),
                  )}

                  {editing === NEW_RATE ? (
                    <RateEditRow
                      draft={draft}
                      t={t}
                      saving={saving}
                      error={errorText}
                      onPatch={patch}
                      onSave={() => onSaveRate(zone.id, null, draft)}
                      onCancel={cancel}
                    />
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};

const RateEditRow = ({
  draft,
  t,
  saving,
  error,
  onPatch,
  onSave,
  onCancel,
}: {
  readonly draft: RateDraft;
  readonly t: (key: string) => string;
  readonly saving: boolean;
  readonly error: string | null;
  readonly onPatch: (next: Partial<RateDraft>) => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
}): ReactNode => (
  <TableRow data-testid="rate-edit-row" className="py-2">
    <TableCell className="py-2">
      <Input
        aria-label={t("settings.rate_name")}
        data-testid="rate-name-input"
        value={draft.name}
        maxLength={100}
        className="h-11"
        onChange={(event) => onPatch({ name: event.target.value })}
      />
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </TableCell>
    <TableCell className="py-2">
      <Select
        value={draft.type}
        onValueChange={(value) => onPatch({ type: value as ShippingRateType })}
        items={Object.fromEntries(
          SHIPPING_RATE_TYPES.map((type) => [type, t(rateTypeLabelKey(type))]),
        )}
      >
        <SelectTrigger
          aria-label={t("settings.rate_type")}
          data-testid="rate-type-input"
          className="h-11 w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SHIPPING_RATE_TYPES.map((type) => (
            <SelectItem key={type} value={type}>
              {t(rateTypeLabelKey(type))}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </TableCell>
    <TableCell className="py-2">
      {draft.type === "flat" ? (
        <span className="block text-right font-mono text-xs text-fg-secondary">
          —
        </span>
      ) : (
        <div className="flex items-center gap-1">
          <Input
            aria-label={t("settings.rate_min")}
            data-testid="rate-min-input"
            type="number"
            inputMode="decimal"
            value={draft.minValue}
            className="h-11 w-24 text-right font-mono"
            onChange={(event) => onPatch({ minValue: event.target.value })}
          />
          <Input
            aria-label={t("settings.rate_max")}
            data-testid="rate-max-input"
            type="number"
            inputMode="decimal"
            value={draft.maxValue}
            className="h-11 w-24 text-right font-mono"
            onChange={(event) => onPatch({ maxValue: event.target.value })}
          />
        </div>
      )}
    </TableCell>
    <TableCell className="py-2 pr-4">
      <Input
        aria-label={t("settings.rate_price")}
        data-testid="rate-price-input"
        type="number"
        inputMode="decimal"
        value={draft.price}
        className="h-11 w-28 text-right font-mono"
        onChange={(event) => onPatch({ price: event.target.value })}
      />
    </TableCell>
    <TableCell className="py-2 text-right">
      <div className="flex items-center justify-end gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("settings.rate_save")}
          data-testid="rate-save"
          disabled={saving || error !== null}
          onClick={onSave}
        >
          <CheckIcon aria-hidden="true" size={14} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("settings.rate_cancel")}
          data-testid="rate-cancel"
          disabled={saving}
          onClick={onCancel}
        >
          <XIcon aria-hidden="true" size={14} />
        </Button>
      </div>
    </TableCell>
  </TableRow>
);
