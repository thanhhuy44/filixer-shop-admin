import type {
  CreateProductInput,
  ProductListItem,
  ProductVariantInput,
} from "@/orpc/schema/product";

import type { EditorDraft } from "./components/form/editor";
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
): CreateProductInput => {
  const optionNames = draft.options.map((option) => option.name);

  const variants: ProductVariantInput[] = draft.variants.map((variant) => {
    const values = variant.key.split(" / ");
    const optionValues: Record<string, string> = {};

    optionNames.forEach((name, index) => {
      if (values[index]) optionValues[name] = values[index];
    });

    return {
      title: variant.key,
      sku: variant.sku.trim(),
      barcode: variant.barcode.trim() === "" ? null : variant.barcode.trim(),
      price: numberOrZero(variant.price),
      compareAtPrice: numberOrNull(variant.compareAtPrice),
      costPrice: numberOrNull(variant.cost),
      weight: null,
      optionValues,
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
