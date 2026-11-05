import { createProcedureClient } from "@orpc/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  archiveOrder,
  cancelOrder,
  createOrder,
  fulfillOrder,
  getOrder,
  listOrders,
  markOrderPaid,
  refundOrder,
} from "@/orpc/router/orders.ts";
import {
  ArchiveOrderInputSchema,
  CancelOrderInputSchema,
  CreateOrderInputSchema,
  FulfillOrderInputSchema,
  GetOrderInputSchema,
  ListOrdersInputSchema,
  MarkOrderPaidInputSchema,
  RefundOrderInputSchema,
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
    expect((valid as Record<string, unknown>).shippingFee).toBeUndefined();
    expect((valid as Record<string, unknown>).taxFee).toBeUndefined();
  });

  it("validates MarkOrderPaidInputSchema requiring uuid", () => {
    expect(() =>
      MarkOrderPaidInputSchema.parse({ orderId: "invalid" }),
    ).toThrow();
  });

  it("validates CancelOrderInputSchema, RefundOrderInputSchema, ArchiveOrderInputSchema", () => {
    expect(() => CancelOrderInputSchema.parse({ orderId: "bad" })).toThrow();
    expect(
      CancelOrderInputSchema.parse({
        orderId: "a0000000-0000-4000-a000-000000000001",
      }).refundRemaining,
    ).toBe(false);

    expect(() =>
      RefundOrderInputSchema.parse({
        orderId: "a0000000-0000-4000-a000-000000000001",
        amount: -5,
      }),
    ).toThrow();
    expect(
      RefundOrderInputSchema.parse({
        orderId: "a0000000-0000-4000-a000-000000000001",
        amount: 50000,
      }).amount,
    ).toBe(50000);

    expect(() => ArchiveOrderInputSchema.parse({ orderId: "bad" })).toThrow();
    expect(
      ArchiveOrderInputSchema.parse({
        orderId: "a0000000-0000-4000-a000-000000000001",
      }).orderId,
    ).toBe("a0000000-0000-4000-a000-000000000001");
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

  it("rejects createOrder with UNPROCESSABLE_CONTENT when discountCode is invalid or unknown", async () => {
    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (callback: any) => {
        let callCount = 0;
        const mockTx = {
          select: vi.fn().mockImplementation(() => ({
            from: vi.fn().mockImplementation(() => ({
              where: vi.fn().mockImplementation(() => ({
                for: vi.fn().mockReturnThis(),
                limit: vi.fn().mockImplementation(() => {
                  callCount++;
                  if (callCount === 1) {
                    // 1. Customer lookup
                    return [
                      {
                        id: "a0000000-0000-4000-a000-000000000001",
                        firstName: "Customer",
                        lastName: "Test",
                        phone: "0900000000",
                        email: "cust@filixer.uk",
                      },
                    ];
                  }
                  // 2. Discount lookup -> not found
                  return [];
                }),
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue([]),
                }),
              })),
              innerJoin: vi.fn().mockReturnValue({
                where: vi.fn().mockResolvedValue([
                  {
                    id: "b0000000-0000-4000-a000-000000000001",
                    productId: "c0000000-0000-4000-a000-000000000001",
                    sku: "VAR-001",
                    price: "100000.00",
                    weight: "0.5",
                    variantTitle: "Default",
                    productTitle: "Test Product",
                    productStatus: "active",
                  },
                ]),
              }),
            })),
          })),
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
        shippingAddress: "123 Le Loi, Q1",
        discountCode: "UNKNOWN-CODE",
        items: [
          {
            variantId: "b0000000-0000-4000-a000-000000000001",
            quantity: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: { field: "discountCode", reason: "coupon_not_found" },
    });
  });
});

