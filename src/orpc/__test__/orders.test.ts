import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  createOrder,
  getOrder,
  listOrders,
  markOrderPaid,
} from "@/orpc/router/orders.ts";
import {
  CreateOrderInputSchema,
  GetOrderInputSchema,
  ListOrdersInputSchema,
  MarkOrderPaidInputSchema,
} from "@/orpc/schema/order.ts";

const mockUser: AuthenticatedUser = {
  id: "00000000-0000-4000-a000-000000000001",
  email: "staff@filixer.uk",
  name: "Staff Member",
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

describe("Order Schemas Validation (TASK-7.2 PR A)", () => {
  it("validates ListOrdersInputSchema defaults", () => {
    const parsed = ListOrdersInputSchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(50);
  });

  it("validates GetOrderInputSchema requiring uuid", () => {
    expect(() => GetOrderInputSchema.parse({ id: "invalid-uuid" })).toThrow();
    const valid = GetOrderInputSchema.parse({
      id: "a0000000-0000-4000-a000-000000000001",
    });
    expect(valid.id).toBe("a0000000-0000-4000-a000-000000000001");
  });

  it("validates CreateOrderInputSchema requiring customerId and at least one item", () => {
    expect(() =>
      CreateOrderInputSchema.parse({
        customerId: "invalid-uuid",
        paymentMethod: "cod",
        items: [],
      }),
    ).toThrow();

    const valid = CreateOrderInputSchema.parse({
      customerId: "a0000000-0000-4000-a000-000000000001",
      paymentMethod: "cod",
      items: [
        {
          variantId: "b0000000-0000-4000-a000-000000000001",
          quantity: 2,
        },
      ],
    });
    expect(valid.currency).toBe("VND");
    expect(valid.shippingFee).toBe(0);
  });

  it("validates MarkOrderPaidInputSchema requiring uuid", () => {
    expect(() =>
      MarkOrderPaidInputSchema.parse({ orderId: "invalid" }),
    ).toThrow();
  });
});

describe("Orders Procedures RBAC (TASK-7.2 PR A)", () => {
  it("denies access to marketing staff (module guard)", async () => {
    const client = createProcedureClient(listOrders, {
      context: {
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      },
    });

    await expect(client({})).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining(
        "not authorized to access module 'orders'",
      ),
    });
  });

  it("allows access to fulfillment staff on listOrders", async () => {
    const spySelect = vi.spyOn(db, "select").mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          orderBy: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              offset: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
      }),
    } as any);

    // Mock count query
    vi.spyOn(db, "select").mockImplementationOnce(
      () =>
        ({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ total: "0" }]),
          }),
        }) as any,
    );

    const client = createProcedureClient(listOrders, {
      context: {
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      },
    });

    const result = await client({});
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);

    spySelect.mockRestore();
  });

  it("rejects getOrder with NOT_FOUND when order does not exist", async () => {
    vi.spyOn(db.query.orders, "findFirst").mockResolvedValueOnce(undefined);

    const client = createProcedureClient(getOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({ id: "a0000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Order not found",
    });
  });

  it("rejects createOrder with NOT_FOUND when customer does not exist", async () => {
    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (callback: any) => {
        const mockTx = {
          select: vi.fn().mockReturnValue({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        };
        return callback(mockTx);
      },
    );

    const client = createProcedureClient(createOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        customerId: "a0000000-0000-4000-a000-000000000001",
        paymentMethod: "cod",
        items: [
          {
            variantId: "b0000000-0000-4000-a000-000000000001",
            quantity: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Customer not found",
    });
  });

  it("denies createOrder to fulfillment staff (owner/manager only)", async () => {
    const client = createProcedureClient(createOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      },
    });

    await expect(
      client({
        customerId: "a0000000-0000-4000-a000-000000000001",
        paymentMethod: "cod",
        items: [
          {
            variantId: "b0000000-0000-4000-a000-000000000001",
            quantity: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining(
        "not authorized to create or manage orders",
      ),
    });
  });

  it("denies markOrderPaid to fulfillment staff (owner/manager only)", async () => {
    const client = createProcedureClient(markOrderPaid, {
      context: {
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      },
    });

    await expect(
      client({ orderId: "a0000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining(
        "not authorized to create or manage orders",
      ),
    });
  });

  it("rejects createOrder with VALIDATION_FAILED when discountCode is supplied", async () => {
    const client = createProcedureClient(createOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        customerId: "a0000000-0000-4000-a000-000000000001",
        paymentMethod: "cod",
        discountCode: "SAVE10",
        items: [
          {
            variantId: "b0000000-0000-4000-a000-000000000001",
            quantity: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
      message: expect.stringContaining("Discount code is not supported"),
    });
  });
});

describe("Order markOrderPaid State Transition Guard", () => {
  it("rejects markOrderPaid on non-existent order with NOT_FOUND", async () => {
    vi.spyOn(db.query.orders, "findFirst").mockResolvedValueOnce(undefined);

    const client = createProcedureClient(markOrderPaid, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({ orderId: "a0000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Order not found",
    });
  });

  it("rejects markOrderPaid on cancelled order with INVALID_STATE_TRANSITION (400)", async () => {
    vi.spyOn(db.query.orders, "findFirst").mockResolvedValueOnce({
      id: "a0000000-0000-4000-a000-000000000001",
      status: "cancelled",
      financialStatus: "pending",
    } as any);

    const client = createProcedureClient(markOrderPaid, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({ orderId: "a0000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      status: 400,
      data: {
        from: "pending",
        to: "paid",
        reason: "Order is cancelled, not open",
      },
    });
  });

  it("rejects markOrderPaid on already paid order with INVALID_STATE_TRANSITION (400)", async () => {
    vi.spyOn(db.query.orders, "findFirst").mockResolvedValueOnce({
      id: "a0000000-0000-4000-a000-000000000001",
      status: "open",
      financialStatus: "paid",
    } as any);

    const client = createProcedureClient(markOrderPaid, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({ orderId: "a0000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      status: 400,
      data: {
        from: "paid",
        to: "paid",
        reason: "Order financial status is paid, not pending",
      },
    });
  });
});
