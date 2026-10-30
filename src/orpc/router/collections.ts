import { ORPCError } from "@orpc/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
} from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  collectionProducts,
  collectionRules,
  collections,
  productMedia,
  products,
  productVariants,
} from "@/db/schema.ts";
import { requireCatalogWrite, requireModule } from "@/orpc/procedure.ts";
import type {
  CollectionProductItem,
  CollectionRuleInput,
} from "@/orpc/schema/collection.ts";
import {
  AddCollectionProductsInputSchema,
  CollectionDetailSchema,
  CollectionMutationOutputSchema,
  CreateCollectionInputSchema,
  DeleteCollectionInputSchema,
  GetCollectionInputSchema,
  ListCollectionsInputSchema,
  ListCollectionsOutputSchema,
  PreviewCollectionRuleInputSchema,
  PreviewCollectionRuleOutputSchema,
  RemoveCollectionProductsInputSchema,
  ReorderCollectionProductsInputSchema,
  UpdateCollectionInputSchema,
} from "@/orpc/schema/collection.ts";

export const slugify = (text: string): string =>
  text
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const handleCollectionDbError = (error: unknown): never => {
  if (typeof error === "object" && error !== null && "code" in error) {
    const pgError = error as {
      code: string;
      constraint?: string;
      detail?: string;
    };
    if (pgError.code === "23505") {
      const constraint = pgError.constraint ?? "";
      if (
        constraint === "collections_slug_unique" ||
        constraint.includes("slug")
      ) {
        throw new ORPCError("CONFLICT", {
          message: "Collection handle/slug already exists",
          data: { field: "slug" },
        });
      }
      throw new ORPCError("CONFLICT", {
        message: "Unique constraint violation",
      });
    }
  }
  throw error;
};

export const escapeLikePattern = (str: string): string =>
  str.replace(/([%_\\])/g, "\\$1");

/**
 * Pure Rule Engine translator: maps a single collection rule to a Drizzle SQL condition.
 */
export const buildRuleCondition = (rule: CollectionRuleInput): SQL => {
  const cond = rule.condition.trim();

  switch (rule.column) {
    case "title": {
      if (rule.relation === "equals") {
        return sql`lower(${products.title}) = lower(${cond})`;
      }
      if (rule.relation === "greater_than") {
        return sql`lower(${products.title}) > lower(${cond})`;
      }
      if (rule.relation === "less_than") {
        return sql`lower(${products.title}) < lower(${cond})`;
      }
      const pattern = `%${escapeLikePattern(cond)}%`;
      return sql`lower(${products.title}) LIKE lower(${pattern}) ESCAPE '\\'`;
    }

    case "vendor": {
      if (rule.relation === "equals") {
        return sql`lower(${products.vendor}) = lower(${cond})`;
      }
      if (rule.relation === "greater_than") {
        return sql`lower(${products.vendor}) > lower(${cond})`;
      }
      if (rule.relation === "less_than") {
        return sql`lower(${products.vendor}) < lower(${cond})`;
      }
      const pattern = `%${escapeLikePattern(cond)}%`;
      return sql`lower(${products.vendor}) LIKE lower(${pattern}) ESCAPE '\\'`;
    }

    case "tag": {
      if (rule.relation === "equals") {
        return sql`EXISTS (SELECT 1 FROM unnest(${products.tags}) AS t WHERE lower(t) = lower(${cond}))`;
      }
      if (rule.relation === "greater_than") {
        return sql`EXISTS (SELECT 1 FROM unnest(${products.tags}) AS t WHERE lower(t) > lower(${cond}))`;
      }
      if (rule.relation === "less_than") {
        return sql`EXISTS (SELECT 1 FROM unnest(${products.tags}) AS t WHERE lower(t) < lower(${cond}))`;
      }
      const pattern = `%${escapeLikePattern(cond)}%`;
      return sql`EXISTS (SELECT 1 FROM unnest(${products.tags}) AS t WHERE lower(t) LIKE lower(${pattern}) ESCAPE '\\')`;
    }

    case "price": {
      const numericPrice = Number(cond);
      const minPriceSubquery = sql`(
        SELECT MIN(pv.price::numeric) FROM ${productVariants} pv
        WHERE pv.product_id = ${products.id}
      )`;

      if (rule.relation === "greater_than") {
        return sql`${minPriceSubquery} > ${numericPrice}::numeric`;
      }
      if (rule.relation === "less_than") {
        return sql`${minPriceSubquery} < ${numericPrice}::numeric`;
      }
      if (rule.relation === "contains") {
        const pattern = `%${escapeLikePattern(cond)}%`;
        return sql`${minPriceSubquery}::text LIKE ${pattern} ESCAPE '\\'`;
      }
      return sql`${minPriceSubquery} = ${numericPrice}::numeric`;
    }

    default:
      return sql`1 = 1`;
  }
};

