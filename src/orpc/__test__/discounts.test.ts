import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  createDiscount,
  deleteDiscount,
  getDiscount,
  listDiscounts,
  updateDiscount,
  validateCouponCode,
} from "@/orpc/router/discounts.ts";
import {
  CreateDiscountInputSchema,
  discountStatusOf,
  ListDiscountsInputSchema,
  ValidateCouponCodeInputSchema,
} from "@/orpc/schema/discount.ts";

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
  role: StaffRole,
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

describe("Discount Status Helper (TASK-6.1)", () => {
  const baseNow = new Date("2026-05-15T12:00:00Z");

  it("evaluates disabled when isActive is false", () => {
    const status = discountStatusOf(
      {
        isActive: false,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: new Date("2026-12-31T00:00:00Z"),
      },
      baseNow,
    );
    expect(status).toBe("disabled");
  });

  it("evaluates scheduled when startDate is in the future", () => {
    const status = discountStatusOf(
      {
        isActive: true,
        startDate: new Date("2026-06-01T00:00:00Z"),
        endDate: new Date("2026-12-31T00:00:00Z"),
      },
      baseNow,
    );
    expect(status).toBe("scheduled");
  });

  it("evaluates expired when endDate is in the past", () => {
    const status = discountStatusOf(
      {
        isActive: true,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: new Date("2026-05-01T00:00:00Z"),
      },
      baseNow,
    );
    expect(status).toBe("expired");
  });

  it("evaluates active when now is within startDate and endDate", () => {
    const status = discountStatusOf(
      {
        isActive: true,
        startDate: new Date("2026-05-01T00:00:00Z"),
        endDate: new Date("2026-05-31T00:00:00Z"),
      },
      baseNow,
    );
    expect(status).toBe("active");
  });

  it("evaluates active when endDate is null and startDate is past", () => {
    const status = discountStatusOf(
      {
        isActive: true,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: null,
      },
      baseNow,
    );
    expect(status).toBe("active");
  });

  it("evaluates endDate '2026-11-05' active at 16:59Z and expired at 17:00Z (Asia/Ho_Chi_Minh convention)", () => {
    const discount = {
      isActive: true,
      startDate: "2026-11-01",
      endDate: "2026-11-05",
    };

    // 2026-11-05 23:59:59.999 in UTC+7 is 2026-11-05 16:59:59.999Z
    const beforeEnd = new Date("2026-11-05T16:59:00.000Z");
    expect(discountStatusOf(discount, beforeEnd)).toBe("active");

    const afterEnd = new Date("2026-11-05T17:00:00.000Z");
    expect(discountStatusOf(discount, afterEnd)).toBe("expired");
  });

  it("evaluates startDate '2026-11-01' scheduled at 2026-10-31T16:59Z and active at 2026-10-31T17:00Z", () => {
    const discount = {
      isActive: true,
      startDate: "2026-11-01",
      endDate: "2026-11-05",
    };

    // 2026-11-01 00:00:00.000 in UTC+7 is 2026-10-31 17:00:00.000Z
    const beforeStart = new Date("2026-10-31T16:59:00.000Z");
    expect(discountStatusOf(discount, beforeStart)).toBe("scheduled");

    const afterStart = new Date("2026-10-31T17:00:00.000Z");
    expect(discountStatusOf(discount, afterStart)).toBe("active");
  });

  it("evaluates exact 1ms boundary around instant endDate", () => {
    const instantEnd = new Date("2026-05-31T23:59:59.999Z");
    const discount = {
      isActive: true,
      startDate: new Date("2026-05-01T00:00:00.000Z"),
      endDate: instantEnd,
    };

    const oneMsBefore = new Date(instantEnd.getTime() - 1);
    expect(discountStatusOf(discount, oneMsBefore)).toBe("active");

    const exactEnd = new Date(instantEnd.getTime());
    expect(discountStatusOf(discount, exactEnd)).toBe("active");

    const oneMsAfter = new Date(instantEnd.getTime() + 1);
    expect(discountStatusOf(discount, oneMsAfter)).toBe("expired");
  });
});

