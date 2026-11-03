import { implement, ORPCError } from "@orpc/server";
import { and, asc, count, desc, eq, ilike, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  collectionProducts,
  collections,
  productMedia,
  productOptions,
  productOptionValues,
  products,
  productVariants,
} from "@/db/schema.ts";
import { storefrontContract } from "@/orpc/contract/storefront.ts";
import type { ORPCContext } from "@/orpc/procedure.ts";
import { storefrontMiddleware } from "@/orpc/procedure.ts";
import { buildSmartCollectionWhereClause } from "@/orpc/router/collections.ts";

/**
 * Removes Vietnamese diacritics and trims/lowercases option name for robust color matching.
 */
export const normalizeOptionName = (name: string): string => {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .trim()
    .toLowerCase();
};

/**
 * Detects whether an option represents a visual color swatch:
 * Matches "màu", "mau", "color", or "colour" after normalization.
 */
export const isColorOption = (name: string): boolean => {
  const normalized = normalizeOptionName(name);
  return (
    /(mau|color|colour)/i.test(normalized) ||
    /(màu|mau|color|colour)/i.test(name.trim())
  );
};

/**
 * Extracts visual swatch values from product options.
 * Rule: selects option matching isColorOption; if multiple match, takes lowest position; fallback [].
 */
export const extractProductColors = (
  options: Array<{
    name: string;
    position: number;
    values: Array<{ value: string; position: number }>;
  }>,
): string[] => {
  const colorOptions = options.filter((opt) => isColorOption(opt.name));
  if (colorOptions.length === 0) {
    return [];
  }

  // Sort by position ASC to pick the primary color option
  colorOptions.sort((a, b) => a.position - b.position);
  const primaryOption = colorOptions[0];

  // Values sorted by position ASC
  const sortedValues = [...primaryOption.values].sort(
    (a, b) => a.position - b.position,
  );

  return sortedValues.map((v) => v.value);
};

/**
 * Resolves option values dictionary for a variant.
 * Maps actual option names from DB to values.
 */
export const resolveVariantOptionValues = (
  variantTitle: string,
  options: Array<{
    name: string;
    position: number;
    values: Array<{ value: string; position: number }>;
  }>,
): Record<string, string> => {
  if (options.length === 0 || variantTitle === "Default Title") {
    return {};
  }

  const sortedOptions = [...options].sort((a, b) => a.position - b.position);
  const parts = variantTitle.split(" / ").map((p) => p.trim());
  const result: Record<string, string> = {};

  if (parts.length === sortedOptions.length) {
    sortedOptions.forEach((opt, idx) => {
      const part = parts[idx];
      if (part) {
        result[opt.name] = part;
      }
    });
    return result;
  }

  if (sortedOptions.length === 1 && parts.length === 1) {
    const singleOpt = sortedOptions[0];
    const part = parts[0];
    if (part) {
      result[singleOpt.name] = part;
    }
    return result;
  }

  for (const opt of sortedOptions) {
    const matchedVal = opt.values.find((v) =>
      parts.some((p) => p.toLowerCase() === v.value.toLowerCase()),
    );
    if (matchedVal) {
      result[opt.name] = matchedVal.value;
    }
  }

  return result;
};

const impl = implement(storefrontContract)
  .$context<ORPCContext>()
  .use(storefrontMiddleware);

