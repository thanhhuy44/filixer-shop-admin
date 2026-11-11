/**
 * "Is this image still used?" — the safety net in front of `media.deleteObject`
 * (M1, 2026-11-11).
 *
 * Images are plain URL strings in the database, so there is no media table to
 * ask. The four columns that can hold a media URL are checked instead:
 *   1. `product_media.url`
 *   2. `collections.image_url`
 *   3. `campaign_banners.desktop_image_url`
 *   4. `campaign_banners.mobile_image_url`
 *
 * `products.image` does not exist — the `image` column at `schema.ts:~187`
 * belongs to better-auth's `user` table (verified by BA + Chief).
 *
 * The queries are injected (`MediaReferenceQueries`) so the aggregation can be
 * unit-tested without a database, exactly like the storage helpers. A query
 * failure propagates: refusing to delete is always the safe side.
 */
import { eq, or } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  campaignBanners,
  collections,
  productMedia,
  products,
} from "@/db/schema.ts";

export type MediaReferenceType = "product" | "collection" | "banner";

export type MediaReferenceTable =
  "product_media" | "collections" | "campaign_banners";

export interface MediaReference {
  /** Entity kind the image is attached to. */
  readonly type: MediaReferenceType;
  /** Physical table, so a support request can be traced straight to a row. */
  readonly table: MediaReferenceTable;
  /** Column that holds the URL; a banner can use the same image twice. */
  readonly field: string;
  /** Id of the owning record (product, collection or banner). */
  readonly id: string;
  /** Human-readable name shown in the 409 message. */
  readonly label: string;
}

export interface MediaReferenceQueries {
  readonly productMedia: (url: string) => Promise<MediaReference[]>;
  readonly collections: (url: string) => Promise<MediaReference[]>;
  readonly banners: (url: string) => Promise<MediaReference[]>;
}

const labelOrFallback = (
  title: string | null | undefined,
  fallback: string,
): string => {
  const trimmed = title?.trim();

  return trimmed && trimmed.length > 0 ? trimmed : fallback;
};

export const drizzleMediaReferenceQueries: MediaReferenceQueries = {
  productMedia: async (url) => {
    const rows = await db
      .select({
        productId: productMedia.productId,
        title: products.title,
      })
      .from(productMedia)
      .innerJoin(products, eq(productMedia.productId, products.id))
      .where(eq(productMedia.url, url));

    return rows.map((row) => ({
      type: "product" as const,
      table: "product_media" as const,
      field: "url",
      id: row.productId,
      label: labelOrFallback(row.title, row.productId),
    }));
  },
  collections: async (url) => {
    const rows = await db
      .select({
        id: collections.id,
        title: collections.title,
        slug: collections.slug,
      })
      .from(collections)
      .where(eq(collections.imageUrl, url));

    return rows.map((row) => ({
      type: "collection" as const,
      table: "collections" as const,
      field: "image_url",
      id: row.id,
      label: labelOrFallback(row.title, row.slug),
    }));
  },
  banners: async (url) => {
    const rows = await db
      .select({
        id: campaignBanners.id,
        title: campaignBanners.title,
        desktopImageUrl: campaignBanners.desktopImageUrl,
        mobileImageUrl: campaignBanners.mobileImageUrl,
      })
      .from(campaignBanners)
      .where(
        or(
          eq(campaignBanners.desktopImageUrl, url),
          eq(campaignBanners.mobileImageUrl, url),
        ),
      );

    return rows.reduce<MediaReference[]>((refs, row) => {
      if (row.desktopImageUrl === url) {
        refs.push({
          type: "banner",
          table: "campaign_banners",
          field: "desktop_image_url",
          id: row.id,
          label: labelOrFallback(row.title, row.id),
        });
      }

      if (row.mobileImageUrl === url) {
        refs.push({
          type: "banner",
          table: "campaign_banners",
          field: "mobile_image_url",
          id: row.id,
          label: labelOrFallback(row.title, row.id),
        });
      }

      return refs;
    }, []);
  },
};

/**
 * Deduplicates one or more reference lists by `table:field:id`, keeping the
 * first-seen order. A delete checks more than one spelling of the same URL
 * (canonical + raw), so the merged result must not list a record twice.
 */
export const mergeMediaReferences = (
  groups: ReadonlyArray<readonly MediaReference[]>,
): MediaReference[] => {
  const seen = new Set<string>();
  const references: MediaReference[] = [];

  for (const group of groups) {
    for (const reference of group) {
      const dedupeKey = `${reference.table}:${reference.field}:${reference.id}`;

      if (seen.has(dedupeKey)) continue;

      seen.add(dedupeKey);
      references.push(reference);
    }
  }

  return references;
};

/**
 * Returns every place that still points at `url`; an empty array means the
 * object is safe to delete. Deduplicated by `table:field:id` so a gallery that
 * stores the same URL twice reports the product once.
 */
export const collectMediaReferences = async (
  url: string,
  queries: MediaReferenceQueries = drizzleMediaReferenceQueries,
): Promise<MediaReference[]> => {
  const groups = await Promise.all([
    queries.productMedia(url),
    queries.collections(url),
    queries.banners(url),
  ]);

  return mergeMediaReferences(groups);
};

/** Bounded message text for the 409 body; the full list stays in `data.usage`. */
export const describeMediaUsage = (
  references: readonly MediaReference[],
): string => {
  const first = references.slice(0, 3).map((reference) => {
    return `${reference.type} "${reference.label}" (${reference.field})`;
  });

  const rest = references.length - first.length;

  return rest > 0 ? `${first.join(", ")} and ${rest} more` : first.join(", ");
};
