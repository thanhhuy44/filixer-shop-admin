import { ORPCError } from "@orpc/server";
import { and, asc, count, eq, exists, inArray, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  inventoryAdjustments,
  inventoryLevels,
  locations,
  MAX_VARIANTS_PER_PRODUCT,
  orderItems,
  productMedia,
  productOptions,
  productOptionValues,
  products,
  productVariantOptionValues,
  productVariants,
} from "@/db/schema.ts";
import {
  computeDiff,
  recordAuditLog,
  runMutationTx,
} from "@/orpc/audit-helper.ts";
import { handleProductDbError } from "@/orpc/db-error.ts";
import { requireCatalogWrite, staffProcedure } from "@/orpc/procedure.ts";
import type {
  GeneratedVariant,
  ListProductsInput,
} from "@/orpc/schema/product.ts";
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
import { unaccentIlike } from "@/orpc/search.ts";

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

export const handleDatabaseError = (error: unknown): never =>
  handleProductDbError(error);

export type ProductListDatabase = Omit<typeof db, "$client">;

export interface ProductListConditionsInput {
  readonly status: ListProductsInput["status"];
  readonly q?: string;
}

/**
 * WHERE conditions for `listProducts`, exported so the DB test can execute the
 * exact SQL against a scratch database — a mocked query cannot catch a column
 * that does not exist.
 */
export const buildProductListConditions = (
  { status, q = "" }: ProductListConditionsInput,
  database: ProductListDatabase = db,
): SQL[] => {
  const conditions: SQL[] = [];

  if (status !== "all") {
    conditions.push(eq(products.status, status));
  }

  const trimmedQuery = q.trim();
  if (trimmedQuery) {
    const pattern = `%${trimmedQuery}%`;
    // `exists()` builds the subquery through the query builder, so its columns
    // keep their own table alias. A raw `sql` fragment here was re-rendered by
    // `db.query.products.findMany` as `"products"."product_id"` (the main table
    // alias), which made any non-empty `q` a 500 (TASK-14 gate, pre-existing
    // since TASK-2.2).
    conditions.push(
      or(
        unaccentIlike(products.title, pattern),
        exists(
          database
            .select({ matched: sql`1` })
            .from(productVariants)
            .where(
              and(
                eq(productVariants.productId, products.id),
                unaccentIlike(productVariants.sku, pattern),
              ),
            ),
        ),
      )!,
    );
  }

  return conditions;
};

