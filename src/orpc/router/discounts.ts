import { ORPCError } from "@orpc/server";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import { discounts, discountUsageRecords } from "@/db/schema.ts";
import { requireModule } from "@/orpc/procedure.ts";
import type { DiscountStatus } from "@/orpc/schema/discount.ts";
import {
  CreateDiscountInputSchema,
  DiscountItemSchema,
  discountStatusOf,
  GetDiscountInputSchema,
  ListDiscountsInputSchema,
  ListDiscountsOutputSchema,
  UpdateDiscountInputSchema,
  ValidateCouponCodeInputSchema,
  ValidateCouponCodeOutputSchema,
} from "@/orpc/schema/discount.ts";

export const escapeLikePattern = (str: string): string =>
  str.replace(/[%_\\]/g, "\\$&");

const handleDatabaseError = (error: unknown): never => {
  if (typeof error === "object" && error !== null && "code" in error) {
    const pgError = error as {
      code: string;
      constraint?: string;
      detail?: string;
    };
    if (pgError.code === "23505") {
      const constraint = pgError.constraint ?? "";
      if (
        constraint === "discounts_code_lower_unique" ||
        constraint.includes("code")
      ) {
        throw new ORPCError("CONFLICT", {
          message: "A discount with this code already exists",
          data: { field: "code" },
        });
      }
      throw new ORPCError("CONFLICT", {
        message: "Unique constraint violation",
      });
    }
  }
  throw error;
};

export const listDiscounts = requireModule("discounts")
  .input(ListDiscountsInputSchema)
  .output(ListDiscountsOutputSchema)
  .handler(async ({ input }) => {
    const { q, type, status, page, limit } = input;
    const offset = (page - 1) * limit;
    const now = new Date();

    const conditions = [];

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
      FROM ${discountUsageRecords}
      WHERE ${discountUsageRecords.discountId} = ${discounts.id}
    )`;

    const rows = await db
      .select({
        id: discounts.id,
        title: discounts.title,
        code: discounts.code,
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
      FROM ${discountUsageRecords}
      WHERE ${discountUsageRecords.discountId} = ${discounts.id}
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
  .input(CreateDiscountInputSchema)
  .output(DiscountItemSchema)
  .handler(async ({ input }) => {
    try {
      const cleanCode = input.code.trim().toUpperCase();

      const [inserted] = await db
        .insert(discounts)
        .values({
          title: input.title.trim(),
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
          startDate: new Date(input.startDate),
          endDate: input.endDate ? new Date(input.endDate) : null,
        })
        .returning();

      const computedStatus = discountStatusOf({
        isActive: inserted.isActive,
        startDate: inserted.startDate,
        endDate: inserted.endDate,
      });

      return {
        id: inserted.id,
        title: inserted.title,
        code: inserted.code,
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
    } catch (error) {
      return handleDatabaseError(error);
    }
  });

export const updateDiscount = requireModule("discounts")
  .input(UpdateDiscountInputSchema)
  .output(DiscountItemSchema)
  .handler(async ({ input }) => {
    try {
      const existing = await db.query.discounts.findFirst({
        where: (t, { eq: opEq }) => opEq(t.id, input.id),
      });

      if (!existing) {
        throw new ORPCError("NOT_FOUND", {
          message: "Discount not found",
        });
      }

      const updateData: Partial<typeof discounts.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (input.title !== undefined) updateData.title = input.title.trim();
      if (input.code !== undefined)
        updateData.code = input.code.trim().toUpperCase();
      if (input.type !== undefined) updateData.type = input.type;
      if (input.value !== undefined) updateData.value = input.value.toFixed(2);
      if (input.appliesTo !== undefined) updateData.appliesTo = input.appliesTo;
      if (input.targetIds !== undefined) updateData.targetIds = input.targetIds;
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
        updateData.startDate = new Date(input.startDate);
      if (input.endDate !== undefined)
        updateData.endDate = input.endDate ? new Date(input.endDate) : null;

      const [updated] = await db
        .update(discounts)
        .set(updateData)
        .where(eq(discounts.id, input.id))
        .returning();

      const [usageRecord] = await db
        .select({ count: count() })
        .from(discountUsageRecords)
        .where(eq(discountUsageRecords.discountId, updated.id));

      const timesUsed = Number(usageRecord.count);

      const computedStatus = discountStatusOf({
        isActive: updated.isActive,
        startDate: updated.startDate,
        endDate: updated.endDate,
      });

      return {
        id: updated.id,
        title: updated.title,
        code: updated.code,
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
    } catch (error) {
      return handleDatabaseError(error);
    }
  });

export const deleteDiscount = requireModule("discounts")
  .input(GetDiscountInputSchema)
  .handler(async ({ input }) => {
    const existing = await db.query.discounts.findFirst({
      where: (t, { eq: opEq }) => opEq(t.id, input.id),
    });

    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Discount not found",
      });
    }

    await db.delete(discounts).where(eq(discounts.id, input.id));

    return {
      success: true,
      id: input.id,
    };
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

    if (!discount) {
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

    // Check minimum requirements
    if (discount.minRequirementType === "minimum_amount") {
      const minAmount = Number(discount.minRequirementValue ?? 0);
      if (input.cartSubtotal < minAmount) {
        throw new ORPCError("BAD_REQUEST", {
          message: `Minimum order amount of ${minAmount} is required`,
          data: { code: "MIN_SPEND_NOT_MET" },
        });
      }
    } else if (discount.minRequirementType === "minimum_quantity") {
      const minQuantity = Number(discount.minRequirementValue ?? 0);
      if (input.cartQuantity < minQuantity) {
        throw new ORPCError("BAD_REQUEST", {
          message: `Minimum item quantity of ${minQuantity} is required`,
          data: { code: "MIN_QUANTITY_NOT_MET" },
        });
      }
    }

    // Calculate discount amount
    const val = Number(discount.value);
    let discountAmount = 0;

    if (discount.type === "percentage") {
      discountAmount = input.cartSubtotal * (val / 100);
    } else if (discount.type === "fixed_amount") {
      discountAmount = Math.min(input.cartSubtotal, val);
    } else {
      discountAmount = 0;
    }

    return {
      valid: true,
      discount: {
        id: discount.id,
        title: discount.title,
        code: discount.code,
        type: discount.type,
        value: discount.value,
        discountAmount: discountAmount.toFixed(2),
      },
    };
  });

export const discountsRouter = {
  list: listDiscounts,
  get: getDiscount,
  create: createDiscount,
  update: updateDiscount,
  delete: deleteDiscount,
  validateCouponCode,
};
