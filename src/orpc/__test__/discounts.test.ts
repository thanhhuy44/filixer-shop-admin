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
});

describe("Discount Schemas Validation (TASK-6.1)", () => {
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

    insertSpy.mockRestore();
  });
});