/**
 * Combines collection rules with match policy (all = AND, any = OR),
 * strictly restricted to active products only.
 */
export const buildSmartCollectionWhereClause = (
  rules: readonly CollectionRuleInput[],
  matchPolicy: "all" | "any",
): SQL => {
  if (rules.length === 0) {
    return sql`1 = 0`; // Empty rule set matches no products
  }

  const ruleConditions = rules.map(buildRuleCondition);
  const combinedRules =
    matchPolicy === "any" ? or(...ruleConditions) : and(...ruleConditions);

  return and(eq(products.status, "active"), combinedRules)!;
};

export const listCollections = requireModule("collections")
  .input(ListCollectionsInputSchema)
  .output(ListCollectionsOutputSchema)
  .handler(async ({ input }) => {
    const { page, limit, type, status, q } = input;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (type !== "all") {
      conditions.push(eq(collections.type, type));
    }

    if (status === "published") {
      conditions.push(eq(collections.isPublished, true));
    } else if (status === "draft") {
      conditions.push(eq(collections.isPublished, false));
    }

    const trimmedQuery = q.trim();
    if (trimmedQuery) {
      const pattern = `%${trimmedQuery}%`;
      conditions.push(
        or(ilike(collections.title, pattern), ilike(collections.slug, pattern)),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const totalResult = await db
      .select({ count: count() })
      .from(collections)
      .where(whereClause);

    const total = Number(totalResult[0]?.count ?? 0);
    const totalPages = Math.ceil(total / limit) || 1;

    const records = await db.query.collections.findMany({
      where: whereClause,
      limit,
      offset,
      orderBy: [desc(collections.updatedAt)],
      with: {
        products: true,
        rules: true,
      },
    });

    const smartCols = records.filter((r) => r.type === "smart");
    const smartCountsMap = new Map<string, number>();

    if (smartCols.length > 0) {
      const countFields = smartCols.map((col, idx) => {
        const smartWhere = buildSmartCollectionWhereClause(
          col.rules,
          col.rulesMatchPolicy,
        );
        return sql`count(*) FILTER (WHERE ${smartWhere})::int AS ${sql.identifier(`c_${idx}`)}`;
      });

      const countsResult = await db.execute<{ [key: string]: number }>(
        sql`SELECT ${sql.join(countFields, sql`, `)} FROM ${products}`,
      );

      const row =
        (countsResult as unknown as Array<Record<string, number>>)[0] ?? {};
      smartCols.forEach((col, idx) => {
        smartCountsMap.set(col.id, Number(row[`c_${idx}`] ?? 0));
      });
    }

    const items = records.map((col) => {
      let productCount = 0;
      if (col.type === "manual") {
        productCount = col.products.length;
      } else {
        productCount = smartCountsMap.get(col.id) ?? 0;
      }

      return {
        id: col.id,
        title: col.title,
        slug: col.slug,
        description: col.description ?? null,
        type: col.type,
        rulesMatchPolicy: col.rulesMatchPolicy,
        imageUrl: col.imageUrl ?? null,
        isPublished: col.isPublished,
        productCount,
        createdAt: col.createdAt.toISOString(),
        updatedAt: col.updatedAt.toISOString(),
      };
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages,
    };
  });

export const getCollection = requireModule("collections")
  .input(GetCollectionInputSchema)
  .output(CollectionDetailSchema)
  .handler(async ({ input }) => {
    const { id, page, limit } = input;
    const offset = (page - 1) * limit;

    const col = await db.query.collections.findFirst({
      where: eq(collections.id, id),
      with: {
        rules: true,
      },
    });

    if (!col) {
      throw new ORPCError("NOT_FOUND", {
        message: "Collection not found",
      });
    }

    let productItems: CollectionProductItem[] = [];
    let productCount = 0;

    if (col.type === "manual") {
      const countResult = await db
        .select({ count: count() })
        .from(collectionProducts)
        .where(eq(collectionProducts.collectionId, id));

      productCount = Number(countResult[0]?.count ?? 0);

      const manualLinks = await db.query.collectionProducts.findMany({
        where: eq(collectionProducts.collectionId, id),
        orderBy: [asc(collectionProducts.position)],
        limit,
        offset,
        with: {
          product: {
            with: {
              variants: true,
              media: {
                orderBy: [asc(productMedia.position)],
              },
            },
          },
        },
      });

      productItems = manualLinks.map((cp) => {
        const prod = cp.product;
        const variants = prod.variants;
        const prices = variants.map((v) => Number(v.price));
        const priceMin = prices.length > 0 ? Math.min(...prices) : 0;
        const priceMax = prices.length > 0 ? Math.max(...prices) : 0;
        const firstSku = variants[0]?.sku ?? "—";
        const thumbnailUrl = prod.media[0]?.url ?? null;

        return {
          id: prod.id,
          title: prod.title,
          slug: prod.slug,
          sku: firstSku,
          priceMin,
          priceMax,
          thumbnailUrl,
          position: cp.position,
        };
      });
    } else {
      // Smart collection: query active matching products
      const smartWhere = buildSmartCollectionWhereClause(
        col.rules,
        col.rulesMatchPolicy,
      );

      const smartCountList = await db
        .select({ count: count() })
        .from(products)
        .where(smartWhere);
      productCount = Number(smartCountList[0]?.count ?? 0);

      const matchedProducts = await db.query.products.findMany({
        where: smartWhere,
        orderBy: [desc(products.updatedAt)],
        limit,
        offset,
        with: {
          variants: true,
          media: {
            orderBy: [asc(productMedia.position)],
          },
        },
      });

      productItems = matchedProducts.map((prod, idx) => {
        const variants = prod.variants;
        const prices = variants.map((v) => Number(v.price));
        const priceMin = prices.length > 0 ? Math.min(...prices) : 0;
        const priceMax = prices.length > 0 ? Math.max(...prices) : 0;
        const firstSku = variants[0]?.sku ?? "—";
        const thumbnailUrl = prod.media[0]?.url ?? null;

        return {
          id: prod.id,
          title: prod.title,
          slug: prod.slug,
          sku: firstSku,
          priceMin,
          priceMax,
          thumbnailUrl,
          position: offset + idx,
        };
      });
    }

    const totalPages = Math.ceil(productCount / limit) || 1;

    return {
      id: col.id,
      title: col.title,
      slug: col.slug,
      description: col.description ?? null,
      type: col.type,
      rulesMatchPolicy: col.rulesMatchPolicy,
      imageUrl: col.imageUrl ?? null,
      isPublished: col.isPublished,
      productCount,
      createdAt: col.createdAt.toISOString(),
      updatedAt: col.updatedAt.toISOString(),
      rules: col.rules.map((r) => ({
        id: r.id,
        column: r.column,
        relation: r.relation,
        condition: r.condition,
      })),
      products: {
        items: productItems,
        total: productCount,
        page,
        limit,
        totalPages,
      },
    };
  });

export const createCollection = requireCatalogWrite
  .input(CreateCollectionInputSchema)
  .output(CollectionMutationOutputSchema)
  .handler(async ({ input }) => {
    const baseSlug = input.slug?.trim() || slugify(input.title);
    const finalSlug = baseSlug || `collection-${Date.now().toString(36)}`;

    try {
      const result = await db.transaction(async (tx) => {
        const insertedList = await tx
          .insert(collections)
          .values({
            title: input.title.trim(),
            slug: finalSlug,
            description: input.description ?? null,
            type: input.type,
            rulesMatchPolicy: input.rulesMatchPolicy,
            imageUrl: input.imageUrl ?? null,
            isPublished: input.isPublished,
          })
          .returning();

        if (insertedList.length === 0) {
          throw new ORPCError("INTERNAL_SERVER_ERROR", {
            message: "Failed to create collection",
          });
        }
        const insertedCollection = insertedList[0];

        // Handle rules for smart collections
        if (input.type === "smart" && input.rules.length > 0) {
          await tx.insert(collectionRules).values(
            input.rules.map((r) => ({
              collectionId: insertedCollection.id,
              column: r.column,
              relation: r.relation,
              condition: r.condition.trim(),
            })),
          );
        }

        // Handle manual collection products
        if (input.type === "manual" && input.productIds.length > 0) {
          await tx.insert(collectionProducts).values(
            input.productIds.map((pId, idx) => ({
              collectionId: insertedCollection.id,
              productId: pId,
              position: idx,
            })),
          );
        }

        return {
          id: insertedCollection.id,
          title: insertedCollection.title,
          slug: insertedCollection.slug,
          type: insertedCollection.type,
          isPublished: insertedCollection.isPublished,
          createdAt: insertedCollection.createdAt,
          updatedAt: insertedCollection.updatedAt,
        };
      });

      return result;
    } catch (error) {
      throw handleCollectionDbError(error);
    }
  });

export const updateCollection = requireCatalogWrite
  .input(UpdateCollectionInputSchema)
  .output(CollectionMutationOutputSchema)
  .handler(async ({ input }) => {
    const existing = await db.query.collections.findFirst({
      where: eq(collections.id, input.id),
    });

    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Collection not found",
      });
    }

    try {
      const result = await db.transaction(async (tx) => {
        const updateValues: Partial<typeof collections.$inferInsert> = {
          updatedAt: new Date(),
        };

        if (input.title !== undefined) updateValues.title = input.title.trim();
        if (input.slug !== undefined) updateValues.slug = input.slug.trim();
        if (input.description !== undefined)
          updateValues.description = input.description;
        if (input.type !== undefined) updateValues.type = input.type;
        if (input.rulesMatchPolicy !== undefined)
          updateValues.rulesMatchPolicy = input.rulesMatchPolicy;
        if (input.imageUrl !== undefined)
          updateValues.imageUrl = input.imageUrl;
        if (input.isPublished !== undefined)
          updateValues.isPublished = input.isPublished;

        const updatedList = await tx
          .update(collections)
          .set(updateValues)
          .where(eq(collections.id, input.id))
          .returning();

        if (updatedList.length === 0) {
          throw new ORPCError("INTERNAL_SERVER_ERROR", {
            message: "Failed to update collection",
          });
        }
        const updatedCollection = updatedList[0];

        // Cleanup old type relationships if collection type was switched
        if (
          input.type === "manual" &&
          existing.type !== "manual" &&
          input.rules === undefined
        ) {
          await tx
            .delete(collectionRules)
            .where(eq(collectionRules.collectionId, input.id));
        }
        if (
          input.type === "smart" &&
          existing.type !== "smart" &&
          input.productIds === undefined
        ) {
          await tx
            .delete(collectionProducts)
            .where(eq(collectionProducts.collectionId, input.id));
        }

        // Update rules if provided
        if (input.rules !== undefined) {
          await tx
            .delete(collectionRules)
            .where(eq(collectionRules.collectionId, input.id));

          if (input.rules.length > 0) {
            await tx.insert(collectionRules).values(
              input.rules.map((r) => ({
                collectionId: input.id,
                column: r.column,
                relation: r.relation,
                condition: r.condition.trim(),
              })),
            );
          }
        }

        // Update manual products if provided
        if (input.productIds !== undefined) {
          await tx
            .delete(collectionProducts)
            .where(eq(collectionProducts.collectionId, input.id));

          if (input.productIds.length > 0) {
            await tx.insert(collectionProducts).values(
              input.productIds.map((pId, idx) => ({
                collectionId: input.id,
                productId: pId,
                position: idx,
              })),
            );
          }
        }

        return {
          id: updatedCollection.id,
          title: updatedCollection.title,
          slug: updatedCollection.slug,
          type: updatedCollection.type,
          isPublished: updatedCollection.isPublished,
          createdAt: updatedCollection.createdAt,
          updatedAt: updatedCollection.updatedAt,
        };
      });

      return result;
    } catch (error) {
      throw handleCollectionDbError(error);
    }
  });

