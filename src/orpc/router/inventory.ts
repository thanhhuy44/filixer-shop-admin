import { ORPCError } from "@orpc/server";
import { and, asc, count, desc, eq, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  inventoryAdjustments,
  inventoryLevels,
  locations,
  productMedia,
  products,
  productVariants,
} from "@/db/schema.ts";
import { recordAuditLog } from "@/orpc/audit-helper.ts";
import { requireInventoryWrite, requireModule } from "@/orpc/procedure.ts";
import {
  AdjustLevelInputSchema,
  AdjustLevelOutputSchema,
  CreateLocationInputSchema,
  ListAdjustmentsInputSchema,
  ListAdjustmentsOutputSchema,
  ListInventoryLevelsInputSchema,
  ListInventoryLevelsOutputSchema,
  ListLocationsOutputSchema,
  LocationSchema,
  LOW_STOCK_THRESHOLD,
  TransferStockInputSchema,
  TransferStockOutputSchema,
} from "@/orpc/schema/inventory.ts";
import { unaccentIlike } from "@/orpc/search.ts";

export type InventoryQueryDatabase = Omit<typeof db, "$client">;

/**
 * One image per inventory row: the variant's own media first, then a
 * product-level image (`variant_id IS NULL`). Built with the query builder
 * instead of a raw `sql` fragment interpolating table objects, so every column
 * keeps its own alias and the statement stays parameterized (TASK-15.1; same
 * bug class as #199).
 */
export const buildInventoryImageUrlSubquery = (
  database: InventoryQueryDatabase = db,
) =>
  database
    .select({ url: productMedia.url })
    .from(productMedia)
    .where(
      or(
        eq(productMedia.variantId, productVariants.id),
        and(
          eq(productMedia.productId, products.id),
          isNull(productMedia.variantId),
        ),
      ),
    )
    .orderBy(
      sql`CASE WHEN ${productMedia.variantId} = ${productVariants.id} THEN 0 ELSE 1 END`,
      asc(productMedia.position),
    )
    .limit(1);

export const escapeLikePattern = (str: string): string =>
  str.replace(/[%_\\]/g, "\\$&");

export const listLocations = requireModule("inventory")
  .output(ListLocationsOutputSchema)
  .handler(async () => {
    const records = await db.query.locations.findMany({
      orderBy: [desc(locations.createdAt)],
    });

    return records.map((loc) => ({
      id: loc.id,
      name: loc.name,
      addressLine1: loc.addressLine1 ?? null,
      addressLine2: loc.addressLine2 ?? null,
      city: loc.city ?? null,
      country: loc.country,
      isActive: loc.isActive,
      isFulfillmentOrigin: loc.isFulfillmentOrigin,
      createdAt: loc.createdAt.toISOString(),
      updatedAt: loc.updatedAt.toISOString(),
    }));
  });

export const createLocation = requireInventoryWrite
  .input(CreateLocationInputSchema)
  .output(LocationSchema)
  .handler(async ({ input }) => {
    const [inserted] = await db
      .insert(locations)
      .values({
        name: input.name.trim(),
        addressLine1: input.addressLine1 ?? null,
        addressLine2: input.addressLine2 ?? null,
        city: input.city ?? null,
        country: input.country,
        isFulfillmentOrigin: input.isFulfillmentOrigin,
      })
      .returning();

    return {
      id: inserted.id,
      name: inserted.name,
      addressLine1: inserted.addressLine1 ?? null,
      addressLine2: inserted.addressLine2 ?? null,
      city: inserted.city ?? null,
      country: inserted.country,
      isActive: inserted.isActive,
      isFulfillmentOrigin: inserted.isFulfillmentOrigin,
      createdAt: inserted.createdAt.toISOString(),
      updatedAt: inserted.updatedAt.toISOString(),
    };
  });

