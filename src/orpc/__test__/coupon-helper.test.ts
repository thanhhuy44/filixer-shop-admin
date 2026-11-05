import { describe, expect, it, vi } from "vitest";

import { recomputeOrderDiscount } from "@/orpc/coupon-helper.ts";

describe("Coupon Helper - recomputeOrderDiscount (Debt 26)", () => {
  const dummyTx = (overrides: {
    discount?: any;
    usageTotal?: number;
    customerUsage?: number;
    collectionProducts?: Array<{ productId: string; collectionId: string }>;
  }) => {
    return {
      select: vi.fn().mockImplementation((fields?: any) => ({
        from: vi.fn().mockImplementation((_table: any) => ({
          where: vi.fn().mockImplementation(() => {
            const chain = {
              for: vi.fn().mockReturnThis(),
              limit: vi.fn().mockImplementation(() => {
                if (overrides.discount !== undefined) {
                  return overrides.discount ? [overrides.discount] : [];
                }
                return [];
              }),
              then: (resolve: any) => {
                // If it's a count query or collection query
                if (fields && fields.total) {
                  return resolve([{ total: overrides.usageTotal ?? 0 }]);
                }
                return resolve(overrides.collectionProducts ?? []);
              },
            };
            return chain;
          }),
        })),
      })),
    } as any;
  };

  it("calculates percentage discount accurately across all_products", async () => {
    const discount = {
      id: "d0000000-0000-4000-a000-000000000001",
      code: "ALL10",
      type: "percentage" as const,
      value: "10.00",
      appliesTo: "all_products" as const,
      targetIds: [],
      minRequirementType: "none" as const,
      minRequirementValue: null,
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: "2026-01-01T00:00:00Z",
      endDate: null,
      isAutomatic: false,
    };

    const tx = dummyTx({ discount });

    const result = await recomputeOrderDiscount({
      tx,
      code: "ALL10",
      items: [
        {
          variantId: "v1",
          productId: "p1",
          unitPrice: 100000,
          quantity: 2, // line total 200,000 -> 10% = 20,000
        },
        {
          variantId: "v2",
          productId: "p2",
          unitPrice: 100000,
          quantity: 1, // line total 100,000 -> 10% = 10,000
        },
      ],
    });

    expect(result.totalDiscount).toBe(30000);
    expect(result.allocations).toEqual([20000, 10000]);
  });

  it("strictly scopes percentage voucher to specific_products (prevents leaking to whole cart)", async () => {
    const targetProductId = "p-targeted-001";
    const discount = {
      id: "d0000000-0000-4000-a000-000000000002",
      code: "TARGET10",
      type: "percentage" as const,
      value: "10.00",
      appliesTo: "specific_products" as const,
      targetIds: [targetProductId],
      minRequirementType: "none" as const,
      minRequirementValue: null,
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: "2026-01-01T00:00:00Z",
      endDate: null,
      isAutomatic: false,
    };

    const tx = dummyTx({ discount });

    const result = await recomputeOrderDiscount({
      tx,
      code: "TARGET10",
      items: [
        {
          variantId: "v1",
          productId: targetProductId,
          unitPrice: 100000,
          quantity: 1, // 100,000 -> 10% = 10,000
        },
        {
          variantId: "v2",
          productId: "p-other-002",
          unitPrice: 200000,
          quantity: 1, // 200,000 -> should NOT be discounted!
        },
      ],
    });

    // Discount must be 10,000 VND (10% of 100k), NOT 30,000 VND (10% of 300k)!
    expect(result.totalDiscount).toBe(10000);
    expect(result.allocations).toEqual([10000, 0]);
  });

  it("strictly scopes voucher to specific_collections via collection membership", async () => {
    const targetCollectionId = "col-tet-001";
    const discount = {
      id: "d0000000-0000-4000-a000-000000000003",
      code: "TET20",
      type: "percentage" as const,
      value: "20.00",
      appliesTo: "specific_collections" as const,
      targetIds: [targetCollectionId],
      minRequirementType: "none" as const,
      minRequirementValue: null,
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: "2026-01-01T00:00:00Z",
      endDate: null,
      isAutomatic: false,
    };

    // p1 is in collection col-tet-001, p2 is not
    const tx = dummyTx({
      discount,
      collectionProducts: [
        { productId: "p1", collectionId: targetCollectionId },
      ],
    });

    const result = await recomputeOrderDiscount({
      tx,
      code: "TET20",
      items: [
        {
          variantId: "v1",
          productId: "p1",
          unitPrice: 100000,
          quantity: 1, // 100,000 in target collection -> 20% = 20,000
        },
        {
          variantId: "v2",
          productId: "p2",
          unitPrice: 200000,
          quantity: 1, // 200,000 not in collection -> 0
        },
      ],
    });

    expect(result.totalDiscount).toBe(20000);
    expect(result.allocations).toEqual([20000, 0]);
  });

  it("caps fixed_amount voucher to eligibleSubtotal rather than leaking across whole cart", async () => {
    const targetProductId = "p-dress-001";
    const discount = {
      id: "d0000000-0000-4000-a000-000000000004",
      code: "FIXED200K",
      type: "fixed_amount" as const,
      value: "200000.00", // 200k voucher
      appliesTo: "specific_products" as const,
      targetIds: [targetProductId],
      minRequirementType: "none" as const,
      minRequirementValue: null,
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: "2026-01-01T00:00:00Z",
      endDate: null,
      isAutomatic: false,
    };

    const tx = dummyTx({ discount });

    const result = await recomputeOrderDiscount({
      tx,
      code: "FIXED200K",
      items: [
        {
          variantId: "v1",
          productId: targetProductId,
          unitPrice: 120000,
          quantity: 1, // Target item subtotal is 120,000 VND
        },
        {
          variantId: "v2",
          productId: "p-other-002",
          unitPrice: 400000,
          quantity: 1, // Other item is 400,000 VND (whole cart is 520,000)
        },
      ],
    });

    // Discount must be capped at 120,000 VND (target subtotal), NOT 200,000 VND!
    expect(result.totalDiscount).toBe(120000);
    expect(result.allocations).toEqual([120000, 0]);
  });

  it("evaluates minRequirement on whole cart, but applies discount on eligibleSubtotal only", async () => {
    const targetProductId = "p-hat-001";
    const discount = {
      id: "d0000000-0000-4000-a000-000000000005",
      code: "MIN500K",
      type: "percentage" as const,
      value: "10.00",
      appliesTo: "specific_products" as const,
      targetIds: [targetProductId],
      minRequirementType: "minimum_amount" as const,
      minRequirementValue: "500000.00", // Requires 500k whole cart
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: "2026-01-01T00:00:00Z",
      endDate: null,
      isAutomatic: false,
    };

    const tx = dummyTx({ discount });

    // Whole cart is 100k + 450k = 550k (>= 500k min spend -> valid!)
    // But target item is only 100k -> 10% of 100k = 10,000 VND
    const result = await recomputeOrderDiscount({
      tx,
      code: "MIN500K",
      items: [
        {
          variantId: "v1",
          productId: targetProductId,
          unitPrice: 100000,
          quantity: 1,
        },
        {
          variantId: "v2",
          productId: "p-other-002",
          unitPrice: 450000,
          quantity: 1,
        },
      ],
    });

    expect(result.totalDiscount).toBe(10000);
    expect(result.allocations).toEqual([10000, 0]);
  });

  it("rejects when cart subtotal does not meet minimum_amount with 422 min_spend_not_met", async () => {
    const discount = {
      id: "d0000000-0000-4000-a000-000000000006",
      code: "MIN500K",
      type: "percentage" as const,
      value: "10.00",
      appliesTo: "all_products" as const,
      targetIds: [],
      minRequirementType: "minimum_amount" as const,
      minRequirementValue: "500000.00",
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: "2026-01-01T00:00:00Z",
      endDate: null,
      isAutomatic: false,
    };

    const tx = dummyTx({ discount });

    // Whole cart is 200k (< 500k min requirement)
    await expect(
      recomputeOrderDiscount({
        tx,
        code: "MIN500K",
        items: [
          {
            variantId: "v1",
            productId: "p1",
            unitPrice: 200000,
            quantity: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: { field: "discountCode", reason: "min_spend_not_met" },
    });
  });

  it("rejects when no items match targeted products with 422 coupon_not_applicable", async () => {
    const discount = {
      id: "d0000000-0000-4000-a000-000000000007",
      code: "TARGETONLY",
      type: "percentage" as const,
      value: "10.00",
      appliesTo: "specific_products" as const,
      targetIds: ["p-target-xyz"],
      minRequirementType: "none" as const,
      minRequirementValue: null,
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: "2026-01-01T00:00:00Z",
      endDate: null,
      isAutomatic: false,
    };

    const tx = dummyTx({ discount });

    await expect(
      recomputeOrderDiscount({
        tx,
        code: "TARGETONLY",
        items: [
          {
            variantId: "v1",
            productId: "p-other-123",
            unitPrice: 200000,
            quantity: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: { field: "discountCode", reason: "coupon_not_applicable" },
    });
  });
});
