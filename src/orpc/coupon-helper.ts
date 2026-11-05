import { ORPCError } from "@orpc/server";
import { and, count, eq, inArray, or, sql } from "drizzle-orm";

import {
  collectionProducts,
  discounts,
  discountUsageRecords,
} from "@/db/schema.ts";
import type { AuditTx } from "@/orpc/audit-helper.ts";
import { discountStatusOf } from "@/orpc/schema/discount.ts";

export interface RecomputeOrderDiscountItem {
  variantId: string;
  productId: string;
  unitPrice: number;
  quantity: number;
}

export interface RecomputeOrderDiscountParams {
  tx: AuditTx;
  code: string;
  items: RecomputeOrderDiscountItem[];
  customerId?: string | null;
  customerEmail?: string | null;
  now?: Date;
}

export interface RecomputeOrderDiscountResult {
  discount: typeof discounts.$inferSelect;
  totalDiscount: number;
  allocations: number[]; // parallel to items array: allocated discount for each item
}

/**
 * Recomputes order discount entirely on the server based on verified database prices
 * and product/collection relations, enforcing minimum requirements and target scoping.
 * Fails closed (422 UNPROCESSABLE_CONTENT) if the coupon is invalid, expired, or non-applicable.
 */
export const recomputeOrderDiscount = async ({
  tx,
  code,
  items,
  customerId,
  customerEmail,
  now = new Date(),
}: RecomputeOrderDiscountParams): Promise<RecomputeOrderDiscountResult> => {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) {
    throw new ORPCError("UNPROCESSABLE_CONTENT", {
      status: 422,
      message: "Discount code cannot be empty",
      data: { field: "discountCode", reason: "empty_code" },
    });
  }

  // 1. Fetch discount record by code with FOR UPDATE lock on the single discount row.
  // Lock Hierarchy:
  //   1. discounts (locked here during order creation before any usage count queries)
  //   2. orders (locked in status transition procedures like markOrderPaid / cancelOrder / refundOrder)
  //   3. inventory_levels (locked in fulfillOrder / inventory adjustment procedures)
  // In orders.create, only `discounts` is locked (orders/items/records are inserted, inventory is untouched until fulfillment).
  // Locking discounts with `.for("update")` ensures serial execution for concurrent coupon redemptions,
  // preventing race conditions on usageLimitTotal and usageLimitPerCustomer without deadlocks.
  const discountRows = await tx
    .select()
    .from(discounts)
    .where(sql`lower(${discounts.code}) = lower(${cleanCode})`)
    .for("update")
    .limit(1);

  if (discountRows.length === 0 || discountRows[0].isAutomatic) {
    throw new ORPCError("UNPROCESSABLE_CONTENT", {
      status: 422,
      message: "Invalid coupon code",
      data: { field: "discountCode", reason: "coupon_not_found" },
    });
  }

  const discount = discountRows[0];

  // 2. Check discount status (disabled / scheduled / expired)
  const status = discountStatusOf(
    {
      isActive: discount.isActive,
      startDate: discount.startDate,
      endDate: discount.endDate,
    },
    now,
  );

  if (status === "disabled") {
    throw new ORPCError("UNPROCESSABLE_CONTENT", {
      status: 422,
      message: "Coupon is not active",
      data: { field: "discountCode", reason: "coupon_disabled" },
    });
  }

  if (status === "scheduled") {
    throw new ORPCError("UNPROCESSABLE_CONTENT", {
      status: 422,
      message: "Coupon is not yet active",
      data: { field: "discountCode", reason: "coupon_not_started" },
    });
  }

  if (status === "expired") {
    throw new ORPCError("UNPROCESSABLE_CONTENT", {
      status: 422,
      message: "Coupon has expired",
      data: { field: "discountCode", reason: "coupon_expired" },
    });
  }

  // 3. Check total usage limit
  if (discount.usageLimitTotal !== null) {
    const [totalUsageRecord] = await tx
      .select({ total: count() })
      .from(discountUsageRecords)
      .where(eq(discountUsageRecords.discountId, discount.id));

    const totalUsed = Number(totalUsageRecord.total);
    if (totalUsed >= discount.usageLimitTotal) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "Coupon usage limit reached",
        data: { field: "discountCode", reason: "voucher_exhausted" },
      });
    }
  }

  // 4. Check per-customer usage limit
  if (
    discount.usageLimitPerCustomer !== null &&
    (customerId || customerEmail)
  ) {
    const customerConditions = [];
    if (customerId) {
      customerConditions.push(eq(discountUsageRecords.customerId, customerId));
    }
    if (customerEmail) {
      customerConditions.push(
        eq(discountUsageRecords.customerEmail, customerEmail),
      );
    }

    const [customerUsageRecord] = await tx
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
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "You have reached the usage limit for this coupon",
        data: { field: "discountCode", reason: "customer_usage_exceeded" },
      });
    }
  }

  // 5. Compute server cart subtotal and quantity from DB prices
  const cartSubtotal = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const cartQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  // 6. Minimum requirements (evaluated on WHOLE CART)
  if (discount.minRequirementType === "minimum_amount") {
    const minAmount = Number(discount.minRequirementValue ?? 0);
    if (cartSubtotal < minAmount) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: `Minimum order amount of ${minAmount} is required`,
        data: { field: "discountCode", reason: "min_spend_not_met" },
      });
    }
  } else if (discount.minRequirementType === "minimum_quantity") {
    const minQuantity = Number(discount.minRequirementValue ?? 0);
    if (cartQuantity < minQuantity) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: `Minimum item quantity of ${minQuantity} is required`,
        data: { field: "discountCode", reason: "min_quantity_not_met" },
      });
    }
  }

  // 7. Target scoping: determine eligible items & eligibleSubtotal
  let matchingIndices: number[] = [];
  const appliesTo = discount.appliesTo;

  if (appliesTo === "all_products") {
    matchingIndices = items.map((_, idx) => idx);
  } else if (appliesTo === "specific_products") {
    const targetSet = new Set(discount.targetIds);
    matchingIndices = items
      .map((it, idx) => (targetSet.has(it.productId) ? idx : -1))
      .filter((idx) => idx >= 0);

    if (matchingIndices.length === 0) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "Coupon is not applicable to any items in your order",
        data: { field: "discountCode", reason: "coupon_not_applicable" },
      });
    }
  } else {
    // appliesTo === "specific_collections"
    const productIds = Array.from(new Set(items.map((it) => it.productId)));
    const productCollections =
      productIds.length > 0
        ? await tx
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
    matchingIndices = items
      .map((it, idx) => {
        const colSet = productToCollectionsMap.get(it.productId);
        if (!colSet) return -1;
        for (const cId of colSet) {
          if (targetSet.has(cId)) return idx;
        }
        return -1;
      })
      .filter((idx) => idx >= 0);

    if (matchingIndices.length === 0) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "Coupon is not applicable to any items in your order",
        data: { field: "discountCode", reason: "coupon_not_applicable" },
      });
    }
  }

  // 8. Calculate discount amount and item allocations
  const eligibleSubtotal = matchingIndices.reduce(
    (sum, idx) => sum + items[idx].unitPrice * items[idx].quantity,
    0,
  );

  const val = Number(discount.value);
  let totalDiscount = 0;
  const allocations: number[] = items.map(() => 0);

  if (discount.type === "percentage") {
    for (const idx of matchingIndices) {
      const it = items[idx];
      const itemTotal = it.unitPrice * it.quantity;
      const itemAlloc = Math.round(itemTotal * (val / 100) * 100) / 100;
      allocations[idx] = itemAlloc;
      totalDiscount = Math.round((totalDiscount + itemAlloc) * 100) / 100;
    }
  } else if (discount.type === "fixed_amount") {
    totalDiscount = Math.min(eligibleSubtotal, val);
    let allocatedSum = 0;

    for (let i = 0; i < matchingIndices.length; i++) {
      const idx = matchingIndices[i];
      const it = items[idx];
      const itemTotal = it.unitPrice * it.quantity;
      let itemAlloc = 0;

      if (i === matchingIndices.length - 1) {
        // Remainder on last matching item
        itemAlloc = Math.round((totalDiscount - allocatedSum) * 100) / 100;
      } else {
        itemAlloc =
          Math.round(totalDiscount * (itemTotal / eligibleSubtotal) * 100) /
          100;
        allocatedSum = Math.round((allocatedSum + itemAlloc) * 100) / 100;
      }

      allocations[idx] = Math.max(0, itemAlloc);
    }
  } else {
    // free_shipping: voucher doesn't discount line items
    totalDiscount = 0;
  }

  return {
    discount,
    totalDiscount,
    allocations,
  };
};