describe("Order markOrderPaid State Transition Guard", () => {
  beforeEach(() => {
    vi.spyOn(db, "transaction").mockImplementation(async (cb: any) => cb(db));
  });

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

describe("Order fulfillOrder (TASK-7.3 PR B)", () => {
  it("validates FulfillOrderInputSchema requirements", () => {
    expect(() =>
      FulfillOrderInputSchema.parse({
        orderId: "invalid",
        locationId: "invalid",
        trackingCompany: "",
        trackingNumber: "",
        items: [],
      }),
    ).toThrow();

    const valid = FulfillOrderInputSchema.parse({
      orderId: "a0000000-0000-4000-a000-000000000001",
      locationId: "b0000000-0000-4000-a000-000000000001",
      trackingCompany: "GHN",
      trackingNumber: "GHN123456",
      items: [
        {
          orderItemId: "c0000000-0000-4000-a000-000000000001",
          quantity: 2,
        },
      ],
    });
    expect(valid.trackingCompany).toBe("GHN");
  });

  it("allows fulfillment role to call fulfillOrder", async () => {
    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (callback: any) => {
        let callCount = 0;
        const mockTx = {
          query: {
            locations: {
              findFirst: vi.fn().mockResolvedValue({
                id: "b0000000-0000-4000-a000-000000000001",
                name: "Warehouse North",
                isActive: true,
              }),
            },
          },
          select: vi.fn().mockImplementation(() => {
            callCount++;
            return {
              from: vi.fn().mockReturnValue({
                where: vi.fn().mockImplementation(() => {
                  if (callCount === 1) {
                    return {
                      for: vi.fn().mockResolvedValue([
                        {
                          id: "a0000000-0000-4000-a000-000000000001",
                          status: "open",
                          fulfillmentStatus: "unfulfilled",
                          orderNumber: "#ORD-1001",
                        },
                      ]),
                    };
                  }
                  if (callCount === 2) {
                    return {
                      orderBy: vi.fn().mockReturnValue({
                        for: vi.fn().mockResolvedValue([
                          {
                            id: "c0000000-0000-4000-a000-000000000001",
                            variantId: "v-1",
                            quantity: 2,
                            fulfilledQuantity: 0,
                            productTitle: "Shirt",
                          },
                        ]),
                      }),
                    };
                  }
                  if (callCount === 3) {
                    return {
                      orderBy: vi.fn().mockReturnValue({
                        for: vi.fn().mockResolvedValue([
                          {
                            id: "lvl-1",
                            variantId: "v-1",
                            locationId: "b0000000-0000-4000-a000-000000000001",
                            quantity: 10,
                          },
                        ]),
                      }),
                    };
                  }
                  return Promise.resolve([
                    {
                      totalQuantity: 2,
                      totalFulfilled: 2,
                    },
                  ]);
                }),
              }),
            };
          }),
          insert: vi.fn().mockReturnValue({
            values: vi.fn().mockReturnValue({
              returning: vi.fn().mockResolvedValue([
                {
                  id: "d0000000-0000-4000-a000-000000000001",
                  status: "success",
                },
              ]),
              onConflictDoNothing: vi.fn().mockResolvedValue([]),
            }),
          }),
          update: vi.fn().mockReturnValue({
            set: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([]),
            }),
          }),
        };

        return callback(mockTx);
      },
    );

    const client = createProcedureClient(fulfillOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      },
    });

    const res = await client({
      orderId: "a0000000-0000-4000-a000-000000000001",
      locationId: "b0000000-0000-4000-a000-000000000001",
      trackingCompany: "GHN",
      trackingNumber: "GHN123",
      items: [
        {
          orderItemId: "c0000000-0000-4000-a000-000000000001",
          quantity: 2,
        },
      ],
    });

    expect(res.fulfillmentId).toBe("d0000000-0000-4000-a000-000000000001");
    expect(res.orderFulfillmentStatus).toBe("fulfilled");
  });
});

