import { and, asc, count, eq, inArray, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  collectionProducts,
  discounts,
  discountUsageRecords,
} from "@/db/schema.ts";
import { requireModule } from "@/orpc/procedure.ts";
import type { LineItemDiscountAllocation } from "@/orpc/schema/automatic-discount.ts";
import {
  EvaluateCartPromotionsInputSchema,
  EvaluateCartPromotionsOutputSchema,
} from "@/orpc/schema/automatic-discount.ts";

export const evaluateCartPromotions = requireModule("discounts")
  .input(EvaluateCartPromotionsInputSchema)
  .output(EvaluateCartPromotionsOutputSchema)
  .handler(async ({ input }) => {
    const { items, shippingFee, customerId, customerEmail } = input;

    const cartSubtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    const cartQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

    if (cartSubtotal <= 0) {
      return {
        applied: false,
        discountAmount: "0.00",
        kind: null,
        promotion: null,
        allocations: [],
      };
    }

    // 1. Fetch active automatic promotions valid against DB now()
    const nowSql = sql`now()`;
    const candidates = await db
      .select()
      .from(discounts)
      .where(
        and(
          eq(discounts.isAutomatic, true),
          eq(discounts.isActive, true),
          sql`${discounts.startDate} <= ${nowSql}`,
          or(isNull(discounts.endDate), sql`${discounts.endDate} >= ${nowSql}`),
        ),
      )
      .orderBy(asc(discounts.createdAt), asc(discounts.id));

    if (candidates.length === 0) {
      return {
        applied: false,
        discountAmount: "0.00",
        kind: null,
        promotion: null,
        allocations: [],
      };
    }

    // 2. Pre-fetch collection memberships for all cart products in a single O(1) query
    const productIds = Array.from(new Set(items.map((it) => it.productId)));
    const productCollections = await db
      .select({
        productId: collectionProducts.productId,
        collectionId: collectionProducts.collectionId,
      })
      .from(collectionProducts)
      .where(inArray(collectionProducts.productId, productIds));

    const productToCollectionsMap = new Map<string, Set<string>>();
    for (const pc of productCollections) {
      let colSet = productToCollectionsMap.get(pc.productId);
      if (!colSet) {
        colSet = new Set();
        productToCollectionsMap.set(pc.productId, colSet);
      }
      colSet.add(pc.collectionId);
    }

    // 3. Evaluate each candidate discount
    interface EvaluatedDeal {
      discount: (typeof candidates)[number];
      amount: number;
      kind: "percentage" | "fixed_amount" | "free_shipping";
      eligibleSubtotal: number;
      matchingItems: typeof items;
      isFreeShippingWithoutFee: boolean;
    }

    const evaluatedDeals: EvaluatedDeal[] = [];

    for (const d of candidates) {
      // a. Total usage limit check
      if (d.usageLimitTotal !== null) {
        const [totalUsageRecord] = await db
          .select({ total: count() })
          .from(discountUsageRecords)
          .where(eq(discountUsageRecords.discountId, d.id));

        const totalUsed = Number(totalUsageRecord.total);
        if (totalUsed >= d.usageLimitTotal) {
          continue;
        }
      }

      // b. Per-customer usage limit check
      if (d.usageLimitPerCustomer !== null && (customerId || customerEmail)) {
        const customerConditions = [];
        if (customerId) {
          customerConditions.push(
            eq(discountUsageRecords.customerId, customerId),
          );
        }
        if (customerEmail) {
          customerConditions.push(
            eq(discountUsageRecords.customerEmail, customerEmail),
          );
        }

        const [customerUsageRecord] = await db
          .select({ total: count() })
          .from(discountUsageRecords)
          .where(
            and(
              eq(discountUsageRecords.discountId, d.id),
              or(...customerConditions),
            ),
          );

        const customerUsed = Number(customerUsageRecord.total);
        if (customerUsed >= d.usageLimitPerCustomer) {
          continue;
        }
      }

      // c. Minimum spend & quantity eligibility on WHOLE CART
      if (d.minRequirementType === "minimum_amount") {
        const minAmount = Number(d.minRequirementValue ?? 0);
        if (cartSubtotal < minAmount) {
          continue;
        }
      } else if (d.minRequirementType === "minimum_quantity") {
        const minQuantity = Number(d.minRequirementValue ?? 0);
        if (cartQuantity < minQuantity) {
          continue;
        }
      }

      // d. Target matching: determine matching items for this discount
      let matchingItems: typeof items = [];
      if (d.appliesTo === "all_products") {
        matchingItems = items;
      } else if (d.appliesTo === "specific_products") {
        const targetSet = new Set(d.targetIds);
        matchingItems = items.filter((it) => targetSet.has(it.productId));
      } else {
        const targetSet = new Set(d.targetIds);
        matchingItems = items.filter((it) => {
          const colSet = productToCollectionsMap.get(it.productId);
          if (!colSet) return false;
          for (const cId of colSet) {
            if (targetSet.has(cId)) return true;
          }
          return false;
        });
      }

      if (d.type !== "free_shipping" && matchingItems.length === 0) {
        continue;
      }

      const eligibleSubtotal = matchingItems.reduce(
        (acc, it) => acc + it.price * it.quantity,
        0,
      );

      // e. Calculate deduction amount
      let dealAmount = 0;
      let isFreeShippingWithoutFee = false;

      if (d.type === "percentage") {
        const pct = Number(d.value);
        dealAmount = Math.round(eligibleSubtotal * (pct / 100) * 100) / 100;
      } else if (d.type === "fixed_amount") {
        const val = Number(d.value);
        dealAmount = Math.min(eligibleSubtotal, val);
      } else {
        // free_shipping
        if (shippingFee !== undefined) {
          dealAmount = shippingFee;
        } else {
          dealAmount = 0;
          isFreeShippingWithoutFee = true;
        }
      }

      // If positive benefit or valid free shipping without fee
      if (dealAmount > 0 || isFreeShippingWithoutFee) {
        evaluatedDeals.push({
          discount: d,
          amount: dealAmount,
          kind: d.type,
          eligibleSubtotal,
          matchingItems,
          isFreeShippingWithoutFee,
        });
      }
    }

    if (evaluatedDeals.length === 0) {
      return {
        applied: false,
        discountAmount: "0.00",
        kind: null,
        promotion: null,
        allocations: [],
      };
    }

    // 4. Best Deal Resolution (Single best deal, deterministic tie-breaking)
    const positiveDeals = evaluatedDeals.filter((d) => d.amount > 0);
    let chosenDeal: EvaluatedDeal | null = null;

    if (positiveDeals.length > 0) {
      // Find highest discount amount
      let maxAmount = 0;
      for (const d of positiveDeals) {
        if (d.amount > maxAmount) {
          maxAmount = d.amount;
        }
      }
      // Candidates are already sorted by createdAt ASC, id ASC
      chosenDeal = positiveDeals.find((d) => d.amount === maxAmount) ?? null;
    } else {
      // Only free_shipping without fee exists
      const unpricedFreeShipping = evaluatedDeals.find(
        (d) => d.isFreeShippingWithoutFee,
      );
      if (unpricedFreeShipping && evaluatedDeals.length === 1) {
        chosenDeal = unpricedFreeShipping;
      }
    }

    if (!chosenDeal) {
      return {
        applied: false,
        discountAmount: "0.00",
        kind: null,
        promotion: null,
        allocations: [],
      };
    }

    // 5. Compute line-item allocations
    const allocations: LineItemDiscountAllocation[] = [];

    if (chosenDeal.kind === "percentage") {
      const pct = Number(chosenDeal.discount.value);
      for (const it of chosenDeal.matchingItems) {
        const itemTotal = it.price * it.quantity;
        const itemDiscount = Math.round(itemTotal * (pct / 100) * 100) / 100;
        allocations.push({
          productId: it.productId,
          variantId: it.variantId,
          allocatedAmount: itemDiscount.toFixed(2),
        });
      }
    } else if (chosenDeal.kind === "fixed_amount") {
      const totalEligible = chosenDeal.eligibleSubtotal;
      let allocatedTotal = 0;

      for (let i = 0; i < chosenDeal.matchingItems.length; i++) {
        const it = chosenDeal.matchingItems[i];
        const itemTotal = it.price * it.quantity;
        let itemAlloc = 0;

        if (i === chosenDeal.matchingItems.length - 1) {
          // Put remainder on last matching item
          itemAlloc =
            Math.round((chosenDeal.amount - allocatedTotal) * 100) / 100;
        } else {
          itemAlloc =
            Math.round(chosenDeal.amount * (itemTotal / totalEligible) * 100) /
            100;
          allocatedTotal += itemAlloc;
        }

        allocations.push({
          productId: it.productId,
          variantId: it.variantId,
          allocatedAmount: Math.max(0, itemAlloc).toFixed(2),
        });
      }
    } else {
      // free_shipping
      for (const it of items) {
        allocations.push({
          productId: it.productId,
          variantId: it.variantId,
          allocatedAmount: "0.00",
        });
      }
    }

    return {
      applied: true,
      discountAmount: chosenDeal.amount.toFixed(2),
      kind: chosenDeal.kind,
      promotion: {
        id: chosenDeal.discount.id,
        title: chosenDeal.discount.title,
        type: chosenDeal.discount.type,
        value: chosenDeal.discount.value,
        amount: chosenDeal.amount.toFixed(2),
      },
      allocations,
    };
  });