describe("Discount Schemas Validation (TASK-6.1)", () => {
  it("rejects invalid/malformed date strings", () => {
    const invalidGarbage = CreateDiscountInputSchema.safeParse({
      title: "Garbage Date",
      code: "GARBAGE",
      type: "fixed_amount",
      value: 10000,
      startDate: "not-a-date",
    });
    expect(invalidGarbage.success).toBe(false);

    const missingOffset = CreateDiscountInputSchema.safeParse({
      title: "No Offset",
      code: "NOOFFSET",
      type: "fixed_amount",
      value: 10000,
      startDate: "2026-11-05T12:00:00",
    });
    expect(missingOffset.success).toBe(false);
  });

  it("accepts valid date-only and ISO datetime with timezone offset", () => {
    const validDateOnly = CreateDiscountInputSchema.safeParse({
      title: "Date Only",
      code: "DATEONLY",
      type: "fixed_amount",
      value: 10000,
      startDate: "2026-11-01",
      endDate: "2026-11-05",
    });
    expect(validDateOnly.success).toBe(true);

    const validIso = CreateDiscountInputSchema.safeParse({
      title: "ISO Offset",
      code: "ISOOFFSET",
      type: "fixed_amount",
      value: 10000,
      startDate: "2026-11-01T00:00:00Z",
      endDate: "2026-11-05T23:59:59.999+07:00",
    });
    expect(validIso.success).toBe(true);
  });

  it("rejects percentage discount greater than 100%", () => {
    const invalid = CreateDiscountInputSchema.safeParse({
      title: "Super Sale",
      code: "SUPER150",
      type: "percentage",
      value: 150,
      startDate: new Date().toISOString(),
    });
    expect(invalid.success).toBe(false);
  });

  it("rejects endDate earlier than startDate", () => {
    const invalid = CreateDiscountInputSchema.safeParse({
      title: "Summer Flash",
      code: "SUMMER",
      type: "fixed_amount",
      value: 50000,
      startDate: "2026-06-15T00:00:00Z",
      endDate: "2026-06-10T00:00:00Z",
    });
    expect(invalid.success).toBe(false);
  });

  it("validates ListDiscountsInputSchema defaults", () => {
    const parsed = ListDiscountsInputSchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(50);
  });

  it("validates ValidateCouponCodeInputSchema defaults and constraints", () => {
    const parsed = ValidateCouponCodeInputSchema.parse({
      code: "PROMO2026",
      cartSubtotal: 250000,
    });
    expect(parsed.code).toBe("PROMO2026");
    expect(parsed.cartSubtotal).toBe(250000);
    expect(parsed.cartQuantity).toBe(1);

    const invalid = ValidateCouponCodeInputSchema.safeParse({
      code: "",
      cartSubtotal: -10,
    });
    expect(invalid.success).toBe(false);
  });
});