export const deleteCollection = requireCatalogWrite
  .input(DeleteCollectionInputSchema)
  .output(CollectionMutationOutputSchema)
  .handler(async ({ input }) => {
    const deletedList = await db
      .delete(collections)
      .where(eq(collections.id, input.id))
      .returning();

    if (deletedList.length === 0) {
      throw new ORPCError("NOT_FOUND", {
        message: "Collection not found",
      });
    }

    const deleted = deletedList[0];

    return {
      id: deleted.id,
      title: deleted.title,
      slug: deleted.slug,
      type: deleted.type,
      isPublished: deleted.isPublished,
      createdAt: deleted.createdAt,
      updatedAt: deleted.updatedAt,
    };
  });

export const addCollectionProducts = requireCatalogWrite
  .input(AddCollectionProductsInputSchema)
  .handler(async ({ input }) => {
    return await db.transaction(async (tx) => {
      const col = await tx.query.collections.findFirst({
        where: eq(collections.id, input.collectionId),
      });

      if (!col) {
        throw new ORPCError("NOT_FOUND", { message: "Collection not found" });
      }

      if (col.type !== "manual") {
        throw new ORPCError("BAD_REQUEST", {
          message: "Cannot manually add products to a smart collection",
        });
      }

      const existingLinks = await tx
        .select({
          productId: collectionProducts.productId,
          position: collectionProducts.position,
        })
        .from(collectionProducts)
        .where(eq(collectionProducts.collectionId, input.collectionId));

      const existingProductIds = new Set(existingLinks.map((p) => p.productId));
      const toInsert = input.productIds.filter(
        (id) => !existingProductIds.has(id),
      );

      if (toInsert.length > 0) {
        const maxPos = existingLinks.reduce(
          (max, l) => Math.max(max, l.position),
          -1,
        );
        let startPos = maxPos + 1;
        await tx.insert(collectionProducts).values(
          toInsert.map((pId) => ({
            collectionId: input.collectionId,
            productId: pId,
            position: startPos++,
          })),
        );
      }

      return { success: true, addedCount: toInsert.length };
    });
  });

