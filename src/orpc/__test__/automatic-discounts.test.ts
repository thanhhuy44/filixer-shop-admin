import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import { evaluateCartPromotions } from "@/orpc/router/automatic-discounts.ts";
import { createDiscount, updateDiscount } from "@/orpc/router/discounts.ts";
import { CreateDiscountInputSchema } from "@/orpc/schema/discount.ts";

const mockUser: AuthenticatedUser = {
  id: "00000000-0000-4000-a000-000000000001",
  email: "marketing@filixer.uk",
  name: "Marketing Specialist",
};

const mockStore = {
  id: "10000000-0000-4000-a000-000000000001",
  name: "Filixer Store",
  currency: "VND",
  locale: "vi-VN",
  timezone: "Asia/Ho_Chi_Minh",
  contactEmail: "admin@filixer.uk",
  weightUnit: "kg",
  dimensionUnit: "cm",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

const createMockStaff = (
  role: StaffRole = "marketing",
  status: "active" | "suspended" = "active",
) => ({
  id: "20000000-0000-4000-a000-000000000001",
  userId: mockUser.id,
  storeId: mockStore.id,
  role,
  status,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
});

const context = () => ({
  user: mockUser,
  staff: createMockStaff("marketing"),
  store: mockStore,
});

describe("Automatic Promotion Schema & 422 Error Mapping (TASK-6.5)", () => {
  it("validates CreateDiscountInputSchema: requires code when isAutomatic is false", () => {
    // Missing code when isAutomatic is false
    const parsed = CreateDiscountInputSchema.safeParse({
      title: "Manual Voucher",
      isAutomatic: false,
      type: "percentage",
      value: 10,
      startDate: "2026-11-01",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const issue = parsed.error.issues.find((i) => i.path.includes("code")) as
        { params?: { code?: string } } | undefined;
      expect(issue?.params?.code).toBe("code_required");
    }
  });

  it("validates CreateDiscountInputSchema: forbids code when isAutomatic is true", () => {
    // Code provided when isAutomatic is true
    const parsed = CreateDiscountInputSchema.safeParse({
      title: "Auto Promo",
      isAutomatic: true,
      code: "SUMMER",
      type: "percentage",
      value: 10,
      startDate: "2026-11-01",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const issue = parsed.error.issues.find((i) => i.path.includes("code")) as
        { params?: { code?: string } } | undefined;
      expect(issue?.params?.code).toBe("code_not_allowed");
    }
  });

  it("validates CreateDiscountInputSchema: accepts valid voucher with code and valid auto promo without code", () => {
    const validVoucher = CreateDiscountInputSchema.safeParse({
      title: "Voucher 10%",
      isAutomatic: false,
      code: "SAVE10",
      type: "percentage",
      value: 10,
      startDate: "2026-11-01",
    });
    expect(validVoucher.success).toBe(true);

    const validAuto = CreateDiscountInputSchema.safeParse({
      title: "Auto 15%",
      isAutomatic: true,
      type: "percentage",
      value: 15,
      startDate: "2026-11-01",
    });
    expect(validAuto.success).toBe(true);
  });

  it("rejects createDiscount procedure with 422 UNPROCESSABLE_CONTENT code_required when code is missing on voucher", async () => {
    const client = createProcedureClient(createDiscount, { context });

    await expect(
      client({
        title: "Missing Code Voucher",
        isAutomatic: false,
        type: "percentage",
        value: 10,
        startDate: "2026-11-01",
      } as any),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "code",
        reason: "code_required",
      },
    });
  });

  it("rejects createDiscount procedure with 422 UNPROCESSABLE_CONTENT code_not_allowed when code is provided on auto promo", async () => {
    const client = createProcedureClient(createDiscount, { context });

    await expect(
      client({
        title: "Auto Promo With Code",
        isAutomatic: true,
        code: "INVALID_CODE",
        type: "percentage",
        value: 10,
        startDate: "2026-11-01",
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "code",
        reason: "code_not_allowed",
      },
    });
  });

  it("rejects updateDiscount procedure with 422 when updating voucher to automatic without clearing code", async () => {
    const client = createProcedureClient(updateDiscount, { context });

    // Mock finding existing discount that has code "SUMMER20"
    const selectSpy = vi
      .spyOn(db, "transaction")
      .mockImplementationOnce(async (cb: any) =>
        cb({
          select: () => ({
            from: () => ({
              where: () => ({
                for: async () => [
                  {
                    id: "d0000000-0000-4000-a000-000000000001",
                    title: "Summer Sale",
                    isAutomatic: false,
                    code: "SUMMER20",
                  },
                ],
              }),
            }),
          }),
        }),
      );

    await expect(
      client({
        id: "d0000000-0000-4000-a000-000000000001",
        isAutomatic: true,
        // without setting code: null
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "code",
        reason: "code_not_allowed",
      },
    });

    selectSpy.mockRestore();
  });

  it("rejects updateDiscount procedure with 422 when updating auto promo to voucher without providing code", async () => {
    const client = createProcedureClient(updateDiscount, { context });

    // Mock finding existing discount that is automatic (code: null)
    const selectSpy = vi
      .spyOn(db, "transaction")
      .mockImplementationOnce(async (cb: any) =>
        cb({
          select: () => ({
            from: () => ({
              where: () => ({
                for: async () => [
                  {
                    id: "d0000000-0000-4000-a000-000000000002",
                    title: "Auto Black Friday",
                    isAutomatic: true,
                    code: null,
                  },
                ],
              }),
            }),
          }),
        }),
      );

    await expect(
      client({
        id: "d0000000-0000-4000-a000-000000000002",
        isAutomatic: false,
        // without providing code
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "code",
        reason: "code_required",
      },
    });

    selectSpy.mockRestore();
  });
});

describe("Automatic Cart Promotions Evaluation (discounts.evaluateCartPromotions)", () => {
  const prodA = "a1000000-0000-4000-a000-000000000001";
  const prodB = "a2000000-0000-4000-a000-000000000002";
  const colA = "c1000000-0000-4000-a000-000000000001";

  it("evaluates best single deal without stacking when multiple promotions match", async () => {
    const client = createProcedureClient(evaluateCartPromotions, { context });

    // Mock candidates:
    // Deal 1: 10% all products -> on 500,000 cart = 50,000 VND
    // Deal 2: fixed 40,000 all products -> 40,000 VND
    // Deal 3: 20% on prodB only -> on 200,000 = 40,000 VND
    const candidates = [
      {
        id: "d1000000-0000-4000-a000-000000000001",
        title: "10% Off All",
        isAutomatic: true,
        type: "percentage",
        value: "10.00",
        appliesTo: "all_products",
        targetIds: [],
        minRequirementType: "none",
        minRequirementValue: "0.00",
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        isActive: true,
        startDate: new Date("2026-01-01"),
        endDate: null,
        createdAt: new Date("2026-01-01"),
      },
      {
        id: "d2000000-0000-4000-a000-000000000002",
        title: "40k Off All",
        isAutomatic: true,
        type: "fixed_amount",
        value: "40000.00",
        appliesTo: "all_products",
        targetIds: [],
        minRequirementType: "none",
        minRequirementValue: "0.00",
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        isActive: true,
        startDate: new Date("2026-01-02"),
        endDate: null,
        createdAt: new Date("2026-01-02"),
      },
      {
        id: "d3000000-0000-4000-a000-000000000003",
        title: "20% Off Prod B",
        isAutomatic: true,
        type: "percentage",
        value: "20.00",
        appliesTo: "specific_products",
        targetIds: [prodB],
        minRequirementType: "none",
        minRequirementValue: "0.00",
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        isActive: true,
        startDate: new Date("2026-01-03"),
        endDate: null,
        createdAt: new Date("2026-01-03"),
      },
    ];

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: async () => candidates,
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [],
        }),
      } as any);

    const res = await client({
      items: [
        { productId: prodA, title: "Product A", price: 300000, quantity: 1 },
        { productId: prodB, title: "Product B", price: 200000, quantity: 1 },
      ],
      shippingFee: 30000,
    });

    expect(res.applied).toBe(true);
    // Best deal is 10% (50,000 VND), NOT stacked with 40k or 40k (130k)
    expect(res.discountAmount).toBe("50000.00");
    expect(res.kind).toBe("percentage");
    expect(res.promotion?.id).toBe("d1000000-0000-4000-a000-000000000001");
    expect(res.promotion?.amount).toBe("50000.00");

    // Allocations across matching items
    expect(res.allocations).toHaveLength(2);
    expect(res.allocations[0].allocatedAmount).toBe("30000.00"); // 10% of 300k
    expect(res.allocations[1].allocatedAmount).toBe("20000.00"); // 10% of 200k

    selectSpy.mockRestore();
  });

  it("proves target scoping: percentage applies strictly to targeted line item in multi-item cart", async () => {
    const client = createProcedureClient(evaluateCartPromotions, { context });

    const candidate = {
      id: "d4000000-0000-4000-a000-000000000004",
      title: "10% on Prod A only",
      isAutomatic: true,
      type: "percentage",
      value: "10.00",
      appliesTo: "specific_products",
      targetIds: [prodA],
      minRequirementType: "none",
      minRequirementValue: "0.00",
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: new Date("2026-01-01"),
      endDate: null,
      createdAt: new Date("2026-01-01"),
    };

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: async () => [candidate],
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [],
        }),
      } as any);

    const res = await client({
      items: [
        { productId: prodA, title: "Product A", price: 100000, quantity: 1 },
        { productId: prodB, title: "Product B", price: 400000, quantity: 1 },
      ],
    });

    expect(res.applied).toBe(true);
    // Total cart is 500k, but discount is 10% on prodA (100k) only -> 10,000 VND (NOT 50,000 VND)
    expect(res.discountAmount).toBe("10000.00");
    expect(res.allocations).toHaveLength(1);
    expect(res.allocations[0].productId).toBe(prodA);
    expect(res.allocations[0].allocatedAmount).toBe("10000.00");

    selectSpy.mockRestore();
  });

  it("proves batch collection matching: queries collection_products once for the whole cart", async () => {
    const client = createProcedureClient(evaluateCartPromotions, { context });

    const candidate = {
      id: "d5000000-0000-4000-a000-000000000005",
      title: "15% on Summer Collection",
      isAutomatic: true,
      type: "percentage",
      value: "15.00",
      appliesTo: "specific_collections",
      targetIds: [colA],
      minRequirementType: "none",
      minRequirementValue: "0.00",
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: new Date("2026-01-01"),
      endDate: null,
      createdAt: new Date("2026-01-01"),
    };

    let collectionQueryCount = 0;
    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: async () => [candidate],
          }),
        }),
      } as any)
      .mockImplementationOnce(() => {
        collectionQueryCount++;
        return {
          from: () => ({
            where: async () => [{ productId: prodA, collectionId: colA }],
          }),
        } as any;
      });

    const res = await client({
      items: [
        {
          productId: prodA,
          title: "Prod A (in colA)",
          price: 200000,
          quantity: 1,
        },
        {
          productId: prodB,
          title: "Prod B (not in colA)",
          price: 300000,
          quantity: 1,
        },
      ],
    });

    expect(collectionQueryCount).toBe(1); // Exactly 1 batch query
    expect(res.applied).toBe(true);
    // 15% of 200k = 30k
    expect(res.discountAmount).toBe("30000.00");

    selectSpy.mockRestore();
  });

  it("handles free_shipping: selects percentage over free_shipping when shippingFee is omitted", async () => {
    const client = createProcedureClient(evaluateCartPromotions, { context });

    const candidates = [
      {
        id: "d0000000-0000-4000-a000-000000000011",
        title: "5% Off",
        isAutomatic: true,
        type: "percentage",
        value: "5.00",
        appliesTo: "all_products",
        targetIds: [],
        minRequirementType: "none",
        minRequirementValue: "0.00",
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        isActive: true,
        startDate: new Date("2026-01-01"),
        endDate: null,
        createdAt: new Date("2026-01-01"),
      },
      {
        id: "d0000000-0000-4000-a000-000000000012",
        title: "Free Shipping Promo",
        isAutomatic: true,
        type: "free_shipping",
        value: "0.00",
        appliesTo: "all_products",
        targetIds: [],
        minRequirementType: "none",
        minRequirementValue: "0.00",
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        isActive: true,
        startDate: new Date("2026-01-02"),
        endDate: null,
        createdAt: new Date("2026-01-02"),
      },
    ];

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: async () => candidates,
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [],
        }),
      } as any);

    // Calling WITHOUT shippingFee
    const res = await client({
      items: [
        { productId: prodA, title: "Product A", price: 500000, quantity: 1 },
      ],
      // shippingFee omitted
    });

    expect(res.applied).toBe(true);
    // Percentage deal wins (5% of 500k = 25k) because free_shipping without fee cannot compete against positive amount
    expect(res.kind).toBe("percentage");
    expect(res.discountAmount).toBe("25000.00");

    selectSpy.mockRestore();
  });

  it("handles free_shipping: selects free_shipping when shippingFee is provided and offers best value", async () => {
    const client = createProcedureClient(evaluateCartPromotions, { context });

    const candidates = [
      {
        id: "d0000000-0000-4000-a000-000000000011",
        title: "5% Off",
        isAutomatic: true,
        type: "percentage",
        value: "5.00",
        appliesTo: "all_products",
        targetIds: [],
        minRequirementType: "none",
        minRequirementValue: "0.00",
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        isActive: true,
        startDate: new Date("2026-01-01"),
        endDate: null,
        createdAt: new Date("2026-01-01"),
      },
      {
        id: "d0000000-0000-4000-a000-000000000012",
        title: "Free Shipping Promo",
        isAutomatic: true,
        type: "free_shipping",
        value: "0.00",
        appliesTo: "all_products",
        targetIds: [],
        minRequirementType: "none",
        minRequirementValue: "0.00",
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        isActive: true,
        startDate: new Date("2026-01-02"),
        endDate: null,
        createdAt: new Date("2026-01-02"),
      },
    ];

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: async () => candidates,
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [],
        }),
      } as any);

    // Calling WITH shippingFee = 50,000 (which beats 5% of 500k = 25,000)
    const res = await client({
      items: [
        { productId: prodA, title: "Product A", price: 500000, quantity: 1 },
      ],
      shippingFee: 50000,
    });

    expect(res.applied).toBe(true);
    expect(res.kind).toBe("free_shipping");
    expect(res.discountAmount).toBe("50000.00");
    expect(res.promotion?.amount).toBe("50000.00");

    selectSpy.mockRestore();
  });

  it("handles free_shipping: selects free_shipping with amount 0.00 when it is the sole valid promotion and shippingFee is omitted", async () => {
    const client = createProcedureClient(evaluateCartPromotions, { context });

    const candidate = {
      id: "d0000000-0000-4000-a000-000000000013",
      title: "Free Shipping Sole",
      isAutomatic: true,
      type: "free_shipping",
      value: "0.00",
      appliesTo: "all_products",
      targetIds: [],
      minRequirementType: "none",
      minRequirementValue: "0.00",
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: new Date("2026-01-01"),
      endDate: null,
      createdAt: new Date("2026-01-01"),
    };

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: async () => [candidate],
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [],
        }),
      } as any);

    const res = await client({
      items: [
        { productId: prodA, title: "Product A", price: 300000, quantity: 1 },
      ],
    });

    expect(res.applied).toBe(true);
    expect(res.kind).toBe("free_shipping");
    expect(res.discountAmount).toBe("0.00");
    expect(res.promotion?.amount).toBe("0.00");

    selectSpy.mockRestore();
  });

  it("proves minimum spend requirement on whole cart: bypasses promotion when subtotal is below minimum", async () => {
    const client = createProcedureClient(evaluateCartPromotions, { context });

    const candidate = {
      id: "d-min-spend",
      title: "Min 500k Spend Promo",
      isAutomatic: true,
      type: "fixed_amount",
      value: "50000.00",
      appliesTo: "all_products",
      targetIds: [],
      minRequirementType: "minimum_amount",
      minRequirementValue: "500000.00",
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      isActive: true,
      startDate: new Date("2026-01-01"),
      endDate: null,
      createdAt: new Date("2026-01-01"),
    };

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: async () => [candidate],
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [],
        }),
      } as any);

    // Cart total 499,999 < 500,000 -> bypassed
    const res = await client({
      items: [
        { productId: prodA, title: "Product A", price: 499999, quantity: 1 },
      ],
    });

    expect(res.applied).toBe(false);
    expect(res.discountAmount).toBe("0.00");
    expect(res.kind).toBeNull();

    selectSpy.mockRestore();
  });
});