describe("Order cancelOrder & refundOrder Guards (TASK-7.2 PR B)", () => {
  it("denies cancelOrder to fulfillment staff (owner/manager only)", async () => {
    const client = createProcedureClient(cancelOrder, {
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
    });
  });

  it("rejects cancelOrder when order has fulfilled or partially fulfilled items", async () => {
    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (callback: any) => {
        const mockTx = {
          select: vi.fn().mockReturnValue({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                for: vi.fn().mockResolvedValue([
                  {
                    id: "a0000000-0000-4000-a000-000000000001",
                    status: "open",
                    fulfillmentStatus: "partially_fulfilled",
                    financialStatus: "pending",
                  },
                ]),
              }),
            }),
          }),
        };
        return callback(mockTx);
      },
    );

    const client = createProcedureClient(cancelOrder, {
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
        reason: expect.stringContaining("fulfilled or partially fulfilled"),
      },
    });
  });

  it("rejects cancelOrder on paid order when refundRemaining is false", async () => {
    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (callback: any) => {
        const mockTx = {
          select: vi.fn().mockReturnValue({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                for: vi.fn().mockResolvedValue([
                  {
                    id: "a0000000-0000-4000-a000-000000000001",
                    status: "open",
                    fulfillmentStatus: "unfulfilled",
                    financialStatus: "paid",
                  },
                ]),
              }),
            }),
          }),
        };
        return callback(mockTx);
      },
    );

    const client = createProcedureClient(cancelOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        orderId: "a0000000-0000-4000-a000-000000000001",
        refundRemaining: false,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      status: 400,
      data: {
        reason: expect.stringContaining("Unrefunded balance must be refunded"),
      },
    });
  });

  it("denies refundOrder to fulfillment staff (owner/manager only)", async () => {
    const client = createProcedureClient(refundOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      },
    });

    await expect(
      client({
        orderId: "a0000000-0000-4000-a000-000000000001",
        amount: 50000,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("rejects refundOrder on pending unpaid order with INVALID_STATE_TRANSITION (400)", async () => {
    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (callback: any) => {
        const mockTx = {
          select: vi.fn().mockReturnValue({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                for: vi.fn().mockResolvedValue([
                  {
                    id: "a0000000-0000-4000-a000-000000000001",
                    status: "open",
                    financialStatus: "pending",
                    totalPrice: "100000.00",
                  },
                ]),
              }),
            }),
          }),
        };
        return callback(mockTx);
      },
    );

    const client = createProcedureClient(refundOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        orderId: "a0000000-0000-4000-a000-000000000001",
        amount: 50000,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      status: 400,
      data: {
        reason: "Cannot refund an unpaid pending order",
      },
    });
  });

  it("rejects refundOrder when requested amount exceeds remaining refundable balance", async () => {
    let callCount = 0;
    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (callback: any) => {
        const mockTx = {
          select: vi.fn().mockImplementation(() => {
            callCount++;
            return {
              from: vi.fn().mockReturnValue({
                where: vi.fn().mockImplementation(() => {
                  if (callCount === 1) {
                    return {
                      for: vi.fn().mockResolvedValue([
                        {
                          id: "a0000000-0000-4000-a000-000000000001",
                          status: "open",
                          financialStatus: "paid",
                          totalPrice: "100000.00",
                        },
                      ]),
                    };
                  }
                  return Promise.resolve([{ totalRefunded: "80000.00" }]);
                }),
              }),
            };
          }),
        };
        return callback(mockTx);
      },
    );

    const client = createProcedureClient(refundOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        orderId: "a0000000-0000-4000-a000-000000000001",
        amount: 30000, // Remaining is 20000, 30000 exceeds it
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      message: expect.stringContaining("exceeds remaining refundable balance"),
      data: {
        maxRefundable: 20000,
        requested: 30000,
      },
    });
  });

  it("rejects refundOrder with restockItems when order already had a restocked refund", async () => {
    let callCount = 0;
    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (callback: any) => {
        const mockTx = {
          select: vi.fn().mockImplementation(() => {
            callCount++;
            return {
              from: vi.fn().mockReturnValue({
                where: vi.fn().mockImplementation(() => {
                  if (callCount === 1) {
                    return {
                      for: vi.fn().mockResolvedValue([
                        {
                          id: "a0000000-0000-4000-a000-000000000001",
                          status: "open",
                          financialStatus: "paid",
                          totalPrice: "100000.00",
                        },
                      ]),
                    };
                  }
                  if (callCount === 2) {
                    return Promise.resolve([{ totalRefunded: "20000.00" }]);
                  }
                  // Call 3: existingRestock query
                  return {
                    limit: vi
                      .fn()
                      .mockResolvedValue([
                        { id: "e0000000-0000-4000-a000-000000000001" },
                      ]),
                  };
                }),
              }),
            };
          }),
        };
        return callback(mockTx);
      },
    );

    const client = createProcedureClient(refundOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        orderId: "a0000000-0000-4000-a000-000000000001",
        amount: 10000,
        restockItems: [
          {
            orderItemId: "c0000000-0000-4000-a000-000000000001",
            locationId: "b0000000-0000-4000-a000-000000000001",
            quantity: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      message: expect.stringContaining(
        "Order items have already been restocked",
      ),
    });
  });

  it("rejects refundOrder with restockItems when quantity exceeds fulfilledQuantity", async () => {
    let callCount = 0;
    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (callback: any) => {
        const mockTx = {
          select: vi.fn().mockImplementation(() => {
            callCount++;
            return {
              from: vi.fn().mockReturnValue({
                where: vi.fn().mockImplementation(() => {
                  if (callCount === 1) {
                    return {
                      for: vi.fn().mockResolvedValue([
                        {
                          id: "a0000000-0000-4000-a000-000000000001",
                          status: "open",
                          financialStatus: "paid",
                          totalPrice: "100000.00",
                        },
                      ]),
                    };
                  }
                  if (callCount === 2) {
                    return Promise.resolve([{ totalRefunded: "0.00" }]);
                  }
                  if (callCount === 3) {
                    // Call 3: existingRestock query -> empty
                    return {
                      limit: vi.fn().mockResolvedValue([]),
                    };
                  }
                  // Call 4: orderItemRows
                  return Promise.resolve([
                    {
                      id: "c0000000-0000-4000-a000-000000000001",
                      fulfilledQuantity: 1,
                      productTitle: "Shirt",
                    },
                  ]);
                }),
              }),
            };
          }),
          insert: vi.fn().mockReturnValue({
            values: vi.fn().mockReturnValue({
              returning: vi
                .fn()
                .mockResolvedValue([
                  { id: "r0000000-0000-4000-a000-000000000001" },
                ]),
            }),
          }),
        };
        return callback(mockTx);
      },
    );

    const client = createProcedureClient(refundOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        orderId: "a0000000-0000-4000-a000-000000000001",
        amount: 10000,
        restockItems: [
          {
            orderItemId: "c0000000-0000-4000-a000-000000000001",
            locationId: "b0000000-0000-4000-a000-000000000001",
            quantity: 3, // fulfilledQuantity is 1
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      message: expect.stringContaining("exceeds fulfilled quantity"),
    });
  });
});