describe("RBAC Permissions on Discount Procedures (TASK-6.1)", () => {
  it("allows marketing role to access discounts module", async () => {
    const client = createProcedureClient(listDiscounts, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [{ total: 0 }],
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: () => ({
                offset: async () => [],
              }),
            }),
          }),
        }),
      } as any);

    const res = await client({});
    expect(res.items).toEqual([]);
    selectSpy.mockRestore();
  });

  it("forbids fulfillment role from accessing discounts module across all procedures", async () => {
    const context = () => ({
      user: mockUser,
      staff: createMockStaff("fulfillment"),
      store: mockStore,
    });

    const clientList = createProcedureClient(listDiscounts, { context });
    const clientGet = createProcedureClient(getDiscount, { context });
    const clientCreate = createProcedureClient(createDiscount, { context });
    const clientUpdate = createProcedureClient(updateDiscount, { context });
    const clientDelete = createProcedureClient(deleteDiscount, { context });
    const clientValidate = createProcedureClient(validateCouponCode, {
      context,
    });

    const expectedError = {
      code: "FORBIDDEN",
      message: expect.stringContaining(
        "is not authorized to access module 'discounts'",
      ),
    };

    await expect(clientList({})).rejects.toMatchObject(expectedError);
    await expect(
      clientGet({ id: "90000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject(expectedError);
    await expect(
      clientCreate({
        title: "Test",
        code: "TESTCODE",
        type: "percentage",
        value: 10,
        startDate: new Date().toISOString(),
      }),
    ).rejects.toMatchObject(expectedError);
    await expect(
      clientUpdate({ id: "90000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject(expectedError);
    await expect(
      clientDelete({ id: "90000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject(expectedError);
    await expect(
      clientValidate({ code: "TEST", cartSubtotal: 100 }),
    ).rejects.toMatchObject(expectedError);
  });
});

describe("Coupon Code Validation Engine (TASK-6.1)", () => {
  it("rejects non-existent coupon with COUPON_NOT_FOUND", async () => {
    const client = createProcedureClient(validateCouponCode, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const findSpy = vi
      .spyOn(db.query.discounts, "findFirst")
      .mockResolvedValueOnce(undefined);

    await expect(
      client({ code: "UNKNOWN", cartSubtotal: 100000 }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      data: { code: "COUPON_NOT_FOUND" },
    });

    findSpy.mockRestore();
  });

  it("rejects when usage limit reached with exact error VOUCHER_EXHAUSTED", async () => {
    const client = createProcedureClient(validateCouponCode, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockDiscount = {
      id: "90000000-0000-4000-a000-000000000001",
      title: "Limited Cap",
      code: "LIMITED100",
      type: "percentage",
      value: "10.00",
      usageLimitTotal: 50,
      usageLimitPerCustomer: null,
      minRequirementType: "none",
      minRequirementValue: "0.00",
      isActive: true,
      startDate: new Date("2026-01-01T00:00:00Z"),
      endDate: null,
    };

    const findSpy = vi
      .spyOn(db.query.discounts, "findFirst")
      .mockResolvedValueOnce(mockDiscount as any);

    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async () => [{ total: 50 }], // 50 uses already recorded
      }),
    } as any);

    await expect(
      client({ code: "LIMITED100", cartSubtotal: 200000 }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Coupon usage limit reached",
      data: { code: "VOUCHER_EXHAUSTED" },
    });

    findSpy.mockRestore();
    selectSpy.mockRestore();
  });

  it("allows coupon validation when usageLimitTotal is null even with 50 previous uses recorded", async () => {
    const client = createProcedureClient(validateCouponCode, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockDiscount = {
      id: "90000000-0000-4000-a000-000000000001",
      title: "Unlimited Cap",
      code: "UNLIMITED",
      type: "percentage",
      value: "10.00",
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      minRequirementType: "none",
      minRequirementValue: "0.00",
      isActive: true,
      startDate: new Date("2026-01-01T00:00:00Z"),
      endDate: null,
    };

    const findSpy = vi
      .spyOn(db.query.discounts, "findFirst")
      .mockResolvedValueOnce(mockDiscount as any);

    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async () => [{ total: 50 }], // 50 uses recorded
      }),
    } as any);

    const result = await client({ code: "UNLIMITED", cartSubtotal: 200000 });
    expect(result.valid).toBe(true);
    expect(result.discount.code).toBe("UNLIMITED");

    findSpy.mockRestore();
    selectSpy.mockRestore();
  });

  it("createDiscount maps duplicate code 23505 (via cause) to CONFLICT { field: 'code' }", async () => {
    const client = createProcedureClient(createDiscount, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => cb(db));
    const insertSpy = vi.spyOn(db, "insert").mockImplementation(() => {
      const err = new Error("Failed query");
      (err as any).cause = {
        code: "23505",
        constraint: "discounts_code_lower_unique",
      };
      throw err;
    });

    await expect(
      client({
        title: "Duplicate Code",
        code: "SUMMER2026",
        type: "percentage",
        value: 10,
        startDate: "2026-06-01",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "A discount with this code already exists",
      data: { field: "code" },
    });

    txSpy.mockRestore();
    insertSpy.mockRestore();
  });

  it("rejects when cart subtotal < minimum spend with exact error MIN_SPEND_NOT_MET", async () => {
    const client = createProcedureClient(validateCouponCode, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockDiscount = {
      id: "90000000-0000-4000-a000-000000000001",
      title: "Min 500k Spend",
      code: "MIN500K",
      type: "fixed_amount",
      value: "50000.00",
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      minRequirementType: "minimum_amount",
      minRequirementValue: "500000.00",
      isActive: true,
      startDate: new Date("2026-01-01T00:00:00Z"),
      endDate: null,
    };

    const findSpy = vi
      .spyOn(db.query.discounts, "findFirst")
      .mockResolvedValueOnce(mockDiscount as any);

    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async () => [{ total: 0 }],
      }),
    } as any);

    await expect(
      client({ code: "MIN500K", cartSubtotal: 350000 }), // 350,000 < 500,000 required
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: { code: "MIN_SPEND_NOT_MET" },
    });

    findSpy.mockRestore();
    selectSpy.mockRestore();
  });

  it("calculates percentage discount accurately when valid", async () => {
    const client = createProcedureClient(validateCouponCode, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockDiscount = {
      id: "90000000-0000-4000-a000-000000000001",
      title: "15% Off",
      code: "DISCOUNT15",
      type: "percentage",
      value: "15.00",
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      minRequirementType: "minimum_amount",
      minRequirementValue: "100000.00",
      isActive: true,
      startDate: new Date("2026-01-01T00:00:00Z"),
      endDate: null,
    };

    const findSpy = vi
      .spyOn(db.query.discounts, "findFirst")
      .mockResolvedValueOnce(mockDiscount as any);

    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async () => [{ total: 5 }],
      }),
    } as any);

    const res = await client({ code: "DISCOUNT15", cartSubtotal: 200000 });
    expect(res.valid).toBe(true);
    expect(res.discount.code).toBe("DISCOUNT15");
    expect(res.discount.type).toBe("percentage");
    expect(res.discount.discountAmount).toBe("30000.00"); // 15% of 200,000 = 30,000

    findSpy.mockRestore();
    selectSpy.mockRestore();
  });

  it("createDiscount maps duplicate code 23505 to CONFLICT", async () => {
    const client = createProcedureClient(createDiscount, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => cb(db));
    const insertSpy = vi.spyOn(db, "insert").mockImplementation(() => {
      const err = new Error("duplicate key value violates unique constraint");
      (err as any).code = "23505";
      (err as any).constraint = "discounts_code_lower_unique";
      throw err;
    });

    await expect(
      client({
        title: "Flash Sale",
        code: "FLASHSALE",
        type: "percentage",
        value: 20,
        startDate: new Date().toISOString(),
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "A discount with this code already exists",
      data: { field: "code" },
    });

    txSpy.mockRestore();
    insertSpy.mockRestore();
  });

  describe("Target Scoping for Vouchers (fix/discount-target-scoping)", () => {
    const prodA = "00000000-0000-4000-a000-0000000000aa";
    const prodB = "00000000-0000-4000-a000-0000000000bb";
    const colC = "00000000-0000-4000-a000-0000000000cc";

    it("scopes percentage voucher to specific_products in a 2-line cart (prevents whole-cart leakage)", async () => {
      const client = createProcedureClient(validateCouponCode, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const mockDiscount = {
        id: "90000000-0000-4000-a000-000000000001",
        title: "10% on Prod A only",
        code: "TARGETA10",
        type: "percentage",
        value: "10.00",
        appliesTo: "specific_products",
        targetIds: [prodA],
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        minRequirementType: "none",
        minRequirementValue: "0.00",
        isActive: true,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: null,
      };

      const findSpy = vi
        .spyOn(db.query.discounts, "findFirst")
        .mockResolvedValueOnce(mockDiscount as any);

      const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
        from: () => ({
          where: async () => [{ total: 0 }],
        }),
      } as any);

      // Cart 2 lines:
      // Line 1 (target Prod A): 100,000 VND
      // Line 2 (non-target Prod B): 200,000 VND
      // Total cart: 300,000 VND.
      // Expected discount: 10% * 100,000 = 10,000 VND (NOT 10% * 300,000 = 30,000 VND)
      const res = await client({
        code: "TARGETA10",
        cartSubtotal: 300000,
        cartQuantity: 2,
        items: [
          {
            productId: prodA,
            title: "Product A",
            price: 100000,
            quantity: 1,
          },
          {
            productId: prodB,
            title: "Product B",
            price: 200000,
            quantity: 1,
          },
        ],
      });

      expect(res.valid).toBe(true);
      expect(res.discount.code).toBe("TARGETA10");
      expect(res.discount.discountAmount).toBe("10000.00");

      findSpy.mockRestore();
      selectSpy.mockRestore();
    });

    it("scopes percentage voucher to specific_collections via batch collection query", async () => {
      const client = createProcedureClient(validateCouponCode, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const mockDiscount = {
        id: "90000000-0000-4000-a000-000000000002",
        title: "20% on Collection C",
        code: "COLC20",
        type: "percentage",
        value: "20.00",
        appliesTo: "specific_collections",
        targetIds: [colC],
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        minRequirementType: "none",
        minRequirementValue: "0.00",
        isActive: true,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: null,
      };

      const findSpy = vi
        .spyOn(db.query.discounts, "findFirst")
        .mockResolvedValueOnce(mockDiscount as any);

      const selectSpy = vi
        .spyOn(db, "select")
        .mockReturnValueOnce({
          from: () => ({
            where: async () => [{ total: 0 }], // usage
          }),
        } as any)
        .mockReturnValueOnce({
          from: () => ({
            where: async () => [
              { productId: prodA, collectionId: colC }, // prodA is in colC, prodB is not
            ],
          }),
        } as any);

      // Cart 2 lines:
      // Line 1: prodA in colC, 150,000 * 2 = 300,000 VND
      // Line 2: prodB not in colC, 200,000 * 1 = 200,000 VND
      // Total cart: 500,000 VND.
      // Expected discount: 20% * 300,000 = 60,000 VND (NOT 20% * 500,000 = 100,000 VND)
      const res = await client({
        code: "COLC20",
        cartSubtotal: 500000,
        cartQuantity: 3,
        items: [
          {
            productId: prodA,
            title: "Product A",
            price: 150000,
            quantity: 2,
          },
          {
            productId: prodB,
            title: "Product B",
            price: 200000,
            quantity: 1,
          },
        ],
      });

      expect(res.valid).toBe(true);
      expect(res.discount.code).toBe("COLC20");
      expect(res.discount.discountAmount).toBe("60000.00");

      findSpy.mockRestore();
      selectSpy.mockRestore();
    });

    it("caps fixed_amount voucher to eligibleSubtotal rather than whole cart", async () => {
      const client = createProcedureClient(validateCouponCode, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const mockDiscount = {
        id: "90000000-0000-4000-a000-000000000003",
        title: "200k fixed off Prod A",
        code: "FIXED200K",
        type: "fixed_amount",
        value: "200000.00",
        appliesTo: "specific_products",
        targetIds: [prodA],
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        minRequirementType: "none",
        minRequirementValue: "0.00",
        isActive: true,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: null,
      };

      const findSpy = vi
        .spyOn(db.query.discounts, "findFirst")
        .mockResolvedValueOnce(mockDiscount as any);

      const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
        from: () => ({
          where: async () => [{ total: 0 }],
        }),
      } as any);

      // Line 1: prodA 120,000 VND (eligibleSubtotal = 120,000)
      // Line 2: prodB 400,000 VND (whole cart = 520,000)
      // Discount value is 200,000 VND, but must be capped at eligibleSubtotal (120,000 VND), not cartSubtotal
      const res = await client({
        code: "FIXED200K",
        cartSubtotal: 520000,
        cartQuantity: 2,
        items: [
          {
            productId: prodA,
            title: "Product A",
            price: 120000,
            quantity: 1,
          },
          {
            productId: prodB,
            title: "Product B",
            price: 400000,
            quantity: 1,
          },
        ],
      });

      expect(res.valid).toBe(true);
      expect(res.discount.discountAmount).toBe("120000.00");

      findSpy.mockRestore();
      selectSpy.mockRestore();
    });

    it("evaluates minRequirement on whole cart, but applies discount on eligibleSubtotal only", async () => {
      const client = createProcedureClient(validateCouponCode, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const mockDiscount = {
        id: "90000000-0000-4000-a000-000000000004",
        title: "Min 250k spend for 10% on Prod A",
        code: "MIN250K_TARGETA",
        type: "percentage",
        value: "10.00",
        appliesTo: "specific_products",
        targetIds: [prodA],
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        minRequirementType: "minimum_amount",
        minRequirementValue: "250000.00",
        isActive: true,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: null,
      };

      const findSpy = vi
        .spyOn(db.query.discounts, "findFirst")
        .mockResolvedValueOnce(mockDiscount as any);

      const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
        from: () => ({
          where: async () => [{ total: 0 }],
        }),
      } as any);

      // Cart 2 lines:
      // Line 1: prodA 100,000 VND (less than 250k on its own!)
      // Line 2: prodB 200,000 VND
      // Whole cart: 300,000 VND >= 250,000 minimum spend -> ELIGIBLE!
      // But discount applies ONLY on prodA: 10% * 100,000 = 10,000 VND
      const res = await client({
        code: "MIN250K_TARGETA",
        cartSubtotal: 300000,
        cartQuantity: 2,
        items: [
          {
            productId: prodA,
            title: "Product A",
            price: 100000,
            quantity: 1,
          },
          {
            productId: prodB,
            title: "Product B",
            price: 200000,
            quantity: 1,
          },
        ],
      });

      expect(res.valid).toBe(true);
      expect(res.discount.discountAmount).toBe("10000.00");

      findSpy.mockRestore();
      selectSpy.mockRestore();
    });

    it("rejects with COUPON_NOT_APPLICABLE when cart has no matching products for targeted coupon", async () => {
      const client = createProcedureClient(validateCouponCode, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const mockDiscount = {
        id: "90000000-0000-4000-a000-000000000005",
        title: "10% on Prod A only",
        code: "TARGETA10",
        type: "percentage",
        value: "10.00",
        appliesTo: "specific_products",
        targetIds: [prodA],
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        minRequirementType: "none",
        minRequirementValue: "0.00",
        isActive: true,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: null,
      };

      const findSpy = vi
        .spyOn(db.query.discounts, "findFirst")
        .mockResolvedValueOnce(mockDiscount as any);

      const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
        from: () => ({
          where: async () => [{ total: 0 }],
        }),
      } as any);

      // Cart has ONLY prodB (not prodA)
      await expect(
        client({
          code: "TARGETA10",
          cartSubtotal: 200000,
          cartQuantity: 1,
          items: [
            {
              productId: prodB,
              title: "Product B",
              price: 200000,
              quantity: 1,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        data: { code: "COUPON_NOT_APPLICABLE" },
      });

      findSpy.mockRestore();
      selectSpy.mockRestore();
    });

    it("ignores client-declared cartSubtotal when items are present (items 300k + declared cartSubtotal 600k + min 500k -> 400 MIN_SPEND_NOT_MET)", async () => {
      const client = createProcedureClient(validateCouponCode, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const mockDiscount = {
        id: "90000000-0000-4000-a000-000000000006",
        title: "Min 500k spend voucher",
        code: "MIN500KVOUCHER",
        type: "percentage",
        value: "10.00",
        appliesTo: "all_products",
        targetIds: [],
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
        minRequirementType: "minimum_amount",
        minRequirementValue: "500000.00",
        isActive: true,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: null,
      };

      const findSpy = vi
        .spyOn(db.query.discounts, "findFirst")
        .mockResolvedValueOnce(mockDiscount as any);

      const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
        from: () => ({
          where: async () => [{ total: 0 }],
        }),
      } as any);

      // Attack case: Client attempts to cheat min-spend requirement by declaring cartSubtotal: 600,000,
      // but items array actually only totals 300,000 VND (100k + 200k < 500k requirement).
      // Ground truth must strictly be derived from items, rejecting with MIN_SPEND_NOT_MET!
      await expect(
        client({
          code: "MIN500KVOUCHER",
          cartSubtotal: 600000, // client forged value > 500k
          cartQuantity: 2,
          items: [
            {
              productId: prodA,
              title: "Product A",
              price: 100000,
              quantity: 1,
            },
            {
              productId: prodB,
              title: "Product B",
              price: 200000,
              quantity: 1,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        data: { code: "MIN_SPEND_NOT_MET" },
      });

      findSpy.mockRestore();
      selectSpy.mockRestore();
    });
  });
});
