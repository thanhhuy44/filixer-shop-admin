/**
 * Product editor domain model (TASK-2.4) — pure data + pure functions.
 *
 * The editor is a form over these drafts; nothing here touches the oRPC client
 * or the router, so the cartesian-variant rules can be unit tested directly.
 */

export const MAX_VARIANTS = 100;

/** Browser-side pre-upload limits (spec §5): WebP, max 2000px, 85% quality. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 2000;
export const WEBP_QUALITY = 0.85;
export const ACCEPTED_IMAGE_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export interface OptionDraft {
  readonly id: string;
  readonly name: string;
  readonly values: readonly string[];
}

export interface VariantDraft {
  /** Stable key for React + for preserving values across matrix rebuilds. */
  readonly key: string;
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

/** Sparse map: keys that are absent have no errors (`undefined` is real here). */
export type VariantErrors = Readonly<
  Record<string, { readonly sku?: string; readonly price?: string } | undefined>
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

/**
 * Target dimensions for the client-side downscale, keeping the aspect ratio.
 * Pure so it can be tested without a canvas.
 */
export const planCompression = (
  width: number,
  height: number,
): { width: number; height: number; scale: number } => {
  const longest = Math.max(width, height);

  if (longest <= MAX_IMAGE_DIMENSION) {
    return { width, height, scale: 1 };
  }

  const scale = MAX_IMAGE_DIMENSION / longest;

  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    scale,
  };
};

export const isAcceptedImage = (type: string, size: number): boolean =>
  ACCEPTED_IMAGE_TYPES.includes(type) && size <= MAX_UPLOAD_BYTES;