describe("Order archiveOrder (TASK-7.2 PR B)", () => {
  beforeEach(() => {
    vi.spyOn(db, "transaction").mockImplementation(async (cb: any) => cb(db));
  });

  it("denies archiveOrder to fulfillment staff (owner/manager only)", async () => {
    const client = createProcedureClient(archiveOrder, {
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
    });
  });

  it("rejects archiveOrder on unfulfilled order with INVALID_STATE_TRANSITION (400)", async () => {
    vi.spyOn(db.query.orders, "findFirst").mockResolvedValueOnce({
      id: "a0000000-0000-4000-a000-000000000001",
      status: "open",
      financialStatus: "paid",
      fulfillmentStatus: "unfulfilled",
    } as any);

    const client = createProcedureClient(archiveOrder, {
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
    });
  });

  it("successfully archives open, fulfilled, and paid order", async () => {
    vi.spyOn(db.query.orders, "findFirst").mockResolvedValueOnce({
      id: "a0000000-0000-4000-a000-000000000001",
      status: "open",
      financialStatus: "paid",
      fulfillmentStatus: "fulfilled",
    } as any);

    vi.spyOn(db, "update").mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue([]),
      }),
    } as any);

    vi.spyOn(db, "insert").mockReturnValue({
      values: vi.fn().mockResolvedValue([]),
    } as any);

    const client = createProcedureClient(archiveOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    const res = await client({
      orderId: "a0000000-0000-4000-a000-000000000001",
    });

    expect(res.status).toBe("archived");
  });
});