export const storefrontRouter = impl.router({
  catalog: {
    list: impl.catalog.list.handler(async ({ input }) => {
      const { page, limit, collection: collectionSlug, q, sort } = input;
      const offset = (page - 1) * limit;

      const conditions = [eq(products.status, "active")];

      let targetCollection: typeof collections.$inferSelect | null = null;

      if (collectionSlug && collectionSlug.trim()) {
        const found = await db.query.collections.findFirst({
          where: and(
            eq(collections.slug, collectionSlug.trim()),
            eq(collections.isPublished, true),
          ),
          with: {
            rules: true,
          },
        });

        if (!found) {
          return {
            items: [],
            total: 0,
            page,
            limit,
            totalPages: 1,
          };
        }

        targetCollection = found;

        if (found.type === "smart") {
          const smartWhere = buildSmartCollectionWhereClause(
            found.rules,
            found.rulesMatchPolicy,
          );
          conditions.push(smartWhere);
        } else {
          conditions.push(
            sql`EXISTS (
              SELECT 1 FROM ${collectionProducts}
              WHERE ${collectionProducts.collectionId} = ${found.id}
                AND ${collectionProducts.productId} = ${products.id}
            )`,
          );
        }
      }

      if (q && q.trim()) {
        const pattern = `%${q.trim()}%`;
        conditions.push(ilike(products.title, pattern));
      }

      const whereClause = and(...conditions);

      const totalResult = await db
        .select({ count: count() })
        .from(products)
        .where(whereClause);

      const total = Number(totalResult[0]?.count ?? 0);
      const totalPages = Math.ceil(total / limit) || 1;

      // Correlated subqueries for min/max prices
      const minPriceSql = sql`(SELECT min(${productVariants.price}) FROM ${productVariants} WHERE ${productVariants.productId} = ${products.id})`;
      const maxPriceSql = sql`(SELECT max(${productVariants.price}) FROM ${productVariants} WHERE ${productVariants.productId} = ${products.id})`;

      const orderByClause = [];
      if (sort === "price-asc") {
        orderByClause.push(asc(minPriceSql), desc(products.createdAt));
      } else if (sort === "price-desc") {
        orderByClause.push(desc(maxPriceSql), desc(products.createdAt));
      } else {
        // "newest"
        if (targetCollection?.type === "manual") {
          const manualPosSql = sql`(SELECT ${collectionProducts.position} FROM ${collectionProducts} WHERE ${collectionProducts.collectionId} = ${targetCollection.id} AND ${collectionProducts.productId} = ${products.id})`;
          orderByClause.push(asc(manualPosSql), desc(products.createdAt));
        } else {
          orderByClause.push(desc(products.createdAt));
        }
      }

      const productRecords = await db.query.products.findMany({
        where: whereClause,
        limit,
        offset,
        orderBy: orderByClause,
        with: {
          variants: {
            with: {
              inventoryLevels: true,
            },
          },
          options: {
            with: {
              values: {
                orderBy: [asc(productOptionValues.position)],
              },
            },
            orderBy: [asc(productOptions.position)],
          },
          media: {
            orderBy: [asc(productMedia.position), asc(productMedia.createdAt)],
          },
        },
      });

      const items = productRecords.map((prod) => {
        const prices = prod.variants.map((v) => parseFloat(v.price));
        const priceMin = prices.length > 0 ? Math.min(...prices) : 0;
        const priceMax = prices.length > 0 ? Math.max(...prices) : 0;

        const comparePrices = prod.variants
          .map((v) =>
            v.compareAtPrice !== null ? parseFloat(v.compareAtPrice) : null,
          )
          .filter((p): p is number => p !== null);
        const compareAtPriceMax =
          comparePrices.length > 0 ? Math.max(...comparePrices) : null;

        const sortedMedia = prod.media;
        const thumbnailUrl = sortedMedia[0]?.url ?? null;
        const hoverImageUrl = sortedMedia[1]?.url ?? null;

        const colors = extractProductColors(prod.options);

        // Available according to real inventory levels across all variants
        const available = prod.variants.some((v) =>
          v.inventoryLevels.some((il) => il.quantity > 0),
        );

        return {
          id: prod.id,
          slug: prod.slug,
          title: prod.title,
          priceMin,
          priceMax,
          compareAtPriceMax,
          thumbnailUrl,
          hoverImageUrl,
          colors,
          available,
          tags: prod.tags,
        };
      });

      return {
        items,
        total,
        page,
        limit,
        totalPages,
      };
    }),

    bySlug: impl.catalog.bySlug.handler(async ({ input }) => {
      const prod = await db.query.products.findFirst({
        where: and(
          eq(products.slug, input.slug.trim()),
          eq(products.status, "active"),
        ),
        with: {
          variants: {
            with: {
              inventoryLevels: true,
            },
            orderBy: [asc(productVariants.createdAt)],
          },
          options: {
            with: {
              values: {
                orderBy: [asc(productOptionValues.position)],
              },
            },
            orderBy: [asc(productOptions.position)],
          },
          media: {
            orderBy: [asc(productMedia.position), asc(productMedia.createdAt)],
          },
        },
      });

      if (!prod) {
        throw new ORPCError("NOT_FOUND", {
          message: "Product not found",
        });
      }

      const options = prod.options.map((opt) => ({
        name: opt.name,
        values: opt.values.map((v) => v.value),
      }));

      const variants = prod.variants.map((v) => {
        const totalStock = v.inventoryLevels.reduce(
          (sum, il) => sum + il.quantity,
          0,
        );
        const available = totalStock > 0;
        const optionValues = resolveVariantOptionValues(v.title, prod.options);

        return {
          id: v.id,
          title: v.title,
          optionValues,
          price: parseFloat(v.price),
          compareAtPrice:
            v.compareAtPrice !== null ? parseFloat(v.compareAtPrice) : null,
          available,
        };
      });

      const media = prod.media.map((m) => ({
        url: m.url,
        altText: m.altText,
        variantId: m.variantId,
        mediaType: m.mediaType,
      }));

      return {
        id: prod.id,
        slug: prod.slug,
        title: prod.title,
        description: prod.description,
        tags: prod.tags,
        options,
        variants,
        media,
      };
    }),
  },

  collections: {
    list: impl.collections.list.handler(async () => {
      const rows = await db.query.collections.findMany({
        where: eq(collections.isPublished, true),
        orderBy: [desc(collections.updatedAt)],
      });

      return rows.map((col) => ({
        slug: col.slug,
        title: col.title,
        description: col.description,
        imageUrl: col.imageUrl,
      }));
    }),

    bySlug: impl.collections.bySlug.handler(async ({ input }) => {
      const col = await db.query.collections.findFirst({
        where: and(
          eq(collections.slug, input.slug.trim()),
          eq(collections.isPublished, true),
        ),
        with: {
          rules: true,
        },
      });

      if (!col) {
        throw new ORPCError("NOT_FOUND", {
          message: "Collection not found",
        });
      }

      const { page, limit } = input;
      const offset = (page - 1) * limit;

      const conditions = [eq(products.status, "active")];

      if (col.type === "smart") {
        const smartWhere = buildSmartCollectionWhereClause(
          col.rules,
          col.rulesMatchPolicy,
        );
        conditions.push(smartWhere);
      } else {
        conditions.push(
          sql`EXISTS (
            SELECT 1 FROM ${collectionProducts}
            WHERE ${collectionProducts.collectionId} = ${col.id}
              AND ${collectionProducts.productId} = ${products.id}
          )`,
        );
      }

      const whereClause = and(...conditions);

      const totalResult = await db
        .select({ count: count() })
        .from(products)
        .where(whereClause);

      const total = Number(totalResult[0]?.count ?? 0);
      const totalPages = Math.ceil(total / limit) || 1;

      const orderByClause = [];
      if (col.type === "manual") {
        const manualPosSql = sql`(SELECT ${collectionProducts.position} FROM ${collectionProducts} WHERE ${collectionProducts.collectionId} = ${col.id} AND ${collectionProducts.productId} = ${products.id})`;
        orderByClause.push(asc(manualPosSql), desc(products.createdAt));
      } else {
        orderByClause.push(desc(products.createdAt));
      }

      const productRecords = await db.query.products.findMany({
        where: whereClause,
        limit,
        offset,
        orderBy: orderByClause,
        with: {
          variants: {
            with: {
              inventoryLevels: true,
            },
          },
          options: {
            with: {
              values: {
                orderBy: [asc(productOptionValues.position)],
              },
            },
            orderBy: [asc(productOptions.position)],
          },
          media: {
            orderBy: [asc(productMedia.position), asc(productMedia.createdAt)],
          },
        },
      });

      const items = productRecords.map((prod) => {
        const prices = prod.variants.map((v) => parseFloat(v.price));
        const priceMin = prices.length > 0 ? Math.min(...prices) : 0;
        const priceMax = prices.length > 0 ? Math.max(...prices) : 0;

        const comparePrices = prod.variants
          .map((v) =>
            v.compareAtPrice !== null ? parseFloat(v.compareAtPrice) : null,
          )
          .filter((p): p is number => p !== null);
        const compareAtPriceMax =
          comparePrices.length > 0 ? Math.max(...comparePrices) : null;

        const sortedMedia = prod.media;
        const thumbnailUrl = sortedMedia[0]?.url ?? null;
        const hoverImageUrl = sortedMedia[1]?.url ?? null;

        const colors = extractProductColors(prod.options);

        const available = prod.variants.some((v) =>
          v.inventoryLevels.some((il) => il.quantity > 0),
        );

        return {
          id: prod.id,
          slug: prod.slug,
          title: prod.title,
          priceMin,
          priceMax,
          compareAtPriceMax,
          thumbnailUrl,
          hoverImageUrl,
          colors,
          available,
          tags: prod.tags,
        };
      });

      return {
        slug: col.slug,
        title: col.title,
        description: col.description,
        imageUrl: col.imageUrl,
        products: {
          items,
          total,
          page,
          limit,
          totalPages,
        },
      };
    }),
  },
});
