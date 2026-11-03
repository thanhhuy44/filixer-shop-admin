import { Fragment } from "react";
import type { ReactNode } from "react";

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

import type { StockLocationOption } from "../../editor";
import type { VariantDraft, VariantErrors } from "../../editor-model";

/**
 * Variant matrix — TASK-2.4. 40px rows (h-10 + py-0), inline inputs for SKU,
 * price, compare-at, cost and barcode; SKU stays mono. Row-level validation
 * comes from `validateVariants` (empty SKU, negative money).
 *
 * Stock is **read-only**: the editor does not send `initialStock`, and a saved
 * variant has its stock moved only through the inventory ledger
 * (`inventory.adjust` with a reason). Rendering an editable box here was a field
 * that wrote nowhere — and on a reconcile-in-place update it would have invited
 * a silent stock reset.
 *
 * A server refusal about a row (`variantErrorFrom`) is drawn under that row, not
 * as a toast, so the operator can see which variant has to change.
 */

/**
 * The stock of a variant is not editable here — it moves through the inventory
 * ledger. This points at the screen that owns it, filtered to the SKU, so the
 * hint is an action rather than a dead sentence.
 *
 * A plain anchor, not a router `Link`: the matrix is a pure view rendered in
 * tests without a router, and this jump is a rare, deliberate context switch.
 */
const inventoryHref = (sku: string): string =>
  `/admin/inventory?q=${encodeURIComponent(sku)}`;

export interface VariantMatrixProps {
  readonly variants: readonly VariantDraft[];
  readonly errors: VariantErrors;
  readonly t: (key: string) => string;
  readonly onChange: (key: string, patch: Partial<VariantDraft>) => void;
  /**
   * Present only while **creating** a product: stock can be typed in because the
   * server applies it through the ledger on insert. Editing an existing variant
   * must not offer it — the ledger owns the number.
   */
  readonly stockLocation?: {
    readonly locations: readonly StockLocationOption[];
    readonly locationId: string;
    readonly onLocationChange: (locationId: string) => void;
  };
}

const FIELDS = [
  ["sku", "products.variant_sku", "text"],
  ["price", "products.variant_price", "number"],
  ["compareAtPrice", "products.variant_compare_at", "number"],
  ["cost", "products.variant_cost", "number"],
  ["barcode", "products.variant_barcode", "text"],
  ["inventory", "products.variant_inventory", "number"],
] as const;

export const VariantMatrix = ({
  variants,
  errors,
  t,
  stockLocation,
  onChange,
}: VariantMatrixProps): ReactNode => {
  if (variants.length === 0) {
    return (
      <p
        data-testid="variant-matrix-empty"
        className="text-sm text-fg-secondary"
      >
        {t("products.variants_empty")}
      </p>
    );
  }

  return (
    <>
      {stockLocation ? (
        <div
          data-testid="stock-location-picker"
          className="mb-2 flex flex-col gap-1"
        >
          <label htmlFor="stock-location" className="text-xs text-fg-secondary">
            {t("products.stock_location")}
          </label>
          <Select
            value={stockLocation.locationId}
            onValueChange={(value) =>
              stockLocation.onLocationChange(value ?? "")
            }
            items={Object.fromEntries(
              stockLocation.locations.map((location) => [
                location.id,
                location.name,
              ]),
            )}
          >
            <SelectTrigger
              id="stock-location"
              data-testid="stock-location"
              className="h-11 w-full max-w-sm"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {stockLocation.locations.map((location) => (
                <SelectItem key={location.id} value={location.id}>
                  {location.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs text-fg-secondary">
            {t("products.stock_location_hint")}
          </span>
        </div>
      ) : null}

      <Table data-testid="variant-matrix">
        <TableHeader>
          <TableRow className="h-10">
            <TableHead className="h-10 py-0">
              {t("products.variant_row")}
            </TableHead>
            {FIELDS.map(([field, labelKey]) => (
              <TableHead key={field} className="h-10 py-0">
                {t(labelKey)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {variants.map((variant, index) => {
            const rowErrors = errors[variant.key] ?? {};

            return (
              <Fragment key={variant.key}>
                <TableRow className="h-10">
                  <TableCell className="h-10 py-0 font-mono text-xs text-fg-secondary">
                    {variant.key}
                  </TableCell>
                  {FIELDS.map(([field, labelKey, type]) => {
                    if (field === "inventory") {
                      if (stockLocation) {
                        return (
                          <TableCell key={field} className="h-10 py-0">
                            <Input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              value={variant.inventory}
                              onChange={(event) =>
                                onChange(variant.key, {
                                  inventory: event.target.value,
                                })
                              }
                              aria-label={`${t(labelKey)} ${index + 1}`}
                              className="h-7 font-mono"
                            />
                          </TableCell>
                        );
                      }

                      return (
                        <TableCell key={field} className="h-10 py-0">
                          <a
                            data-testid="variant-inventory"
                            href={inventoryHref(variant.sku)}
                            title={t("products.variant_inventory_hint")}
                            className="text-xs text-fg-secondary underline decoration-dotted underline-offset-2 hover:text-foreground"
                          >
                            {t("products.variant_inventory_readonly")}
                          </a>
                        </TableCell>
                      );
                    }

                    const error =
                      field === "sku" ? rowErrors.sku : rowErrors.price;

                    return (
                      <TableCell key={field} className="h-10 py-0">
                        <Input
                          type={type}
                          inputMode={type === "number" ? "decimal" : undefined}
                          value={variant[field]}
                          onChange={(event) =>
                            onChange(variant.key, {
                              [field]: event.target.value,
                            })
                          }
                          aria-label={`${t(labelKey)} ${index + 1}`}
                          aria-invalid={Boolean(error)}
                          className={`h-7 ${field === "sku" ? "font-mono" : ""}`}
                        />
                        {field === "sku" && rowErrors.sku ? (
                          <span className="sr-only" role="alert">
                            {t(rowErrors.sku)}
                          </span>
                        ) : null}
                        {field === "price" && rowErrors.price ? (
                          <span className="sr-only" role="alert">
                            {t(rowErrors.price)}
                          </span>
                        ) : null}
                      </TableCell>
                    );
                  })}
                </TableRow>

                {rowErrors.row ? (
                  <TableRow data-testid="variant-row-error">
                    <TableCell
                      colSpan={FIELDS.length + 1}
                      className="border-0 py-1 text-xs text-destructive"
                    >
                      {t(rowErrors.row)}
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </>
  );
};
