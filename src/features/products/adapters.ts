import type {
  CreateProductInput,
  ProductDetail,
  ProductListItem,
  ProductVariantInput,
  UpdateProductInput,
} from "@/orpc/schema/product";

import type { EditorDraft } from "./editor";
import { formatOptionValues } from "./editor-model";
import type { VariantDraft } from "./editor-model";
import type { Product } from "./model";
import { normalizeTags } from "./model";

/**
 * Boundary between the oRPC contract (TASK-2.2) and the feature UI.
 *
 * Type-only imports on purpose: `src/orpc/schema/product.ts` pulls
 * `MAX_VARIANTS_PER_PRODUCT` from `src/db/schema.ts`, which must never reach the
 * browser bundle. `import type` is erased at build time, so nothing of drizzle
 * or pg ships to the client (verified with the `.output/public` grep).
 */

/** Query rows → the list's row model (1:1, kept explicit so drift is visible). */
export const toProductRows = (
  items: readonly ProductListItem[],
): readonly Product[] =>
  items.map((item) => ({
    id: item.id,
    title: item.title,
    sku: item.sku,
    status: item.status,
    inventory: item.inventory,
    priceMin: item.priceMin,
    priceMax: item.priceMax,
    category: item.category,
    updatedAt: item.updatedAt,
    thumbnailUrl: item.thumbnailUrl ?? undefined,
  }));

const numberOrNull = (value: string): number | null => {
  const parsed = Number(value.trim());

  return value.trim() === "" || Number.isNaN(parsed) ? null : parsed;
};

const numberOrZero = (value: string): number => numberOrNull(value) ?? 0;

/**
 * Editor draft → `createProduct` input. Options are positional; each variant
 * carries its option values keyed by option name, which is what the procedure
 * expects for the variant/option join.
 */
export const toCreateProductInput = (
  draft: EditorDraft,
  /**
   * Warehouse the initial stock goes into. Empty means "send none": the server
   * must not guess a location, and a product with no stock yet is valid.
   */
  stockLocationId = "",
): CreateProductInput => {
  const optionNames = draft.options.map((option) => option.name);

  const variants: ProductVariantInput[] = draft.variants.map((variant) => {
    const values = variant.key.split(" / ");
    const optionValues: Record<string, string> = {};

    optionNames.forEach((name, index) => {
      if (values[index]) optionValues[name] = values[index];
    });

    const parsed = Number.parseInt(variant.inventory, 10);
    const available = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;

    return {
      title: variant.key,
      sku: variant.sku.trim(),
      barcode: variant.barcode.trim() === "" ? null : variant.barcode.trim(),
      price: numberOrZero(variant.price),
      compareAtPrice: numberOrNull(variant.compareAtPrice),
      costPrice: numberOrNull(variant.cost),
      weight: null,
      optionValues,
      // Every row gets an entry when a warehouse is selected, **including
      // zero**: `inventory.list` inner-joins `inventory_levels`, so a variant with
      // no level row never appears on the inventory screen and the operator could
      // not find it to add stock. The server writes a level-0 row with no ledger
      // entry for a zero, which is exactly what we want here.
      ...(stockLocationId === ""
        ? {}
        : { initialStock: [{ locationId: stockLocationId, available }] }),
    };
  });

  return {
    title: draft.title.trim(),
    slug: draft.handle.trim() === "" ? undefined : draft.handle.trim(),
    tags: normalizeTags(draft.tags),
    description: draft.description.trim() === "" ? null : draft.description,
    vendor: draft.vendor.trim() === "" ? null : draft.vendor.trim(),
    productType:
      draft.productType.trim() === "" ? null : draft.productType.trim(),
    status: draft.status,
    options: draft.options.map((option, index) => ({
      name: option.name.trim(),
      position: index,
      values: [...option.values],
    })),
    variants,
    media: draft.images.map((image, index) => ({
      url: image.url,
      altText: null,
      position: index,
      mediaType: "image" as const,
      variantId: null,
    })),
  };
};

/**
 * `getProduct` row → the editor's draft. The editor is the same component the
 * create route uses, so the mapping has to be lossless in the fields it shows:
 * options keep their order (the variant matrix rebuilds from it) and every
 * variant key must match the " / "-joined option values the matrix produces,
 * otherwise editing a product would silently regenerate its variants.
 */
export const toEditorDraft = (
  product: ProductDetail,
): Partial<EditorDraft> => ({
  title: product.title,
  handle: product.slug,
  // The slug came from the server, so a later title edit must not rewrite it.
  handleTouched: true,
  description: product.description ?? "",
  status: product.status,
  productType: product.productType ?? "",
  vendor: product.vendor ?? "",
  tags: product.tags.join(", "),
  baseSku: product.variants[0]?.sku ?? "",
  options: product.options
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((option) => {
      const values = option.values
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((value) => value.value);

      return {
        id: option.id,
        name: option.name,
        valuesRaw: formatOptionValues(values),
        values,
      };
    }),
  variants: product.variants.map((variant) => ({
    key: variant.title,
    // Kept so `toUpdateProductInput` can reconcile in place instead of
    // replacing every row (see `VariantDraft.id`).
    id: variant.id,
    sku: variant.sku,
    price: String(variant.price),
    compareAtPrice:
      variant.compareAtPrice === null || variant.compareAtPrice === undefined
        ? ""
        : String(variant.compareAtPrice),
    cost:
      variant.costPrice === null || variant.costPrice === undefined
        ? ""
        : String(variant.costPrice),
    barcode: variant.barcode ?? "",
    inventory: "",
  })),
  images: product.media
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((media, index) => ({
      id: media.id,
      url: media.url,
      primary: index === 0,
    })),
});

/**
 * Editor draft → `updateProduct` input: the create payload plus the product id
 * **and** each variant's own id.
 *
 * `create` must not send variant ids (there is nothing to reference yet), so the
 * ids are attached here rather than in `toCreateProductInput`. Matching is by
 * `key` — the " / "-joined option values — not by array position, because the
 * matrix rebuild can reorder rows.
 */
export const toUpdateProductInput = (
  draft: EditorDraft,
  id: string,
): UpdateProductInput => {
  const base = toCreateProductInput(draft);
  const idByKey = new Map(
    draft.variants
      .filter((variant): variant is VariantDraft & { id: string } =>
        Boolean(variant.id),
      )
      .map((variant) => [variant.key, variant.id]),
  );

  return {
    ...base,
    id,
    variants: base.variants.map((variant) => {
      const variantId = idByKey.get(variant.title);

      return variantId ? { ...variant, id: variantId } : variant;
    }),
  };
};