export const listLevels = requireModule("inventory")
  .input(ListInventoryLevelsInputSchema)
  .output(ListInventoryLevelsOutputSchema)
  .handler(async ({ input }) => {
    const { productId, locationId, q, stockStatus, page, limit } = input;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (locationId) {
      conditions.push(eq(inventoryLevels.locationId, locationId));
    }
    if (productId) {
      conditions.push(eq(productVariants.productId, productId));
    }

    if (q && q.trim()) {
      const pattern = `%${escapeLikePattern(q.trim())}%`;
      conditions.push(
        or(
          unaccentIlike(products.title, pattern),
          unaccentIlike(productVariants.title, pattern),
          unaccentIlike(productVariants.sku, pattern),
          unaccentIlike(productVariants.barcode, pattern),
        )!,
      );
    }

    // In MVP, committed is 0, so available = quantity.
    // Filter stockStatus server-side in SQL.
    if (stockStatus === "out") {
      conditions.push(sql`${inventoryLevels.quantity} <= 0`);
    } else if (stockStatus === "low") {
      conditions.push(
        sql`${inventoryLevels.quantity} > 0 AND ${inventoryLevels.quantity} <= ${LOW_STOCK_THRESHOLD}`,
      );
    } else if (stockStatus === "in") {
      conditions.push(
        sql`${inventoryLevels.quantity} > ${LOW_STOCK_THRESHOLD}`,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRecord] = await db
      .select({ total: count() })
      .from(inventoryLevels)
      .innerJoin(
        productVariants,
        eq(inventoryLevels.variantId, productVariants.id),
      )
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(whereClause);

    const total = Number(totalRecord.total);
    const totalPages = Math.ceil(total / limit) || 1;

    const imageUrlSql = sql<
      string | null
    >`(${buildInventoryImageUrlSubquery()})`;

    const rows = await db
      .select({
        id: inventoryLevels.id,
        variantId: inventoryLevels.variantId,
        locationId: inventoryLevels.locationId,
        productId: products.id,
        productTitle: products.title,
        variantTitle: productVariants.title,
        sku: productVariants.sku,
        barcode: productVariants.barcode,
        quantity: inventoryLevels.quantity,
        updatedAt: inventoryLevels.updatedAt,
        imageUrl: imageUrlSql,
      })
      .from(inventoryLevels)
      .innerJoin(
        productVariants,
        eq(inventoryLevels.variantId, productVariants.id),
      )
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(whereClause)
      .orderBy(sql`${inventoryLevels.updatedAt} desc nulls last`)
      .limit(limit)
      .offset(offset);

    const items = rows.map((r) => {
      // In MVP, orders will be implemented in Phase 7; committed stock is strictly 0.
      const committed = 0;
      const available = r.quantity - committed;
      const variantLabel =
        r.variantTitle &&
        r.variantTitle !== "Default" &&
        r.variantTitle !== "Default Title"
          ? r.variantTitle
          : null;

      return {
        id: r.id,
        variantId: r.variantId,
        locationId: r.locationId,
        productId: r.productId,
        productTitle: r.productTitle,
        imageUrl: r.imageUrl ?? null,
        variantLabel,
        sku: r.sku,
        barcode: r.barcode ?? null,
        quantity: r.quantity,
        committed,
        available,
        updatedAt: r.updatedAt.toISOString(),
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

export const adjustLevel = requireInventoryWrite
  .input(AdjustLevelInputSchema)
  .output(AdjustLevelOutputSchema)
  .handler(async ({ input, context }) => {
    return await db.transaction(async (tx) => {
      const loc = await tx.query.locations.findFirst({
        where: eq(locations.id, input.locationId),
      });
      if (!loc) {
        throw new ORPCError("NOT_FOUND", {
          message: `Location '${input.locationId}' not found`,
        });
      }

      const variant = await tx.query.productVariants.findFirst({
        where: eq(productVariants.id, input.variantId),
      });
      if (!variant) {
        throw new ORPCError("NOT_FOUND", {
          message: `Variant '${input.variantId}' not found`,
        });
      }

      // Ensure inventory_level row exists before locking
      await tx
        .insert(inventoryLevels)
        .values({
          variantId: input.variantId,
          locationId: input.locationId,
          quantity: 0,
        })
        .onConflictDoNothing();

      // Lock row exclusively with SELECT ... FOR UPDATE
      const levels = await tx
        .select()
        .from(inventoryLevels)
        .where(
          and(
            eq(inventoryLevels.variantId, input.variantId),
            eq(inventoryLevels.locationId, input.locationId),
          ),
        )
        .for("update");

      const level = levels[0];

      const newQuantity = level.quantity + input.delta;
      if (newQuantity < 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: `Insufficient stock: requested delta ${input.delta} exceeds current quantity ${level.quantity}`,
          data: { code: "INSUFFICIENT_STOCK" },
        });
      }

      // Update inventory_levels
      await tx
        .update(inventoryLevels)
        .set({
          quantity: newQuantity,
          updatedAt: new Date(),
        })
        .where(eq(inventoryLevels.id, level.id));

      // Append immutable ledger entry
      const [adjustment] = await tx
        .insert(inventoryAdjustments)
        .values({
          variantId: input.variantId,
          locationId: input.locationId,
          staffId: context.staff.id,
          delta: input.delta,
          reason: input.reason,
          note: input.note ?? null,
          previousQuantity: level.quantity,
          newQuantity,
        })
        .returning();

      await recordAuditLog({
        tx,
        context,
        action: "inventory.adjust",
        entityType: "inventory_level",
        entityId: level.id,
        oldValues: {
          quantity: level.quantity,
          locationId: input.locationId,
          variantId: input.variantId,
        },
        newValues: {
          quantity: newQuantity,
          delta: input.delta,
          reason: input.reason,
        },
      });

      return {
        quantity: newQuantity,
        adjustmentId: adjustment.id,
      };
    });
  });

export const transferStock = requireInventoryWrite
  .input(TransferStockInputSchema)
  .output(TransferStockOutputSchema)
  .handler(async ({ input, context }) => {
    return await db.transaction(async (tx) => {
      const variant = await tx.query.productVariants.findFirst({
        where: eq(productVariants.id, input.variantId),
      });
      if (!variant) {
        throw new ORPCError("NOT_FOUND", {
          message: `Variant '${input.variantId}' not found`,
        });
      }

      const [fromLoc, toLoc] = await Promise.all([
        tx.query.locations.findFirst({
          where: eq(locations.id, input.fromLocationId),
        }),
        tx.query.locations.findFirst({
          where: eq(locations.id, input.toLocationId),
        }),
      ]);

      if (!fromLoc) {
        throw new ORPCError("NOT_FOUND", {
          message: `Source location '${input.fromLocationId}' not found`,
        });
      }
      if (!toLoc) {
        throw new ORPCError("NOT_FOUND", {
          message: `Destination location '${input.toLocationId}' not found`,
        });
      }

      // Ensure both level records exist
      await tx
        .insert(inventoryLevels)
        .values([
          {
            variantId: input.variantId,
            locationId: input.fromLocationId,
            quantity: 0,
          },
          {
            variantId: input.variantId,
            locationId: input.toLocationId,
            quantity: 0,
          },
        ])
        .onConflictDoNothing();

      // Deadlock prevention: lock rows in consistent lexicographical order of locationId
      const firstLocId =
        input.fromLocationId < input.toLocationId
          ? input.fromLocationId
          : input.toLocationId;
      const secondLocId =
        input.fromLocationId < input.toLocationId
          ? input.toLocationId
          : input.fromLocationId;

      const [row1] = await tx
        .select()
        .from(inventoryLevels)
        .where(
          and(
            eq(inventoryLevels.variantId, input.variantId),
            eq(inventoryLevels.locationId, firstLocId),
          ),
        )
        .for("update");

      const [row2] = await tx
        .select()
        .from(inventoryLevels)
        .where(
          and(
            eq(inventoryLevels.variantId, input.variantId),
            eq(inventoryLevels.locationId, secondLocId),
          ),
        )
        .for("update");

      const fromLevel = input.fromLocationId === firstLocId ? row1 : row2;
      const toLevel = input.toLocationId === firstLocId ? row1 : row2;

      if (fromLevel.quantity < input.quantity) {
        throw new ORPCError("BAD_REQUEST", {
          message: `Insufficient stock for transfer: requested ${input.quantity}, available ${fromLevel.quantity}`,
          data: { code: "INSUFFICIENT_STOCK" },
        });
      }

      const newFromQuantity = fromLevel.quantity - input.quantity;
      const newToQuantity = toLevel.quantity + input.quantity;

      await tx
        .update(inventoryLevels)
        .set({
          quantity: newFromQuantity,
          updatedAt: new Date(),
        })
        .where(eq(inventoryLevels.id, fromLevel.id));

      await tx
        .update(inventoryLevels)
        .set({
          quantity: newToQuantity,
          updatedAt: new Date(),
        })
        .where(eq(inventoryLevels.id, toLevel.id));

      const referenceId = crypto.randomUUID();

      // Stock transfer = exactly 2 adjustments in the same transaction sharing reference_id
      await tx.insert(inventoryAdjustments).values([
        {
          variantId: input.variantId,
          locationId: input.fromLocationId,
          staffId: context.staff.id,
          delta: -input.quantity,
          reason: "transfer",
          referenceId,
          note: input.note
            ? `Transfer to ${toLoc.name}: ${input.note}`
            : `Transfer to ${toLoc.name}`,
          previousQuantity: fromLevel.quantity,
          newQuantity: newFromQuantity,
        },
        {
          variantId: input.variantId,
          locationId: input.toLocationId,
          staffId: context.staff.id,
          delta: input.quantity,
          reason: "transfer",
          referenceId,
          note: input.note
            ? `Transfer from ${fromLoc.name}: ${input.note}`
            : `Transfer from ${fromLoc.name}`,
          previousQuantity: toLevel.quantity,
          newQuantity: newToQuantity,
        },
      ]);

      await recordAuditLog({
        tx,
        context,
        action: "inventory.transfer",
        entityType: "inventory_level",
        entityId: fromLevel.id,
        oldValues: {
          fromLocationId: input.fromLocationId,
          toLocationId: input.toLocationId,
          variantId: input.variantId,
          fromQuantity: fromLevel.quantity,
          toQuantity: toLevel.quantity,
        },
        newValues: {
          quantityTransferred: input.quantity,
          newFromQuantity,
          newToQuantity,
        },
      });

      return {
        from: {
          locationId: input.fromLocationId,
          quantity: newFromQuantity,
        },
        to: {
          locationId: input.toLocationId,
          quantity: newToQuantity,
        },
        referenceId,
      };
    });
  });

export const listAdjustments = requireModule("inventory")
  .input(ListAdjustmentsInputSchema)
  .output(ListAdjustmentsOutputSchema)
  .handler(async ({ input }) => {
    const { variantId, locationId, referenceId, page, limit } = input;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (variantId) {
      conditions.push(eq(inventoryAdjustments.variantId, variantId));
    }
    if (locationId) {
      conditions.push(eq(inventoryAdjustments.locationId, locationId));
    }
    if (referenceId) {
      conditions.push(eq(inventoryAdjustments.referenceId, referenceId));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRecord] = await db
      .select({ total: count() })
      .from(inventoryAdjustments)
      .where(whereClause);

    const total = Number(totalRecord.total);
    const totalPages = Math.ceil(total / limit) || 1;

    const records = await db.query.inventoryAdjustments.findMany({
      where: whereClause,
      orderBy: [sql`${inventoryAdjustments.createdAt} desc nulls last`],
      limit,
      offset,
    });

    const items = records.map((adj) => ({
      id: adj.id,
      variantId: adj.variantId,
      locationId: adj.locationId,
      staffId: adj.staffId ?? null,
      delta: adj.delta,
      reason: adj.reason,
      note: adj.note ?? null,
      referenceId: adj.referenceId ?? null,
      previousQuantity: adj.previousQuantity,
      newQuantity: adj.newQuantity,
      createdAt: adj.createdAt.toISOString(),
    }));

    return {
      items,
      total,
      page,
      limit,
      totalPages,
    };
  });

export const inventoryRouter = {
  listLocations,
  createLocation,
  listLevels,
  adjustLevel,
  transferStock,
  listAdjustments,
};
