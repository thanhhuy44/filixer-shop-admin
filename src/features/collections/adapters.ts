import type { CollectionListItem } from "@/orpc/schema/collection";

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
