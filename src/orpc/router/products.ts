import { ORPCError } from "@orpc/server";
import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  MAX_VARIANTS_PER_PRODUCT,
  productMedia,
  productOptions,
  productOptionValues,
  products,
  productVariants,
} from "@/db/schema.ts";
import { requireCatalogWrite, staffProcedure } from "@/orpc/procedure.ts";
import type { GeneratedVariant } from "@/orpc/schema/product.ts";
import {
  ArchiveProductInputSchema,
  CreateProductInputSchema,
  DeleteProductInputSchema,
  GenerateVariantCombinationsInputSchema,
  GenerateVariantCombinationsOutputSchema,
  GetProductInputSchema,
  ListProductsInputSchema,
  ListProductsOutputSchema,
  ProductDetailSchema,
  ProductMutationOutputSchema,
  UpdateProductInputSchema,
} from "@/orpc/schema/product.ts";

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

export const handleDatabaseError = (error: unknown): never => {
  if (typeof error === "object" && error !== null && "code" in error) {
    const pgError = error as {
      code: string;
      constraint?: string;
      detail?: string;
    };
    if (pgError.code === "23505") {
      const constraint = pgError.constraint ?? "";
      if (
        constraint === "product_variants_sku_lower_unique" ||
        constraint === "product_variants_product_id_sku_unique" ||
        constraint.includes("sku")
      ) {
        throw new ORPCError("CONFLICT", {
          message: "SKU already exists in catalog",
          data: { field: "sku" },
        });
      }
      if (
        constraint === "products_slug_unique" ||
        constraint.includes("slug")
      ) {
        throw new ORPCError("CONFLICT", {
          message: "Product slug already exists",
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

export const listProducts = staffProcedure
  .input(ListProductsInputSchema)
  .output(ListProductsOutputSchema)
  .handler(async ({ input }) => {
    const { page, limit, status, q } = input;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (status !== "all") {
      conditions.push(eq(products.status, status));
    }

    const trimmedQuery = q.trim();
    if (trimmedQuery) {
      const pattern = `%${trimmedQuery}%`;
      conditions.push(
        or(
          ilike(products.title, pattern),
          sql`EXISTS (
            SELECT 1 FROM ${productVariants}
            WHERE ${productVariants.productId} = ${products.id}
            AND ${productVariants.sku} ILIKE ${pattern}
          )`,
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const totalResult = await db
      .select({ count: count() })
      .from(products)
      .where(whereClause);

    const total = Number(totalResult[0]?.count ?? 0);
    const totalPages = Math.ceil(total / limit) || 1;

    const productRecords = await db.query.products.findMany({
      where: whereClause,
      limit,
      offset,
      orderBy: [desc(products.updatedAt)],
      with: {
        variants: true,
        media: {
          orderBy: [asc(productMedia.position)],
        },
      },
    });

    const items = productRecords.map((item) => {
      const itemVariants = item.variants;
      const itemMedia = item.media;

      const prices = itemVariants.map((v) => Number(v.price));
      const priceMin = prices.length > 0 ? Math.min(...prices) : 0;
      const priceMax = prices.length > 0 ? Math.max(...prices) : 0;
      const firstSku = itemVariants[0]?.sku ?? "—";
      const thumbnailUrl = itemMedia[0]?.url ?? null;

      return {
        id: item.id,
        title: item.title,
        slug: item.slug,
        sku: firstSku,
        status: item.status,
        inventory: 0,
        priceMin,
        priceMax,
        category: item.productType || "General",
        vendor: item.vendor ?? null,
        productType: item.productType ?? null,
        tags: item.tags,
        thumbnailUrl,
        updatedAt: item.updatedAt.toISOString(),
        createdAt: item.createdAt.toISOString(),
        variantsCount: itemVariants.length,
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

export const getProduct = staffProcedure
  .input(GetProductInputSchema)
  .output(ProductDetailSchema)
  .handler(async ({ input }) => {
    const productRecord = await db.query.products.findFirst({
      where: eq(products.id, input.id),
      with: {
        options: {
          orderBy: [asc(productOptions.position)],
          with: {
            values: {
              orderBy: [asc(productOptionValues.position)],
            },
          },
        },
        variants: {
          orderBy: [asc(productVariants.createdAt)],
        },
        media: {
          orderBy: [asc(productMedia.position)],
        },
      },
    });

    if (!productRecord) {
      throw new ORPCError("NOT_FOUND", {
        message: "Product not found",
      });
    }

    return {
      id: productRecord.id,
      title: productRecord.title,
      slug: productRecord.slug,
      description: productRecord.description ?? null,
      vendor: productRecord.vendor ?? null,
      productType: productRecord.productType ?? null,
      tags: productRecord.tags,
      status: productRecord.status,
      createdAt: productRecord.createdAt.toISOString(),
      updatedAt: productRecord.updatedAt.toISOString(),
      options: productRecord.options.map((opt) => ({
        id: opt.id,
        name: opt.name,
        position: opt.position,
        values: opt.values.map((val) => ({
          id: val.id,
          value: val.value,
          position: val.position,
        })),
      })),
      variants: productRecord.variants.map((v) => ({
        id: v.id,
        productId: v.productId,
        title: v.title,
        sku: v.sku,
        barcode: v.barcode ?? null,
        price: Number(v.price),
        compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : null,
        costPrice: v.costPrice ? Number(v.costPrice) : null,
        weight: v.weight ? Number(v.weight) : null,
        createdAt: v.createdAt.toISOString(),
        updatedAt: v.updatedAt.toISOString(),
      })),
      media: productRecord.media.map((m) => ({
        id: m.id,
        productId: m.productId,
        variantId: m.variantId ?? null,
        url: m.url,
        altText: m.altText ?? null,
        position: m.position,
        mediaType: m.mediaType,
        createdAt: m.createdAt.toISOString(),
        updatedAt: m.updatedAt.toISOString(),
      })),
    };
  });

export const createProduct = requireCatalogWrite
  .input(CreateProductInputSchema)
  .output(ProductMutationOutputSchema)
  .handler(async ({ input }) => {
    // 1. Server-side validation of hard ceiling (100 variants)
    if (input.variants.length > MAX_VARIANTS_PER_PRODUCT) {
      throw new ORPCError("VALIDATION_FAILED", {
        message: `Maximum ${MAX_VARIANTS_PER_PRODUCT} variants allowed per product`,
        data: {
          field: "variants",
          max: MAX_VARIANTS_PER_PRODUCT,
          received: input.variants.length,
        },
      });
    }

    // 2. In-payload duplicate SKU check (case-insensitive)
    const normalizedSkus = input.variants.map((v) =>
      v.sku.trim().toLowerCase(),
    );
    if (new Set(normalizedSkus).size !== normalizedSkus.length) {
      throw new ORPCError("CONFLICT", {
        message: "SKU already exists in catalog",
        data: { field: "sku" },
      });
    }

    // 3. Generate slug if not provided
    const baseSlug = input.slug?.trim() || slugify(input.title);
    const finalSlug = baseSlug || `product-${Date.now().toString(36)}`;

    try {
      const result = await db.transaction(async (tx) => {
        const insertedList = await tx
          .insert(products)
          .values({
            title: input.title.trim(),
            slug: finalSlug,
            description: input.description ?? null,
            vendor: input.vendor ?? null,
            productType: input.productType ?? null,
            status: input.status,
            tags: input.tags ?? [],
          })
          .returning();

        if (insertedList.length === 0) {
          throw new ORPCError("INTERNAL_SERVER_ERROR", {
            message: "Failed to insert product record",
          });
        }
        const insertedProduct = insertedList[0];

        // Insert options and values
        for (const opt of input.options) {
          const insertedOptionList = await tx
            .insert(productOptions)
            .values({
              productId: insertedProduct.id,
              name: opt.name.trim(),
              position: opt.position,
            })
            .returning();

          if (insertedOptionList.length > 0 && opt.values.length > 0) {
            const insertedOption = insertedOptionList[0];
            await tx.insert(productOptionValues).values(
              opt.values.map((val, valIdx) => ({
                optionId: insertedOption.id,
                value: val.trim(),
                position: valIdx,
              })),
            );
          }
        }

        // Insert variants
        await tx.insert(productVariants).values(
          input.variants.map((v) => ({
            productId: insertedProduct.id,
            title: v.title.trim(),
            sku: v.sku.trim(),
            barcode: v.barcode?.trim() ?? null,
            price: v.price.toFixed(2),
            compareAtPrice:
              v.compareAtPrice !== undefined && v.compareAtPrice !== null
                ? v.compareAtPrice.toFixed(2)
                : null,
            costPrice:
              v.costPrice !== undefined && v.costPrice !== null
                ? v.costPrice.toFixed(2)
                : null,
            weight:
              v.weight !== undefined && v.weight !== null
                ? v.weight.toFixed(2)
                : null,
          })),
        );

        // Insert media if provided
        if (input.media.length > 0) {
          await tx.insert(productMedia).values(
            input.media.map((m) => ({
              productId: insertedProduct.id,
              variantId: m.variantId ?? null,
              url: m.url,
              altText: m.altText ?? null,
              position: m.position,
              mediaType: m.mediaType,
            })),
          );
        }

        return {
          id: insertedProduct.id,
          title: insertedProduct.title,
          slug: insertedProduct.slug,
          status: insertedProduct.status,
          createdAt: insertedProduct.createdAt,
          updatedAt: insertedProduct.updatedAt,
        };
      });

      return result;
    } catch (error) {
      throw handleDatabaseError(error);
    }
  });

export const updateProduct = requireCatalogWrite
  .input(UpdateProductInputSchema)
  .output(ProductMutationOutputSchema)
  .handler(async ({ input }) => {
    const existing = await db.query.products.findFirst({
      where: eq(products.id, input.id),
      with: { variants: true },
    });

    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Product not found",
      });
    }

    if (input.variants) {
      if (input.variants.length > MAX_VARIANTS_PER_PRODUCT) {
        throw new ORPCError("VALIDATION_FAILED", {
          message: `Maximum ${MAX_VARIANTS_PER_PRODUCT} variants allowed per product`,
          data: {
            field: "variants",
            max: MAX_VARIANTS_PER_PRODUCT,
            received: input.variants.length,
          },
        });
      }

      const normalizedSkus = input.variants.map((v) =>
        v.sku.trim().toLowerCase(),
      );
      if (new Set(normalizedSkus).size !== normalizedSkus.length) {
        throw new ORPCError("CONFLICT", {
          message: "SKU already exists in catalog",
          data: { field: "sku" },
        });
      }
    }

    try {
      const result = await db.transaction(async (tx) => {
        const updateValues: Partial<typeof products.$inferInsert> = {
          updatedAt: new Date(),
        };

        if (input.title !== undefined) updateValues.title = input.title.trim();
        if (input.slug !== undefined) updateValues.slug = input.slug.trim();
        if (input.description !== undefined)
          updateValues.description = input.description;
        if (input.vendor !== undefined) updateValues.vendor = input.vendor;
        if (input.productType !== undefined)
          updateValues.productType = input.productType;
        if (input.status !== undefined) updateValues.status = input.status;
        if (input.tags !== undefined) updateValues.tags = input.tags;

        const updatedList = await tx
          .update(products)
          .set(updateValues)
          .where(eq(products.id, input.id))
          .returning();

        if (updatedList.length === 0) {
          throw new ORPCError("INTERNAL_SERVER_ERROR", {
            message: "Failed to update product record",
          });
        }
        const updatedProduct = updatedList[0];

        if (input.options !== undefined) {
          await tx
            .delete(productOptions)
            .where(eq(productOptions.productId, input.id));

          for (const opt of input.options) {
            const insertedOptionList = await tx
              .insert(productOptions)
              .values({
                productId: input.id,
                name: opt.name.trim(),
                position: opt.position,
              })
              .returning();

            if (insertedOptionList.length > 0 && opt.values.length > 0) {
              const insertedOption = insertedOptionList[0];
              await tx.insert(productOptionValues).values(
                opt.values.map((val, valIdx) => ({
                  optionId: insertedOption.id,
                  value: val.trim(),
                  position: valIdx,
                })),
              );
            }
          }
        }

        if (input.variants !== undefined) {
          await tx
            .delete(productVariants)
            .where(eq(productVariants.productId, input.id));

          await tx.insert(productVariants).values(
            input.variants.map((v) => ({
              productId: input.id,
              title: v.title.trim(),
              sku: v.sku.trim(),
              barcode: v.barcode?.trim() ?? null,
              price: v.price.toFixed(2),
              compareAtPrice:
                v.compareAtPrice !== undefined && v.compareAtPrice !== null
                  ? v.compareAtPrice.toFixed(2)
                  : null,
              costPrice:
                v.costPrice !== undefined && v.costPrice !== null
                  ? v.costPrice.toFixed(2)
                  : null,
              weight:
                v.weight !== undefined && v.weight !== null
                  ? v.weight.toFixed(2)
                  : null,
            })),
          );
        }

        if (input.media !== undefined) {
          await tx
            .delete(productMedia)
            .where(eq(productMedia.productId, input.id));

          if (input.media.length > 0) {
            await tx.insert(productMedia).values(
              input.media.map((m) => ({
                productId: input.id,
                variantId: m.variantId ?? null,
                url: m.url,
                altText: m.altText ?? null,
                position: m.position,
                mediaType: m.mediaType,
              })),
            );
          }
        }

        return {
          id: updatedProduct.id,
          title: updatedProduct.title,
          slug: updatedProduct.slug,
          status: updatedProduct.status,
          createdAt: updatedProduct.createdAt,
          updatedAt: updatedProduct.updatedAt,
        };
      });

      return result;
    } catch (error) {
      throw handleDatabaseError(error);
    }
  });

export const archiveProduct = requireCatalogWrite
  .input(ArchiveProductInputSchema)
  .output(ProductMutationOutputSchema)
  .handler(async ({ input }) => {
    const archivedList = await db
      .update(products)
      .set({
        status: "archived",
        updatedAt: new Date(),
      })
      .where(eq(products.id, input.id))
      .returning();

    if (archivedList.length === 0) {
      throw new ORPCError("NOT_FOUND", {
        message: "Product not found",
      });
    }
    const archived = archivedList[0];

    return {
      id: archived.id,
      title: archived.title,
      slug: archived.slug,
      status: archived.status,
      createdAt: archived.createdAt,
      updatedAt: archived.updatedAt,
    };
  });

export const deleteProduct = requireCatalogWrite
  .input(DeleteProductInputSchema)
  .output(ProductMutationOutputSchema)
  .handler(async ({ input }) => {
    const existing = await db.query.products.findFirst({
      where: eq(products.id, input.id),
    });

    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Product not found",
      });
    }

    if (existing.status !== "draft") {
      throw new ORPCError("FORBIDDEN", {
        message: "Only draft products can be deleted; archive instead",
      });
    }

    const deletedList = await db
      .delete(products)
      .where(eq(products.id, input.id))
      .returning();

    if (deletedList.length === 0) {
      throw new ORPCError("NOT_FOUND", {
        message: "Product not found",
      });
    }
    const deleted = deletedList[0];

    return {
      id: deleted.id,
      title: deleted.title,
      slug: deleted.slug,
      status: deleted.status,
      createdAt: deleted.createdAt,
      updatedAt: deleted.updatedAt,
    };
  });

export const generateVariantCombinations = staffProcedure
  .input(GenerateVariantCombinationsInputSchema)
  .output(GenerateVariantCombinationsOutputSchema)
  .handler(async ({ input }) => {
    const { baseSku, basePrice, options } = input;

    const cartesian = (
      pools: Array<{ name: string; values: string[] }>,
    ): Array<Record<string, string>> => {
      let result: Array<Record<string, string>> = [{}];

      for (const pool of pools) {
        const nextResult: Array<Record<string, string>> = [];
        for (const current of result) {
          for (const val of pool.values) {
            nextResult.push({
              ...current,
              [pool.name]: val,
            });
          }
        }
        result = nextResult;
      }

      return result;
    };

    const cartesianMaps = cartesian(options);

    if (cartesianMaps.length > MAX_VARIANTS_PER_PRODUCT) {
      throw new ORPCError("VALIDATION_FAILED", {
        message: `Generated variant count (${cartesianMaps.length}) exceeds maximum limit of ${MAX_VARIANTS_PER_PRODUCT} variants`,
        data: {
          field: "variants",
          max: MAX_VARIANTS_PER_PRODUCT,
          received: cartesianMaps.length,
        },
      });
    }

    const combinations: GeneratedVariant[] = cartesianMaps.map((optionMap) => {
      const parts = options.map((opt) => optionMap[opt.name] ?? "");
      const title = parts.join(" / ");
      const skuParts = parts.map((part) =>
        slugify(part).toUpperCase().replace(/-/g, ""),
      );
      const sku = [baseSku.toUpperCase(), ...skuParts].join("-");

      return {
        title,
        sku,
        price: basePrice,
        optionValues: optionMap,
      };
    });

    return {
      combinations,
      count: combinations.length,
    };
  });

export const productsRouter = {
  list: listProducts,
  listProducts,
  get: getProduct,
  getProduct,
  create: createProduct,
  createProduct,
  update: updateProduct,
  updateProduct,
  archive: archiveProduct,
  archiveProduct,
  delete: deleteProduct,
  deleteProduct,
  generateCombinations: generateVariantCombinations,
  generateVariantCombinations,
};
