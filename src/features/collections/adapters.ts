import type {
  CollectionDetail,
  CollectionListItem,
} from "@/orpc/schema/collection";

import type { CollectionDraft, RuleDraft } from "./editor-model";
import type { Collection } from "./model";

/**
 * Map the collection procedures' output into the UI models.
 *
 * `import type` only: `src/orpc/schema/collection.ts` imports zod, which the
 * client already ships, but the adapter itself must stay a pure function so it
 * can be unit tested without the schema's runtime.
 */

export const toCollectionRows = (
  items: readonly CollectionListItem[],
): readonly Collection[] =>
  items.map((item) => ({
    id: item.id,
    title: item.title,
    slug: item.slug,
    type: item.type,
    isPublished: item.isPublished,
    productCount: item.productCount,
    imageUrl: item.imageUrl ?? null,
    updatedAt: item.updatedAt,
  }));

export interface DetailDraft {
  readonly draft: CollectionDraft;
  readonly rules: readonly RuleDraft[];
}

/**
 * `CollectionDetail` -> editor draft. Rules are passed separately because the
 * editor owns their client-side ids; the draft keeps the product ids so a
 * manual collection round-trips its selection.
 */
export const toDetailDraft = (
  detail: CollectionDetail,
): Omit<CollectionDraft, "rules"> & {
  readonly rules: readonly {
    readonly column: RuleDraft["column"];
    readonly relation: RuleDraft["relation"];
    readonly condition: string;
  }[];
} => ({
  title: detail.title,
  slug: detail.slug,
  slugTouched: true,
  description: detail.description ?? "",
  type: detail.type,
  rulesMatchPolicy: detail.rulesMatchPolicy,
  rules: detail.rules.map((rule) => ({
    column: rule.column,
    relation: rule.relation,
    condition: rule.condition,
  })),
  productIds: detail.products.items.map((product) => product.id),
  isPublished: detail.isPublished,
  imageUrl: detail.imageUrl ?? "",
});
