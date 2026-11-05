import { ORPCError, os } from "@orpc/server";
import { and, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  collectionProducts,
  discounts,
  discountUsageRecords,
} from "@/db/schema.ts";
import {
  computeDiff,
  recordAuditLog,
  runMutationTx,
} from "@/orpc/audit-helper.ts";
import { handleDiscountDbError } from "@/orpc/db-error.ts";
import { requireModule } from "@/orpc/procedure.ts";
import { evaluateCartPromotions } from "@/orpc/router/automatic-discounts.ts";
import type { DiscountStatus } from "@/orpc/schema/discount.ts";
import {
  CreateDiscountInputSchema,
  DiscountItemSchema,
  discountStatusOf,
  GetDiscountInputSchema,
  ListDiscountsInputSchema,
  ListDiscountsOutputSchema,
  parseDiscountEndDate,
  parseDiscountStartDate,
  UpdateDiscountInputSchema,
  ValidateCouponCodeInputSchema,
  ValidateCouponCodeOutputSchema,
} from "@/orpc/schema/discount.ts";

export const escapeLikePattern = (str: string): string =>
  str.replace(/[%_\\]/g, "\\$&");

/**
 * Translates Zod code validation errors on discount creation/update to typed 422 UNPROCESSABLE_CONTENT.
 */
const discountCodeValidationMiddleware = os.middleware(async ({ next }) => {
  try {
    return await next();
  } catch (err) {
    if (err instanceof ORPCError && err.code === "BAD_REQUEST") {
      const data = err.data as
        | {
            issues?: Array<{
              path?: unknown[];
              message?: string;
              params?: { code?: string };
            }>;
          }
        | undefined;
      const codeIssue = data?.issues?.find(
        (i) => i.path?.includes("code") && i.params?.code,
      );
      if (codeIssue && codeIssue.params?.code) {
        const reason = codeIssue.params.code;
        const message =
          reason === "code_not_allowed"
            ? "Automatic promotion cannot have a coupon code"
            : "Coupon code is required for non-automatic discount vouchers";

        throw new ORPCError("UNPROCESSABLE_CONTENT", {
          status: 422,
          message,
          data: { field: "code", reason },
        });
      }
    }
    throw err;
  }
});

