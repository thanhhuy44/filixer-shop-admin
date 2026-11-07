/**
 * Product editor domain model (TASK-2.4) — pure data + pure functions.
 *
 * The editor is a form over these drafts; nothing here touches the oRPC client
 * or the router, so the cartesian-variant rules can be unit tested directly.
 */
import type { MediaItem } from "@/components/media/media-uploader";

export const MAX_VARIANTS = 100;

export interface OptionDraft {
  readonly id: string;
  readonly name: string;
  /**
   * Exactly what the operator has typed in the values field.
   *
   * The input is bound to this string, **not** to `values`. Parsing on every
   * keystroke ate the separator as it was typed — "S," became `["S"]` and
   * rendered back as "S" — so a field whose placeholder advertises "S, M, L"
   * could not accept a comma at all (BUG-3).
   */
  readonly valuesRaw: string;
  /** Parsed form, derived from `valuesRaw`; only this feeds the variant matrix. */
  readonly values: readonly string[];
}

/**
 * `"S, M, L"` → `["S", "M", "L"]`.
 *
 * Trimmed, blanks dropped, duplicates removed (first occurrence wins) — dedupe
 * happens here rather than only on blur so `"S, S"` cannot generate two
 * identical variant rows while the operator is still typing.
 */
export const parseOptionValues = (raw: string): string[] => {
  const seen = new Set<string>();
  const values: string[] = [];

  for (const part of raw.split(",")) {
    const value = part.trim();

    if (value === "" || seen.has(value)) continue;

    seen.add(value);
    values.push(value);
  }

  return values;
};

/** The normalised text written back into the field on blur. */
export const formatOptionValues = (values: readonly string[]): string =>
  values.join(", ");

export interface VariantDraft {
  /** Stable key for React + for preserving values across matrix rebuilds. */
  readonly key: string;
  /**
   * `product_variants.id` once the variant exists on the server.
   *
   * The update payload carries this so `products.update` can reconcile **in
   * place**. Without it every save read as "delete every variant, insert new
   * ones": `order_items.variant_id` is `ON DELETE RESTRICT`, so a product that
   * had ever been sold failed with a 500, and an unsold product silently lost
   * its `inventory_levels` and ledger rows through `ON DELETE CASCADE`.
   */
  readonly id?: string;
  readonly sku: string;
  readonly price: string;
  readonly compareAtPrice: string;
  readonly cost: string;
  readonly barcode: string;
  readonly inventory: string;
}

export interface VariantMatrixResult {
  readonly variants: readonly VariantDraft[];
  readonly capped: boolean;
  readonly total: number;
}

export const slugify = (title: string): string =>
  title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** `[BASE_SKU]-S-RED`, keeping the SKU uppercase and hyphen-free values. */
export const skuFor = (baseSku: string, values: readonly string[]): string =>
  [baseSku, ...values]
    .map((part) =>
      part
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/gi, "d")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, ""),
    )
    .filter(Boolean)
    .join("-");

export const keyFor = (values: readonly string[]): string =>
  values.join(" / ").toLowerCase();

/** Cartesian product of the option values; options without values are ignored. */
export const combinations = (
  options: readonly OptionDraft[],
): readonly (readonly string[])[] => {
  const usable = options.filter((option) => option.values.length > 0);

  if (usable.length === 0) return [];

  return usable.reduce<readonly (readonly string[])[]>(
    (accumulator, option) =>
      accumulator.flatMap((prefix) =>
        option.values.map((value) => [...prefix, value]),
      ),
    [[]],
  );
};

/**
 * Rebuilds the matrix from the options while preserving anything the user
 * already typed for a combination that still exists. Capped at MAX_VARIANTS.
 */
export const buildVariantMatrix = (
  baseSku: string,
  options: readonly OptionDraft[],
  existing: readonly VariantDraft[] = [],
): VariantMatrixResult => {
  const all = combinations(options);
  const byKey = new Map(existing.map((variant) => [variant.key, variant]));

  const variants = all.slice(0, MAX_VARIANTS).map((values) => {
    const key = keyFor(values);
    const previous = byKey.get(key);

    // Reusing `previous` wholesale is what keeps the server id: the combination
    // still exists, so it is the same row, not a new one. A combination that
    // appears for the first time has no id and is therefore an insert — an id is
    // never borrowed from a different option combination.
    return (
      previous ?? {
        key,
        sku: skuFor(baseSku, values),
        price: "",
        compareAtPrice: "",
        cost: "",
        barcode: "",
        inventory: "0",
      }
    );
  });

  return { variants, capped: all.length > MAX_VARIANTS, total: all.length };
};