export const removeCollectionProducts = requireCatalogWrite
  .input(RemoveCollectionProductsInputSchema)
  .handler(async ({ input }) => {
    await db
      .delete(collectionProducts)
      .where(
        and(
          eq(collectionProducts.collectionId, input.collectionId),
          inArray(collectionProducts.productId, input.productIds),
        ),
      );

    return { success: true };
  });

export const reorderCollectionProducts = requireCatalogWrite
  .input(ReorderCollectionProductsInputSchema)
  .handler(async ({ input }) => {
    await db.transaction(async (tx) => {
      for (const item of input.productPositions) {
        const updated = await tx
          .update(collectionProducts)
          .set({ position: item.position })
          .where(
            and(
              eq(collectionProducts.collectionId, input.collectionId),
              eq(collectionProducts.productId, item.productId),
            ),
          )
          .returning();

        if (updated.length === 0) {
          throw new ORPCError("NOT_FOUND", {
            message: `Product ${item.productId} is not part of collection ${input.collectionId}`,
          });
        }
      }
    });

    return { success: true };
  });

export const previewCollectionRule = requireModule("collections")
  .input(PreviewCollectionRuleInputSchema)
  .output(PreviewCollectionRuleOutputSchema)
  .handler(async ({ input }) => {
    const { rules, rulesMatchPolicy, sampleLimit } = input;

    const smartWhere = buildSmartCollectionWhereClause(rules, rulesMatchPolicy);

    const totalList = await db
      .select({ count: count() })
      .from(products)
      .where(smartWhere);

    const totalCount = Number(totalList[0]?.count ?? 0);

    const sampleRecords =
      sampleLimit > 0
        ? await db.query.products.findMany({
            where: smartWhere,
            limit: sampleLimit,
            orderBy: [desc(products.updatedAt)],
            with: {
              variants: true,
              media: {
                orderBy: [asc(productMedia.position)],
              },
            },
          })
        : [];

    const sampleProducts: CollectionProductItem[] = sampleRecords.map(
      (prod, idx) => {
        const variants = prod.variants;
        const prices = variants.map((v) => Number(v.price));
        const priceMin = prices.length > 0 ? Math.min(...prices) : 0;
        const priceMax = prices.length > 0 ? Math.max(...prices) : 0;
        const firstSku = variants[0]?.sku ?? "—";
        const thumbnailUrl = prod.media[0]?.url ?? null;

        return {
          id: prod.id,
          title: prod.title,
          slug: prod.slug,
          sku: firstSku,
          priceMin,
          priceMax,
          thumbnailUrl,
          position: idx,
        };
      },
    );

    return {
      count: totalCount,
      sampleProducts,
    };
  });

export const collectionsRouter = {
  list: listCollections,
  listCollections,
  get: getCollection,
  getCollection,
  create: createCollection,
  createCollection,
  update: updateCollection,
  updateCollection,
  delete: deleteCollection,
  deleteCollection,
  addProducts: addCollectionProducts,
  addCollectionProducts,
  removeProducts: removeCollectionProducts,
  removeCollectionProducts,
  reorderProducts: reorderCollectionProducts,
  reorderCollectionProducts,
  previewRule: previewCollectionRule,
  previewCollectionRule,
};