export const listProducts = staffProcedure
  .input(ListProductsInputSchema)
  .output(ListProductsOutputSchema)
  .handler(async ({ input }) => {
    const { page, limit, status, q } = input;
    const offset = (page - 1) * limit;

    const conditions = buildProductListConditions({ status, q });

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
      orderBy: [sql`${products.updatedAt} desc nulls last`],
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

export const buildVariantOptionValueLinks = (
  options: Array<{
    name: string;
    values: Array<{ id: string; value: string }>;
  }>,
  variants: Array<{
    id: string;
    title: string;
    optionValues?: Record<string, string>;
  }>,
): Array<{ variantId: string; optionValueId: string }> => {
  const links: Array<{ variantId: string; optionValueId: string }> = [];
  const optionMap = new Map<string, Map<string, string>>();

  for (const opt of options) {
    const valMap = new Map<string, string>();
    for (const v of opt.values) {
      valMap.set(v.value.trim().toLowerCase(), v.id);
    }
    optionMap.set(opt.name.trim().toLowerCase(), valMap);
  }

  for (const v of variants) {
    if (v.optionValues && Object.keys(v.optionValues).length > 0) {
      for (const [optName, valStr] of Object.entries(v.optionValues)) {
        const valMap = optionMap.get(optName.trim().toLowerCase());
        const valId = valMap?.get(valStr.trim().toLowerCase());
        if (valId) {
          links.push({ variantId: v.id, optionValueId: valId });
        }
      }
    } else if (options.length > 0 && v.title !== "Default Title") {
      const parts = v.title.split(" / ").map((p) => p.trim());
      if (parts.length === options.length) {
        options.forEach((opt, idx) => {
          const part = parts[idx];
          if (part) {
            const valId = optionMap
              .get(opt.name.trim().toLowerCase())
              ?.get(part.toLowerCase());
            if (valId) {
              links.push({ variantId: v.id, optionValueId: valId });
            }
          }
        });
      } else {
        for (const opt of options) {
          const valEntry = opt.values.find((val) =>
            parts.some((p) => p.toLowerCase() === val.value.toLowerCase()),
          );
          if (valEntry) {
            links.push({ variantId: v.id, optionValueId: valEntry.id });
          }
        }
      }
    }
  }

  return links;
};

export const createProduct = requireCatalogWrite
  .input(CreateProductInputSchema)
  .output(ProductMutationOutputSchema)
  .handler(async ({ input, context }) => {
    // 1. Server-side validation of hard ceiling (100 variants)
    if (input.variants.length > MAX_VARIANTS_PER_PRODUCT) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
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

    // 3. Pre-transaction validation of initialStock
    const allLocationIds = new Set<string>();
    for (const v of input.variants) {
      if (v.initialStock && v.initialStock.length > 0) {
        const variantLocs = new Set<string>();
        for (const s of v.initialStock) {
          if (variantLocs.has(s.locationId)) {
            throw new ORPCError("UNPROCESSABLE_CONTENT", {
              status: 422,
              message: "Duplicate location specified for variant",
              data: {
                field: "variants",
                reason: "duplicate_location",
                locationId: s.locationId,
              },
            });
          }
          variantLocs.add(s.locationId);
          allLocationIds.add(s.locationId);
        }
      }
    }

    if (allLocationIds.size > 0) {
      const activeLocations = await db
        .select({ id: locations.id })
        .from(locations)
        .where(
          and(
            inArray(locations.id, Array.from(allLocationIds)),
            eq(locations.isActive, true),
          ),
        );
      const activeLocationIds = new Set(activeLocations.map((l) => l.id));
      for (const locId of allLocationIds) {
        if (!activeLocationIds.has(locId)) {
          throw new ORPCError("UNPROCESSABLE_CONTENT", {
            status: 422,
            message: "Location does not exist or is inactive",
            data: {
              field: "variants",
              reason: "unknown_location",
              locationId: locId,
            },
          });
        }
      }
    }

    // 4. Generate slug if not provided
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
        const createdOptions: Array<{
          name: string;
          values: Array<{ id: string; value: string }>;
        }> = [];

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
            const insertedValueList = await tx
              .insert(productOptionValues)
              .values(
                opt.values.map((val, valIdx) => ({
                  optionId: insertedOption.id,
                  value: val.trim(),
                  position: valIdx,
                })),
              )
              .returning();

            createdOptions.push({
              name: insertedOption.name,
              values: insertedValueList.map((v) => ({
                id: v.id,
                value: v.value,
              })),
            });
          }
        }

        // Insert variants
        const insertedVariants = await tx
          .insert(productVariants)
          .values(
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
          )
          .returning();

        // Connect variants to option values in product_variant_option_values
        if (createdOptions.length > 0 && insertedVariants.length > 0) {
          const variantsWithData = insertedVariants.map((iv, idx) => ({
            id: iv.id,
            title: iv.title,
            optionValues: input.variants[idx]?.optionValues,
          }));

          const links = buildVariantOptionValueLinks(
            createdOptions,
            variantsWithData,
          );
          if (links.length > 0) {
            await tx
              .insert(productVariantOptionValues)
              .values(links)
              .onConflictDoNothing();
          }
        }

        // Insert initial stock into inventory_levels and inventory_adjustments
        const levelsToInsert: Array<{
          variantId: string;
          locationId: string;
          quantity: number;
        }> = [];

        const adjustmentsToInsert: Array<{
          variantId: string;
          locationId: string;
          staffId: string;
          delta: number;
          reason: "received";
          note: string;
          previousQuantity: number;
          newQuantity: number;
        }> = [];

        insertedVariants.forEach((iv, idx) => {
          const initialStock = input.variants[idx]?.initialStock;
          if (initialStock && initialStock.length > 0) {
            for (const item of initialStock) {
              levelsToInsert.push({
                variantId: iv.id,
                locationId: item.locationId,
                quantity: item.available,
              });

              if (item.available > 0) {
                adjustmentsToInsert.push({
                  variantId: iv.id,
                  locationId: item.locationId,
                  staffId: context.staff.id,
                  delta: item.available,
                  reason: "received",
                  note: "Initial stock on product creation",
                  previousQuantity: 0,
                  newQuantity: item.available,
                });
              }
            }
          }
        });

        if (levelsToInsert.length > 0) {
          await tx.insert(inventoryLevels).values(levelsToInsert);
        }

        if (adjustmentsToInsert.length > 0) {
          await tx.insert(inventoryAdjustments).values(adjustmentsToInsert);
        }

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

        await recordAuditLog({
          tx,
          context,
          action: "product.create",
          entityType: "product",
          entityId: insertedProduct.id,
          newValues: {
            title: insertedProduct.title,
            slug: insertedProduct.slug,
            status: insertedProduct.status,
            vendor: insertedProduct.vendor,
            productType: insertedProduct.productType,
          },
        });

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
  .handler(async ({ input, context }) => {
    const existing = await db.query.products.findFirst({
      where: eq(products.id, input.id),
      with: { variants: true },
    });

    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Product not found",
      });
    }

    // Changing options requires variants to be provided to prevent orphaned or inconsistent variant links
    if (input.options !== undefined && input.variants === undefined) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "Variants must be supplied when updating product options",
        data: {
          field: "variants",
          reason: "options_changed_without_variants",
        },
      });
    }

    if (input.variants) {
      if (input.variants.length > MAX_VARIANTS_PER_PRODUCT) {
        throw new ORPCError("UNPROCESSABLE_CONTENT", {
          status: 422,
          message: `Maximum ${MAX_VARIANTS_PER_PRODUCT} variants allowed per product`,
          data: {
            field: "variants",
            max: MAX_VARIANTS_PER_PRODUCT,
            received: input.variants.length,
          },
        });
      }

      // 1. Check for duplicate variant IDs in the payload
      const seenVariantIds = new Set<string>();
      for (const v of input.variants) {
        if (v.id) {
          if (seenVariantIds.has(v.id)) {
            throw new ORPCError("UNPROCESSABLE_CONTENT", {
              status: 422,
              message: `Duplicate variant id '${v.id}' in update payload`,
              data: {
                field: "variants",
                reason: "duplicate_variant_id",
                variantId: v.id,
              },
            });
          }
          seenVariantIds.add(v.id);
        }
      }

      // 2. Validate variant IDs belong to the product being updated, or reject unknown/cross-product IDs
      const existingVariantMap = new Map(
        existing.variants.map((ev) => [ev.id, ev]),
      );
      for (const v of input.variants) {
        if (v.id && !existingVariantMap.has(v.id)) {
          const otherVariant = await db.query.productVariants.findFirst({
            where: eq(productVariants.id, v.id),
          });
          if (otherVariant) {
            throw new ORPCError("UNPROCESSABLE_CONTENT", {
              status: 422,
              message: `Variant '${v.id}' belongs to another product (${otherVariant.productId})`,
              data: {
                field: "variants",
                reason: "variant_not_in_product",
                variantId: v.id,
              },
            });
          } else {
            throw new ORPCError("UNPROCESSABLE_CONTENT", {
              status: 422,
              message: `Unknown variant id '${v.id}'`,
              data: {
                field: "variants",
                reason: "unknown_variant_id",
                variantId: v.id,
              },
            });
          }
        }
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

        let optionsForLinks: Array<{
          name: string;
          values: Array<{ id: string; value: string }>;
        }> | null = null;

        if (input.options !== undefined) {
          await tx
            .delete(productOptions)
            .where(eq(productOptions.productId, input.id));

          optionsForLinks = [];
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
              const insertedValues = await tx
                .insert(productOptionValues)
                .values(
                  opt.values.map((val, valIdx) => ({
                    optionId: insertedOption.id,
                    value: val.trim(),
                    position: valIdx,
                  })),
                )
                .returning();

              optionsForLinks.push({
                name: insertedOption.name,
                values: insertedValues.map((iv) => ({
                  id: iv.id,
                  value: iv.value,
                })),
              });
            }
          }
        }

        let variantsForLinks: Array<{
          id: string;
          title: string;
          optionValues?: Record<string, string>;
        }> | null = null;

        if (input.variants !== undefined) {
          const currentVariants = await tx.query.productVariants.findMany({
            where: eq(productVariants.productId, input.id),
          });

          const inputVariantIdSet = new Set(
            input.variants
              .filter((v): v is typeof v & { id: string } => Boolean(v.id))
              .map((v) => v.id),
          );

          const omittedVariants = currentVariants.filter(
            (cv) => !inputVariantIdSet.has(cv.id),
          );

          if (omittedVariants.length > 0) {
            const omittedIds = omittedVariants.map((ov) => ov.id);

            // 1. Guard against removing variants that have order items (FK RESTRICT)
            const orderItemRef = await tx.query.orderItems.findFirst({
              where: inArray(orderItems.variantId, omittedIds),
            });
            if (orderItemRef) {
              throw new ORPCError("CONFLICT", {
                status: 409,
                message: "Cannot remove variant that has existing orders",
                data: {
                  field: "variants",
                  reason: "variant_has_orders",
                  variantId: orderItemRef.variantId,
                },
              });
            }

            // 2. Guard against removing variants with positive stock
            const positiveStockRef = await tx.query.inventoryLevels.findFirst({
              where: and(
                inArray(inventoryLevels.variantId, omittedIds),
                sql`${inventoryLevels.quantity} > 0`,
              ),
            });
            if (positiveStockRef) {
              throw new ORPCError("CONFLICT", {
                status: 409,
                message:
                  "Cannot remove variant with positive inventory balance",
                data: {
                  field: "variants",
                  reason: "variant_has_inventory",
                  variantId: positiveStockRef.variantId,
                },
              });
            }

            // 3. Guard against removing variants with inventory history in ledger
            const ledgerRef = await tx.query.inventoryAdjustments.findFirst({
              where: inArray(inventoryAdjustments.variantId, omittedIds),
            });
            if (ledgerRef) {
              throw new ORPCError("CONFLICT", {
                status: 409,
                message:
                  "Cannot remove variant with existing inventory history",
                data: {
                  field: "variants",
                  reason: "variant_has_inventory",
                  variantId: ledgerRef.variantId,
                },
              });
            }

            // Safe to delete omitted variants (no orders, no stock, no ledger)
            await tx
              .delete(productVariants)
              .where(inArray(productVariants.id, omittedIds));
          }

          // Reconcile variants: update existing variants in place, insert new ones
          variantsForLinks = [];

          for (const v of input.variants) {
            if (v.id) {
              // Update in place: preserve UUID, ignore initialStock
              const [updated] = await tx
                .update(productVariants)
                .set({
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
                  updatedAt: new Date(),
                })
                .where(eq(productVariants.id, v.id))
                .returning();

              variantsForLinks.push({
                id: updated.id,
                title: updated.title,
                optionValues: v.optionValues,
              });
            } else {
              // Insert new variant
              const [inserted] = await tx
                .insert(productVariants)
                .values({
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
                })
                .returning();

              variantsForLinks.push({
                id: inserted.id,
                title: inserted.title,
                optionValues: v.optionValues,
              });
            }
          }
        }

        if (optionsForLinks !== null || variantsForLinks !== null) {
          if (optionsForLinks === null) {
            const existingOptions = await tx.query.productOptions.findMany({
              where: eq(productOptions.productId, input.id),
              with: { values: true },
            });
            optionsForLinks = existingOptions.map((o) => ({
              name: o.name,
              values: o.values.map((v) => ({ id: v.id, value: v.value })),
            }));
          }

          if (variantsForLinks === null) {
            const existingVariants = await tx.query.productVariants.findMany({
              where: eq(productVariants.productId, input.id),
            });
            variantsForLinks = existingVariants.map((v) => ({
              id: v.id,
              title: v.title,
            }));
          }

          const targetVariantIds = variantsForLinks.map((v) => v.id);
          if (targetVariantIds.length > 0) {
            await tx
              .delete(productVariantOptionValues)
              .where(
                inArray(productVariantOptionValues.variantId, targetVariantIds),
              );

            const links = buildVariantOptionValueLinks(
              optionsForLinks,
              variantsForLinks,
            );
            if (links.length > 0) {
              await tx
                .insert(productVariantOptionValues)
                .values(links)
                .onConflictDoNothing();
            }
          }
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

        const { oldValues, newValues } = computeDiff(
          {
            title: existing.title,
            slug: existing.slug,
            status: existing.status,
            vendor: existing.vendor,
            productType: existing.productType,
          },
          {
            title: updatedProduct.title,
            slug: updatedProduct.slug,
            status: updatedProduct.status,
            vendor: updatedProduct.vendor,
            productType: updatedProduct.productType,
          },
        );

        await recordAuditLog({
          tx,
          context,
          action: "product.update",
          entityType: "product",
          entityId: updatedProduct.id,
          oldValues,
          newValues,
        });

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
  .handler(async ({ input, context }) => {
    return await runMutationTx(async (tx) => {
      const existing = await tx.query.products.findFirst({
        where: eq(products.id, input.id),
      });

      if (!existing) {
        throw new ORPCError("NOT_FOUND", {
          message: "Product not found",
        });
      }

      const archivedList = await tx
        .update(products)
        .set({
          status: "archived",
          updatedAt: new Date(),
        })
        .where(eq(products.id, input.id))
        .returning();

      const archived = archivedList[0];

      await recordAuditLog({
        tx,
        context,
        action: "product.archive",
        entityType: "product",
        entityId: archived.id,
        oldValues: { status: existing.status },
        newValues: { status: "archived" },
      });

      return {
        id: archived.id,
        title: archived.title,
        slug: archived.slug,
        status: archived.status,
        createdAt: archived.createdAt,
        updatedAt: archived.updatedAt,
      };
    });
  });

export const deleteProduct = requireCatalogWrite
  .input(DeleteProductInputSchema)
  .output(ProductMutationOutputSchema)
  .handler(async ({ input, context }) => {
    return await runMutationTx(async (tx) => {
      const existing = await tx.query.products.findFirst({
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

      const deletedList = await tx
        .delete(products)
        .where(eq(products.id, input.id))
        .returning();

      if (deletedList.length === 0) {
        throw new ORPCError("NOT_FOUND", {
          message: "Product not found",
        });
      }
      const deleted = deletedList[0];

      await recordAuditLog({
        tx,
        context,
        action: "product.delete",
        entityType: "product",
        entityId: deleted.id,
        oldValues: {
          title: deleted.title,
          slug: deleted.slug,
          status: deleted.status,
        },
        newValues: null,
      });

      return {
        id: deleted.id,
        title: deleted.title,
        slug: deleted.slug,
        status: deleted.status,
        createdAt: deleted.createdAt,
        updatedAt: deleted.updatedAt,
      };
    });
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
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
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
