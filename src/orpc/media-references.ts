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
import { eq } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  campaignBanners,
  collections,
  productMedia,
  products,
} from "@/db/schema.ts";
import { mediaKeyFromStoredUrl } from "@/orpc/media-storage.ts";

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

export interface MediaReferenceLookup {
  /** Exact URL spellings to match: canonical plus whatever the client sent. */
  readonly urls: readonly string[];
  /**
   * Key parsed from the delete URL. Matches rows whose stored URL uses another
   * base (legacy endpoint, CDN, proxy) but the same object key.
   */
  readonly key: string;
}

export interface MediaReferenceQueries {
  readonly productMedia: (
    lookup: MediaReferenceLookup,
  ) => Promise<MediaReference[]>;
  readonly collections: (
    lookup: MediaReferenceLookup,
  ) => Promise<MediaReference[]>;
  readonly banners: (lookup: MediaReferenceLookup) => Promise<MediaReference[]>;
}

/**
 * The DB row matches when it stores one of the exact spellings, or when its
 * stored URL (whatever its base) parses to the same key.
 */
const matchesLookup = (
  storedUrl: string | null,
  lookup: MediaReferenceLookup,
): boolean => {
  if (!storedUrl) return false;

  if (lookup.urls.includes(storedUrl)) return true;

  return mediaKeyFromStoredUrl(storedUrl) === lookup.key;
};

const labelOrFallback = (
  title: string | null | undefined,
  fallback: string,
): string => {
  const trimmed = title?.trim();

  return trimmed && trimmed.length > 0 ? trimmed : fallback;
};

export type MediaReferenceDatabase = Omit<typeof db, "$client">;

/**
 * Builds the queries against a given Drizzle database. Production passes the
 * app `db`; the DB test passes a scratch-database client, because `db` is bound
 * to `DATABASE_URL` and must never be pointed at `shop_admin`.
 *
 * No SQL prefilter on purpose: a `LIKE %key%` is NOT a superset of the rows
 * whose URL parses to that key — a stored `...cover%2Ewebp` or `products%2F...`
 * contains no plain key, so the prefilter would drop the row before the JS
 * matcher could see it and the delete would go through (QC major on #192).
 * Fetching the three URL columns and filtering in JS is the only provably safe
 * order. Cost: one sequential scan per delete; the media columns are small and
 * this is a rare admin action — revisit with a generated `media_key` column +
 * index when they grow.
 */
export const createDrizzleMediaReferenceQueries = (
  database: MediaReferenceDatabase,
): MediaReferenceQueries => ({
  productMedia: async (lookup) => {
    const rows = await database
      .select({
        productId: productMedia.productId,
        url: productMedia.url,
        title: products.title,
      })
      .from(productMedia)
      .innerJoin(products, eq(productMedia.productId, products.id));

    return rows
      .filter((row) => matchesLookup(row.url, lookup))
      .map((row) => ({
        type: "product" as const,
        table: "product_media" as const,
        field: "url",
        id: row.productId,
        label: labelOrFallback(row.title, row.productId),
      }));
  },
  collections: async (lookup) => {
    const rows = await database
      .select({
        id: collections.id,
        imageUrl: collections.imageUrl,
        title: collections.title,
        slug: collections.slug,
      })
      .from(collections);

    return rows
      .filter((row) => matchesLookup(row.imageUrl, lookup))
      .map((row) => ({
        type: "collection" as const,
        table: "collections" as const,
        field: "image_url",
        id: row.id,
        label: labelOrFallback(row.title, row.slug),
      }));
  },
  banners: async (lookup) => {
    const rows = await database
      .select({
        id: campaignBanners.id,
        title: campaignBanners.title,
        desktopImageUrl: campaignBanners.desktopImageUrl,
        mobileImageUrl: campaignBanners.mobileImageUrl,
      })
      .from(campaignBanners);

    return rows.reduce<MediaReference[]>((refs, row) => {
      if (matchesLookup(row.desktopImageUrl, lookup)) {
        refs.push({
          type: "banner",
          table: "campaign_banners",
          field: "desktop_image_url",
          id: row.id,
          label: labelOrFallback(row.title, row.id),
        });
      }

      if (matchesLookup(row.mobileImageUrl, lookup)) {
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
});

export const drizzleMediaReferenceQueries =
  createDrizzleMediaReferenceQueries(db);

/**
 * The whole reference set, for the orphan sweep (TASK-15.2c).
 *
 * The sweep asks "what is *not* referenced" once for the whole bucket, so the
 * per-lookup queries above would mean one sequential scan per object. This reads
 * the four URL columns in one pass and returns the stored spellings untouched:
 * `media-sweep.ts` parses them with `mediaKeyFromStoredUrl`, the same function
 * the 409 guard uses, so the sweep cannot consider referenced what the delete
 * path considers in use.
 */
export const createDrizzleReferencedUrlLoader =
  (database: MediaReferenceDatabase) => async (): Promise<string[]> => {
    const [productRows, collectionRows, bannerRows] = await Promise.all([
      database.select({ url: productMedia.url }).from(productMedia),
      database.select({ url: collections.imageUrl }).from(collections),
      database
        .select({
          desktop: campaignBanners.desktopImageUrl,
          mobile: campaignBanners.mobileImageUrl,
        })
        .from(campaignBanners),
    ]);

    return [
      ...productRows.map((row) => row.url),
      ...collectionRows.map((row) => row.url),
      ...bannerRows.flatMap((row) => [row.desktop, row.mobile]),
    ].filter((url): url is string => Boolean(url));
  };

export const loadReferencedMediaUrls = createDrizzleReferencedUrlLoader(db);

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
 * Returns every place that still points at the object identified by `lookup`;
 * an empty array means it is safe to delete. Deduplicated by `table:field:id`
 * so a gallery that stores the same URL twice reports the product once.
 */
export const collectMediaReferences = async (
  lookup: MediaReferenceLookup,
  queries: MediaReferenceQueries = drizzleMediaReferenceQueries,
): Promise<MediaReference[]> => {
  const groups = await Promise.all([
    queries.productMedia(lookup),
    queries.collections(lookup),
    queries.banners(lookup),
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