export const canAddVariant = (total: number): boolean => total < MAX_VARIANTS;

/**
 * Removing one tile from the gallery (Debt 32).
 *
 * `primary` is what the products list uses as the thumbnail, so a product that
 * still has images but lost its primary is contradictory data rather than a
 * preference: the first image left inherits it. Removing a tile that was not
 * primary changes nothing else, and removing the last one leaves the gallery
 * empty with no primary at all — a valid state, not a gap to fill.
 */
export const removeImage = (
  images: readonly MediaItem[],
  id: string,
): readonly MediaItem[] => {
  const remaining = images.filter((item) => item.id !== id);

  if (remaining.length === 0 || remaining.some((item) => item.primary)) {
    return remaining;
  }

  return remaining.map((item, index) =>
    index === 0 ? { ...item, primary: true } : item,
  );
};

/**
 * Server refusal about one variant → the row it belongs to.
 *
 * `products.update` answers 422 when an id belongs to another product, is
 * duplicated, or is unknown, and 409 when a variant it was asked to drop has
 * orders or inventory history. Without this the operator sees a generic failure
 * and cannot tell which row is the problem — the hotfix would be green at the
 * API and still useless in the UI.
 *
 * Returns `null` for anything that is not a variant-scoped refusal, so the
 * caller can fall back to the generic message.
 */
export const VARIANT_ERROR_KEYS: Record<string, string> = {
  variant_not_in_product: "products.variant_error_not_in_product",
  duplicate_variant_id: "products.variant_error_duplicate_id",
  unknown_variant_id: "products.variant_error_unknown_id",
  variant_has_orders: "products.variant_error_has_orders",
  variant_has_inventory: "products.variant_error_has_inventory",
};

export interface VariantErrorTarget {
  /** `VariantDraft.key` of the row to decorate; `null` when only the id is known. */
  readonly key: string | null;
  readonly messageKey: string;
}

export const variantErrorFrom = (
  error: unknown,
  variants: readonly VariantDraft[],
): VariantErrorTarget | null => {
  if (typeof error !== "object" || error === null || !("data" in error)) {
    return null;
  }

  const data = (
    error as {
      data?: { reason?: unknown; variantId?: unknown };
    }
  ).data;
  const reason = typeof data?.reason === "string" ? data.reason : null;
  const messageKey = reason === null ? undefined : VARIANT_ERROR_KEYS[reason];

  if (!messageKey) return null;

  const variantId = typeof data?.variantId === "string" ? data.variantId : null;
  const match =
    variantId === null
      ? undefined
      : variants.find((variant) => variant.id === variantId);

  return { key: match?.key ?? null, messageKey };
};

/**
 * Sparse map: keys that are absent have no errors (`undefined` is real here).
 * `row` carries a **server** refusal (409/422) for that specific variant, so the
 * message lands on the row it belongs to instead of a toast.
 */
export type VariantErrors = Readonly<
  Record<
    string,
    | { readonly sku?: string; readonly price?: string; readonly row?: string }
    | undefined
  >
>;

const isNegative = (value: string): boolean =>
  value.trim() !== "" && Number(value) < 0;

/** Per-row validation: no empty SKU, no negative money values. */
export const validateVariants = (
  variants: readonly VariantDraft[],
): VariantErrors => {
  const errors: Record<string, { sku?: string; price?: string }> = {};

  for (const variant of variants) {
    const row: { sku?: string; price?: string } = {};

    if (variant.sku.trim() === "") row.sku = "products.error_sku_required";
    if (
      isNegative(variant.price) ||
      isNegative(variant.compareAtPrice) ||
      isNegative(variant.cost)
    ) {
      row.price = "products.error_price_negative";
    }

    if (Object.keys(row).length > 0) errors[variant.key] = row;
  }

  return errors;
};