export const listDiscounts = requireModule("discounts")
  .input(ListDiscountsInputSchema)
  .output(ListDiscountsOutputSchema)
  .handler(async ({ input }) => {
    const { q, type, status, page, limit } = input;
    const offset = (page - 1) * limit;
    const now = new Date();

    const conditions = [];

    // listDiscounts only returns coupon vouchers, excluding automatic promotions
    conditions.push(eq(discounts.isAutomatic, false));

    if (q && q.trim()) {
      const pattern = `%${escapeLikePattern(q.trim())}%`;
      conditions.push(
        or(ilike(discounts.title, pattern), ilike(discounts.code, pattern))!,
      );
    }

    if (type) {
      conditions.push(eq(discounts.type, type));
    }

    // Filter status dynamically in SQL
    if (status === "disabled") {
      conditions.push(eq(discounts.isActive, false));
    } else if (status === "scheduled") {
      conditions.push(
        and(eq(discounts.isActive, true), sql`${discounts.startDate} > ${now}`),
      );
    } else if (status === "expired") {
      conditions.push(
        and(
          eq(discounts.isActive, true),
          sql`${discounts.endDate} IS NOT NULL`,
          sql`${discounts.endDate} < ${now}`,
        ),
      );
    } else if (status === "active") {
      conditions.push(
        and(
          eq(discounts.isActive, true),
          sql`${discounts.startDate} <= ${now}`,
          or(
            sql`${discounts.endDate} IS NULL`,
            sql`${discounts.endDate} >= ${now}`,
          ),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRecord] = await db
      .select({ total: count() })
      .from(discounts)
      .where(whereClause);

    const total = Number(totalRecord.total);
    const totalPages = Math.ceil(total / limit) || 1;

    const timesUsedSql = sql<number>`(
      SELECT count(*)::int
      FROM "discount_usage_records"
      WHERE "discount_usage_records"."discount_id" = "discounts"."id"
    )`;

    const rows = await db
      .select({
        id: discounts.id,
        title: discounts.title,
        code: discounts.code,
        isAutomatic: discounts.isAutomatic,
        type: discounts.type,
        value: discounts.value,
        appliesTo: discounts.appliesTo,
        targetIds: discounts.targetIds,
        minRequirementType: discounts.minRequirementType,
        minRequirementValue: discounts.minRequirementValue,
        usageLimitTotal: discounts.usageLimitTotal,
        usageLimitPerCustomer: discounts.usageLimitPerCustomer,
        isActive: discounts.isActive,
        startDate: discounts.startDate,
        endDate: discounts.endDate,
        createdAt: discounts.createdAt,
        updatedAt: discounts.updatedAt,
        timesUsed: timesUsedSql,
      })
      .from(discounts)
      .where(whereClause)
      .orderBy(desc(discounts.createdAt))
      .limit(limit)
      .offset(offset);

    const items = rows.map((r) => {
      const computedStatus: DiscountStatus = discountStatusOf(
        {
          isActive: r.isActive,
          startDate: r.startDate,
          endDate: r.endDate,
        },
        now,
      );

      return {
        id: r.id,
        title: r.title,
        code: r.code,
        isAutomatic: r.isAutomatic,
        type: r.type,
        value: r.value,
        appliesTo: r.appliesTo,
        targetIds: r.targetIds,
        minRequirementType: r.minRequirementType,
        minRequirementValue: r.minRequirementValue,
        usageLimitTotal: r.usageLimitTotal,
        usageLimitPerCustomer: r.usageLimitPerCustomer,
        isActive: r.isActive,
        status: computedStatus,
        timesUsed: Number(r.timesUsed),
        startDate: r.startDate.toISOString(),
        endDate: r.endDate ? r.endDate.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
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

export const getDiscount = requireModule("discounts")
  .input(GetDiscountInputSchema)
  .output(DiscountItemSchema)
  .handler(async ({ input }) => {
    const timesUsedSql = sql<number>`(
      SELECT count(*)::int
      FROM "discount_usage_records"
      WHERE "discount_usage_records"."discount_id" = "discounts"."id"
    )`;

    const record = await db.query.discounts.findFirst({
      where: (t, { eq: opEq }) => opEq(t.id, input.id),
      extras: {
        timesUsed: timesUsedSql.as("times_used"),
      },
    });

    if (!record) {
      throw new ORPCError("NOT_FOUND", {
        message: "Discount not found",
      });
    }

    const computedStatus = discountStatusOf({
      isActive: record.isActive,
      startDate: record.startDate,
      endDate: record.endDate,
    });

    return {
      id: record.id,
      title: record.title,
      code: record.code,
      isAutomatic: record.isAutomatic,
      type: record.type,
      value: record.value,
      appliesTo: record.appliesTo,
      targetIds: record.targetIds,
      minRequirementType: record.minRequirementType,
      minRequirementValue: record.minRequirementValue,
      usageLimitTotal: record.usageLimitTotal,
      usageLimitPerCustomer: record.usageLimitPerCustomer,
      isActive: record.isActive,
      status: computedStatus,
      timesUsed: Number((record as any).timesUsed ?? 0),
      startDate: record.startDate.toISOString(),
      endDate: record.endDate ? record.endDate.toISOString() : null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  });

export const createDiscount = requireModule("discounts")
  .use(discountCodeValidationMiddleware)
  .input(CreateDiscountInputSchema)
  .output(DiscountItemSchema)
  .handler(async ({ input, context }) => {
    try {
      return await runMutationTx(async (tx) => {
        const cleanCode = input.isAutomatic
          ? null
          : (input.code?.trim().toUpperCase() ?? null);

        const [inserted] = await tx
          .insert(discounts)
          .values({
            title: input.title.trim(),
            isAutomatic: input.isAutomatic,
            code: cleanCode,
            type: input.type,
            value: input.value.toFixed(2),
            appliesTo: input.appliesTo,
            targetIds: input.targetIds,
            minRequirementType: input.minRequirementType,
            minRequirementValue: input.minRequirementValue.toFixed(2),
            usageLimitTotal: input.usageLimitTotal ?? null,
            usageLimitPerCustomer: input.usageLimitPerCustomer ?? null,
            isActive: input.isActive,
            startDate: parseDiscountStartDate(input.startDate),
            endDate: input.endDate ? parseDiscountEndDate(input.endDate) : null,
          })
          .returning();

        await recordAuditLog({
          tx,
          context,
          action: "discount.create",
          entityType: "discount",
          entityId: inserted.id,
          newValues: {
            title: inserted.title,
            code: inserted.code,
            isAutomatic: inserted.isAutomatic,
            type: inserted.type,
            value: inserted.value,
            isActive: inserted.isActive,
          },
        });

        const computedStatus = discountStatusOf({
          isActive: inserted.isActive,
          startDate: inserted.startDate,
          endDate: inserted.endDate,
        });

        return {
          id: inserted.id,
          title: inserted.title,
          code: inserted.code,
          isAutomatic: inserted.isAutomatic,
          type: inserted.type,
          value: inserted.value,
          appliesTo: inserted.appliesTo,
          targetIds: inserted.targetIds,
          minRequirementType: inserted.minRequirementType,
          minRequirementValue: inserted.minRequirementValue,
          usageLimitTotal: inserted.usageLimitTotal,
          usageLimitPerCustomer: inserted.usageLimitPerCustomer,
          isActive: inserted.isActive,
          status: computedStatus,
          timesUsed: 0,
          startDate: inserted.startDate.toISOString(),
          endDate: inserted.endDate ? inserted.endDate.toISOString() : null,
          createdAt: inserted.createdAt.toISOString(),
          updatedAt: inserted.updatedAt.toISOString(),
        };
      });
    } catch (error) {
      return handleDiscountDbError(error);
    }
  });

export const updateDiscount = requireModule("discounts")
  .use(discountCodeValidationMiddleware)
  .input(UpdateDiscountInputSchema)
  .output(DiscountItemSchema)
  .handler(async ({ input, context }) => {
    try {
      return await db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(discounts)
          .where(eq(discounts.id, input.id))
          .for("update");

        const existing = rows[0] as typeof discounts.$inferSelect | undefined;
        if (!existing) {
          throw new ORPCError("NOT_FOUND", {
            message: "Discount not found",
          });
        }

        const effectiveIsAutomatic =
          input.isAutomatic !== undefined
            ? input.isAutomatic
            : existing.isAutomatic;

        let effectiveCode = existing.code;
        if (input.code !== undefined) {
          effectiveCode =
            input.code === null || input.code.trim() === ""
              ? null
              : input.code.trim().toUpperCase();
        }

        if (effectiveIsAutomatic && effectiveCode !== null) {
          throw new ORPCError("UNPROCESSABLE_CONTENT", {
            status: 422,
            message: "Automatic promotion cannot have a coupon code",
            data: { field: "code", reason: "code_not_allowed" },
          });
        }

        if (!effectiveIsAutomatic && effectiveCode === null) {
          throw new ORPCError("UNPROCESSABLE_CONTENT", {
            status: 422,
            message:
              "Coupon code is required for non-automatic discount vouchers",
            data: { field: "code", reason: "code_required" },
          });
        }

        const updateData: Partial<typeof discounts.$inferInsert> = {
          updatedAt: new Date(),
        };

        if (input.title !== undefined) updateData.title = input.title.trim();
        if (input.isAutomatic !== undefined)
          updateData.isAutomatic = input.isAutomatic;
        if (input.code !== undefined || input.isAutomatic !== undefined)
          updateData.code = effectiveCode;
        if (input.type !== undefined) updateData.type = input.type;
        if (input.value !== undefined)
          updateData.value = input.value.toFixed(2);
        if (input.appliesTo !== undefined)
          updateData.appliesTo = input.appliesTo;
        if (input.targetIds !== undefined)
          updateData.targetIds = input.targetIds;
        if (input.minRequirementType !== undefined)
          updateData.minRequirementType = input.minRequirementType;
        if (input.minRequirementValue !== undefined)
          updateData.minRequirementValue = (
            input.minRequirementValue ?? 0
          ).toFixed(2);
        if (input.usageLimitTotal !== undefined)
          updateData.usageLimitTotal = input.usageLimitTotal;
        if (input.usageLimitPerCustomer !== undefined)
          updateData.usageLimitPerCustomer = input.usageLimitPerCustomer;
        if (input.isActive !== undefined) updateData.isActive = input.isActive;
        if (input.startDate !== undefined)
          updateData.startDate = parseDiscountStartDate(input.startDate);
        if (input.endDate !== undefined)
          updateData.endDate = input.endDate
            ? parseDiscountEndDate(input.endDate)
            : null;

        const [updated] = await tx
          .update(discounts)
          .set(updateData)
          .where(eq(discounts.id, input.id))
          .returning();

        const [usageRecord] = await tx
          .select({ count: count() })
          .from(discountUsageRecords)
          .where(eq(discountUsageRecords.discountId, updated.id));

        const timesUsed = Number(usageRecord.count);

        const computedStatus = discountStatusOf({
          isActive: updated.isActive,
          startDate: updated.startDate,
          endDate: updated.endDate,
        });

        const { oldValues, newValues } = computeDiff(
          {
            title: existing.title,
            code: existing.code,
            isAutomatic: existing.isAutomatic,
            type: existing.type,
            value: existing.value,
            isActive: existing.isActive,
          },
          {
            title: updated.title,
            code: updated.code,
            isAutomatic: updated.isAutomatic,
            type: updated.type,
            value: updated.value,
            isActive: updated.isActive,
          },
        );

        await recordAuditLog({
          tx,
          context,
          action: "discount.update",
          entityType: "discount",
          entityId: updated.id,
          oldValues,
          newValues,
        });

        return {
          id: updated.id,
          title: updated.title,
          code: updated.code,
          isAutomatic: updated.isAutomatic,
          type: updated.type,
          value: updated.value,
          appliesTo: updated.appliesTo,
          targetIds: updated.targetIds,
          minRequirementType: updated.minRequirementType,
          minRequirementValue: updated.minRequirementValue,
          usageLimitTotal: updated.usageLimitTotal,
          usageLimitPerCustomer: updated.usageLimitPerCustomer,
          isActive: updated.isActive,
          status: computedStatus,
          timesUsed,
          startDate: updated.startDate.toISOString(),
          endDate: updated.endDate ? updated.endDate.toISOString() : null,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        };
      });
    } catch (error) {
      return handleDiscountDbError(error);
    }
  });

export const deleteDiscount = requireModule("discounts")
  .input(GetDiscountInputSchema)
  .handler(async ({ input, context }) => {
    return await runMutationTx(async (tx) => {
      const existing = await tx.query.discounts.findFirst({
        where: (t, { eq: opEq }) => opEq(t.id, input.id),
      });

      if (!existing) {
        throw new ORPCError("NOT_FOUND", {
          message: "Discount not found",
        });
      }

      await tx.delete(discounts).where(eq(discounts.id, input.id));

      await recordAuditLog({
        tx,
        context,
        action: "discount.delete",
        entityType: "discount",
        entityId: input.id,
        oldValues: {
          title: existing.title,
          code: existing.code,
          isAutomatic: existing.isAutomatic,
          type: existing.type,
          value: existing.value,
        },
        newValues: null,
      });

      return {
        success: true,
        id: input.id,
      };
    });
  });

export const validateCouponCode = requireModule("discounts")
  .input(ValidateCouponCodeInputSchema)
  .output(ValidateCouponCodeOutputSchema)
  .handler(async ({ input }) => {
    const cleanCode = input.code.trim().toUpperCase();
    const now = new Date();

    const discount = await db.query.discounts.findFirst({
      where: sql`lower(${discounts.code}) = lower(${cleanCode})`,
    });

    if (!discount || discount.isAutomatic) {
      throw new ORPCError("NOT_FOUND", {
        message: "Invalid coupon code",
        data: { code: "COUPON_NOT_FOUND" },
      });
    }

    const status = discountStatusOf(
      {
        isActive: discount.isActive,
        startDate: discount.startDate,
        endDate: discount.endDate,
      },
      now,
    );

    if (status === "disabled") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Coupon is not active",
        data: { code: "COUPON_DISABLED" },
      });
    }

    if (status === "scheduled") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Coupon is not yet active",
        data: { code: "COUPON_NOT_STARTED" },
      });
    }

    if (status === "expired") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Coupon has expired",
        data: { code: "COUPON_EXPIRED" },
      });
    }

    // Check total usage limit
    const [totalUsageRecord] = await db
      .select({ total: count() })
      .from(discountUsageRecords)
      .where(eq(discountUsageRecords.discountId, discount.id));

    const totalUsed = Number(totalUsageRecord.total);
    if (
      discount.usageLimitTotal !== null &&
      totalUsed >= discount.usageLimitTotal
    ) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Coupon usage limit reached",
        data: { code: "VOUCHER_EXHAUSTED" },
      });
    }

    // Check per customer usage limit
    if (
      discount.usageLimitPerCustomer !== null &&
      (input.customerId || input.customerEmail)
    ) {
      const customerConditions = [];
      if (input.customerId) {
        customerConditions.push(
          eq(discountUsageRecords.customerId, input.customerId),
        );
      }
      if (input.customerEmail) {
        customerConditions.push(
          eq(discountUsageRecords.customerEmail, input.customerEmail),
        );
      }

      const [customerUsageRecord] = await db
        .select({ total: count() })
        .from(discountUsageRecords)
        .where(
          and(
            eq(discountUsageRecords.discountId, discount.id),
            or(...customerConditions),
          ),
        );

      const customerUsed = Number(customerUsageRecord.total);
      if (customerUsed >= discount.usageLimitPerCustomer) {
        throw new ORPCError("BAD_REQUEST", {
          message: "You have reached the usage limit for this coupon",
          data: { code: "CUSTOMER_USAGE_EXCEEDED" },
        });
      }
    }

    // Determine cart subtotal and quantity:
    // If items are provided, they are the authoritative ground truth for both
    // eligibility and scoping. input.cartSubtotal/cartQuantity are only used
    // on legacy calls where items are omitted.
    const hasItems = Boolean(input.items && input.items.length > 0);
    const cartSubtotal = hasItems
      ? input.items!.reduce((sum, item) => sum + item.price * item.quantity, 0)
      : input.cartSubtotal;
    const cartQuantity = hasItems
      ? input.items!.reduce((sum, item) => sum + item.quantity, 0)
      : input.cartQuantity;

    // Check minimum requirements (evaluated on WHOLE CART)
    if (discount.minRequirementType === "minimum_amount") {
      const minAmount = Number(discount.minRequirementValue ?? 0);
      if (cartSubtotal < minAmount) {
        throw new ORPCError("BAD_REQUEST", {
          message: `Minimum order amount of ${minAmount} is required`,
          data: { code: "MIN_SPEND_NOT_MET" },
        });
      }
    } else if (discount.minRequirementType === "minimum_quantity") {
      const minQuantity = Number(discount.minRequirementValue ?? 0);
      if (cartQuantity < minQuantity) {
        throw new ORPCError("BAD_REQUEST", {
          message: `Minimum item quantity of ${minQuantity} is required`,
          data: { code: "MIN_QUANTITY_NOT_MET" },
        });
      }
    }

    // Target scoping: determine eligibleSubtotal for calculation
    let eligibleSubtotal = cartSubtotal;
    const appliesTo =
      (discount as { appliesTo?: typeof discount.appliesTo }).appliesTo ??
      "all_products";

    if (appliesTo === "all_products") {
      if (input.items && input.items.length > 0) {
        eligibleSubtotal = input.items.reduce(
          (sum, item) => sum + item.price * item.quantity,
          0,
        );
      } else {
        eligibleSubtotal = cartSubtotal;
      }
    } else if (appliesTo === "specific_products") {
      if (!input.items || input.items.length === 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Cart items are required to validate a targeted coupon",
          data: { code: "CART_ITEMS_REQUIRED" },
        });
      }
      const targetSet = new Set(discount.targetIds);
      const matchingItems = input.items.filter((it) =>
        targetSet.has(it.productId),
      );
      if (matchingItems.length === 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Coupon is not applicable to any items in your cart",
          data: { code: "COUPON_NOT_APPLICABLE" },
        });
      }
      eligibleSubtotal = matchingItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
      );
    } else {
      // appliesTo === "specific_collections"
      if (!input.items || input.items.length === 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Cart items are required to validate a targeted coupon",
          data: { code: "CART_ITEMS_REQUIRED" },
        });
      }
      const productIds = Array.from(
        new Set(input.items.map((it) => it.productId)),
      );
      const productCollections =
        productIds.length > 0
          ? await db
              .select({
                productId: collectionProducts.productId,
                collectionId: collectionProducts.collectionId,
              })
              .from(collectionProducts)
              .where(inArray(collectionProducts.productId, productIds))
          : [];

      const productToCollectionsMap = new Map<string, Set<string>>();
      for (const pc of productCollections) {
        let colSet = productToCollectionsMap.get(pc.productId);
        if (!colSet) {
          colSet = new Set();
          productToCollectionsMap.set(pc.productId, colSet);
        }
        colSet.add(pc.collectionId);
      }

      const targetSet = new Set(discount.targetIds);
      const matchingItems = input.items.filter((it) => {
        const colSet = productToCollectionsMap.get(it.productId);
        if (!colSet) return false;
        for (const cId of colSet) {
          if (targetSet.has(cId)) return true;
        }
        return false;
      });

      if (matchingItems.length === 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Coupon is not applicable to any items in your cart",
          data: { code: "COUPON_NOT_APPLICABLE" },
        });
      }
      eligibleSubtotal = matchingItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
      );
    }

    // Calculate discount amount based strictly on eligibleSubtotal
    const val = Number(discount.value);
    let discountAmount = 0;

    if (discount.type === "percentage") {
      discountAmount = eligibleSubtotal * (val / 100);
    } else if (discount.type === "fixed_amount") {
      discountAmount = Math.min(eligibleSubtotal, val);
    } else {
      discountAmount = 0;
    }

    return {
      valid: true,
      discount: {
        id: discount.id,
        title: discount.title,
        code: discount.code!,
        type: discount.type,
        value: discount.value,
        discountAmount: discountAmount.toFixed(2),
        appliesTo: discount.appliesTo,
      },
    };
  });

export { evaluateCartPromotions };

export const discountsRouter = {
  list: listDiscounts,
  get: getDiscount,
  create: createDiscount,
  update: updateDiscount,
  delete: deleteDiscount,
  validateCouponCode,
  evaluateCartPromotions,
};
