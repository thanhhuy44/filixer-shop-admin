import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  adjustLevel,
  createLocation,
  escapeLikePattern,
  listAdjustments,
  listLevels,
  listLocations,
  transferStock,
} from "@/orpc/router/inventory.ts";
import {
  AdjustLevelInputSchema,
  CreateLocationInputSchema,
  ListAdjustmentsInputSchema,
  ListInventoryLevelsInputSchema,
  LOW_STOCK_THRESHOLD,
  TransferStockInputSchema,
} from "@/orpc/schema/inventory.ts";

const mockUser: AuthenticatedUser = {
  id: "00000000-0000-4000-a000-000000000001",
  email: "inventory@filixer.uk",
  name: "Warehouse Specialist",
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

describe("Inventory Schemas Validation (TASK-4.1)", () => {
  it("validates AdjustLevelInputSchema requires non-zero delta and valid reason", () => {
    const invalidZero = AdjustLevelInputSchema.safeParse({
      variantId: "30000000-0000-4000-a000-000000000001",
      locationId: "40000000-0000-4000-a000-000000000001",
      delta: 0,
      reason: "received",
    });
    expect(invalidZero.success).toBe(false);

    const invalidReason = AdjustLevelInputSchema.safeParse({
      variantId: "30000000-0000-4000-a000-000000000001",
      locationId: "40000000-0000-4000-a000-000000000001",
      delta: 5,
      reason: "invalid_reason" as any,
    });
    expect(invalidReason.success).toBe(false);

    const valid = AdjustLevelInputSchema.safeParse({
      variantId: "30000000-0000-4000-a000-000000000001",
      locationId: "40000000-0000-4000-a000-000000000001",
      delta: 10,
      reason: "received",
      note: "Batch intake",
    });
    expect(valid.success).toBe(true);
  });

  it("validates TransferStockInputSchema requires distinct locations and positive quantity", () => {
    const sameLoc = TransferStockInputSchema.safeParse({
      variantId: "30000000-0000-4000-a000-000000000001",
      fromLocationId: "40000000-0000-4000-a000-000000000001",
      toLocationId: "40000000-0000-4000-a000-000000000001",
      quantity: 5,
    });
    expect(sameLoc.success).toBe(false);

    const negativeQty = TransferStockInputSchema.safeParse({
      variantId: "30000000-0000-4000-a000-000000000001",
      fromLocationId: "40000000-0000-4000-a000-000000000001",
      toLocationId: "40000000-0000-4000-a000-000000000002",
      quantity: -2,
    });
    expect(negativeQty.success).toBe(false);

    const valid = TransferStockInputSchema.safeParse({
      variantId: "30000000-0000-4000-a000-000000000001",
      fromLocationId: "40000000-0000-4000-a000-000000000001",
      toLocationId: "40000000-0000-4000-a000-000000000002",
      quantity: 8,
    });
    expect(valid.success).toBe(true);
  });

  it("validates ListInventoryLevelsInputSchema and ListAdjustmentsInputSchema defaults", () => {
    const parsedLevels = ListInventoryLevelsInputSchema.parse({});
    expect(parsedLevels.page).toBe(1);
    expect(parsedLevels.limit).toBe(50);
    expect(parsedLevels.stockStatus).toBe("all");
    expect(LOW_STOCK_THRESHOLD).toBe(5);

    const parsedAdj = ListAdjustmentsInputSchema.parse({});
    expect(parsedAdj.page).toBe(1);
    expect(parsedAdj.limit).toBe(50);

    const parsedLoc = CreateLocationInputSchema.parse({ name: "Kho Q7" });
    expect(parsedLoc.country).toBe("VN");
    expect(parsedLoc.isFulfillmentOrigin).toBe(true);
  });

  it("escapes LIKE patterns correctly preventing wildcard injection", () => {
    expect(escapeLikePattern("100% Cotton")).toBe("100\\% Cotton");
    expect(escapeLikePattern("item_1")).toBe("item\\_1");
    expect(escapeLikePattern("path\\file")).toBe("path\\\\file");
    expect(escapeLikePattern("normal text")).toBe("normal text");
  });
});

describe("RBAC Permissions on Inventory Procedures (TASK-4.1)", () => {
  it("allows fulfillment role to read and mutate inventory", async () => {
    const clientLevels = createProcedureClient(listLevels, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          innerJoin: () => ({
            innerJoin: () => ({
              where: async () => [{ total: 0 }],
            }),
          }),
        }),
      } as any)
      // Inventory image subquery: select().from().where().orderBy().limit(1)
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: () => ({}),
            }),
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          innerJoin: () => ({
            innerJoin: () => ({
              where: () => ({
                orderBy: () => ({
                  limit: () => ({
                    offset: async () => [],
                  }),
                }),
              }),
            }),
          }),
        }),
      } as any);

    const res = await clientLevels({});
    expect(res.items).toEqual([]);
    selectSpy.mockRestore();
  });

  it("listLevels returns mapped items with committed=0 and available=quantity-committed", async () => {
    const clientLevels = createProcedureClient(listLevels, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    const mockRow = {
      id: "50000000-0000-4000-a000-000000000001",
      variantId: "30000000-0000-4000-a000-000000000001",
      locationId: "40000000-0000-4000-a000-000000000001",
      productId: "60000000-0000-4000-a000-000000000001",
      productTitle: "Áo Thun Cotton",
      variantTitle: "L / Xanh",
      sku: "AT-COTTON-L-BLU",
      barcode: "8938500123456",
      quantity: 12,
      updatedAt: new Date("2026-01-01T12:00:00Z"),
      imageUrl: "https://cdn.filixer.uk/images/shirt.jpg",
    };

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          innerJoin: () => ({
            innerJoin: () => ({
              where: async () => [{ total: 1 }],
            }),
          }),
        }),
      } as any)
      // Inventory image subquery: select().from().where().orderBy().limit(1)
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: () => ({}),
            }),
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          innerJoin: () => ({
            innerJoin: () => ({
              where: () => ({
                orderBy: () => ({
                  limit: () => ({
                    offset: async () => [mockRow],
                  }),
                }),
              }),
            }),
          }),
        }),
      } as any);

    const res = await clientLevels({ q: "Cotton", stockStatus: "in" });
    expect(res.total).toBe(1);
    expect(res.items).toHaveLength(1);
    const item = res.items[0];
    expect(item.productTitle).toBe("Áo Thun Cotton");
    expect(item.variantLabel).toBe("L / Xanh");
    expect(item.sku).toBe("AT-COTTON-L-BLU");
    expect(item.barcode).toBe("8938500123456");
    expect(item.quantity).toBe(12);
    expect(item.committed).toBe(0);
    expect(item.available).toBe(12);
    expect(item.imageUrl).toBe("https://cdn.filixer.uk/images/shirt.jpg");

    selectSpy.mockRestore();
  });

  it("forbids marketing role from accessing inventory module", async () => {
    const client = createProcedureClient(listLevels, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    await expect(client({})).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("forbids marketing role from adjusting inventory", async () => {
    const client = createProcedureClient(adjustLevel, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    await expect(
      client({
        variantId: "30000000-0000-4000-a000-000000000001",
        locationId: "40000000-0000-4000-a000-000000000001",
        delta: 5,
        reason: "received",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

describe("Inventory Adjustments & Stock Transfers via Transactions (TASK-4.1)", () => {
  it("adjustLevel increments stock and logs immutable adjustment", async () => {
    const client = createProcedureClient(adjustLevel, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    const mockLocation = { id: "40000000-0000-4000-a000-000000000001" };
    const mockVariant = { id: "30000000-0000-4000-a000-000000000001" };
    const mockLevel = {
      id: "50000000-0000-4000-a000-000000000001",
      variantId: mockVariant.id,
      locationId: mockLocation.id,
      quantity: 10,
    };
    const mockAdjustment = {
      id: "60000000-0000-4000-a000-000000000001",
      delta: 5,
      newQuantity: 15,
    };

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => {
        const mockTx = {
          query: {
            locations: { findFirst: async () => mockLocation },
            productVariants: { findFirst: async () => mockVariant },
          },
          insert: () => ({
            values: () => ({
              onConflictDoNothing: async () => [],
              returning: async () => [mockAdjustment],
            }),
          }),
          select: () => ({
            from: () => ({
              where: () => ({
                for: async () => [mockLevel],
              }),
            }),
          }),
          update: () => ({
            set: () => ({
              where: async () => [],
            }),
          }),
        };
        return cb(mockTx);
      });

    const res = await client({
      variantId: mockVariant.id,
      locationId: mockLocation.id,
      delta: 5,
      reason: "received",
      note: "PO-1234",
    });

    expect(res.quantity).toBe(15);
    expect(res.adjustmentId).toBe(mockAdjustment.id);
    txSpy.mockRestore();
  });

  it("adjustLevel rejects deduction exceeding available stock with INSUFFICIENT_STOCK", async () => {
    const client = createProcedureClient(adjustLevel, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    const mockLocation = { id: "40000000-0000-4000-a000-000000000001" };
    const mockVariant = { id: "30000000-0000-4000-a000-000000000001" };
    const mockLevel = {
      id: "50000000-0000-4000-a000-000000000001",
      variantId: mockVariant.id,
      locationId: mockLocation.id,
      quantity: 4, // only 4 available
    };

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => {
        const mockTx = {
          query: {
            locations: { findFirst: async () => mockLocation },
            productVariants: { findFirst: async () => mockVariant },
          },
          insert: () => ({
            values: () => ({
              onConflictDoNothing: async () => [],
            }),
          }),
          select: () => ({
            from: () => ({
              where: () => ({
                for: async () => [mockLevel],
              }),
            }),
          }),
        };
        return cb(mockTx);
      });

    await expect(
      client({
        variantId: mockVariant.id,
        locationId: mockLocation.id,
        delta: -10, // Requesting -10 when only 4 available
        reason: "damaged",
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("Insufficient stock"),
      data: { code: "INSUFFICIENT_STOCK" },
    });

    txSpy.mockRestore();
  });

  it("transferStock atomically decreases source, increases destination, and logs 2 adjustments with shared referenceId", async () => {
    const client = createProcedureClient(transferStock, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockVariant = { id: "30000000-0000-4000-a000-000000000001" };
    const mockFromLoc = {
      id: "40000000-0000-4000-a000-000000000001",
      name: "Kho Chính",
    };
    const mockToLoc = {
      id: "40000000-0000-4000-a000-000000000002",
      name: "Cửa hàng Q1",
    };

    const mockFromLevel = {
      id: "50000000-0000-4000-a000-000000000001",
      quantity: 20,
    };
    const mockToLevel = {
      id: "50000000-0000-4000-a000-000000000002",
      quantity: 5,
    };

    let loggedAdjustments: any[] = [];
    let selectCount = 0;

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => {
        const mockTx = {
          query: {
            productVariants: { findFirst: async () => mockVariant },
            locations: {
              findFirst: async () => mockFromLoc,
            },
          },
          insert: () => ({
            values: (val: any) => {
              if (Array.isArray(val) && val[0]?.reason === "transfer") {
                loggedAdjustments = val;
              }
              return {
                onConflictDoNothing: async () => [],
                returning: async () => [],
              };
            },
          }),
          select: () => ({
            from: () => ({
              where: () => ({
                for: async () => {
                  selectCount++;
                  return selectCount % 2 === 1
                    ? [mockFromLevel]
                    : [mockToLevel];
                },
              }),
            }),
          }),
          update: () => ({
            set: () => ({
              where: async () => [],
            }),
          }),
        };
        return cb(mockTx);
      });

    const res = await client({
      variantId: mockVariant.id,
      fromLocationId: mockFromLoc.id,
      toLocationId: mockToLoc.id,
      quantity: 7,
      note: "Restock showroom",
    });

    expect(res.from.quantity).toBe(13); // 20 - 7
    expect(res.to.quantity).toBe(12); // 5 + 7
    expect(res.referenceId).toBeDefined();

    // Exactly 2 adjustments created sharing the same referenceId
    expect(loggedAdjustments).toHaveLength(2);
    expect(loggedAdjustments[0].referenceId).toBe(res.referenceId);
    expect(loggedAdjustments[1].referenceId).toBe(res.referenceId);
    expect(loggedAdjustments[0].delta).toBe(-7);
    expect(loggedAdjustments[1].delta).toBe(7);
    expect(loggedAdjustments[0].reason).toBe("transfer");
    expect(loggedAdjustments[1].reason).toBe("transfer");

    txSpy.mockRestore();
  });

  it("transferStock rejects transfer when source has insufficient stock", async () => {
    const client = createProcedureClient(transferStock, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockVariant = { id: "30000000-0000-4000-a000-000000000001" };
    const mockFromLoc = {
      id: "40000000-0000-4000-a000-000000000001",
      name: "Kho Chính",
    };
    const mockToLoc = {
      id: "40000000-0000-4000-a000-000000000002",
      name: "Cửa hàng Q1",
    };

    const mockFromLevel = {
      id: "50000000-0000-4000-a000-000000000001",
      quantity: 3, // only 3 available
    };

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => {
        const mockTx = {
          query: {
            productVariants: { findFirst: async () => mockVariant },
            locations: { findFirst: async () => mockFromLoc },
          },
          insert: () => ({
            values: () => ({
              onConflictDoNothing: async () => [],
            }),
          }),
          select: () => ({
            from: () => ({
              where: () => ({
                for: async () => [mockFromLevel],
              }),
            }),
          }),
        };
        return cb(mockTx);
      });

    await expect(
      client({
        variantId: mockVariant.id,
        fromLocationId: mockFromLoc.id,
        toLocationId: mockToLoc.id,
        quantity: 10, // Requesting 10 when only 3 available
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("Insufficient stock for transfer"),
      data: { code: "INSUFFICIENT_STOCK" },
    });

    txSpy.mockRestore();
  });

  it("createLocation creates location and listLocations retrieves it", async () => {
    const clientCreate = createProcedureClient(createLocation, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const clientList = createProcedureClient(listLocations, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    const mockCreated = {
      id: "40000000-0000-4000-a000-000000000001",
      name: "Kho Bình Thạnh",
      addressLine1: "123 Xô Viết Nghệ Tĩnh",
      addressLine2: null,
      city: "TP.HCM",
      country: "VN",
      isActive: true,
      isFulfillmentOrigin: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insertSpy = vi.spyOn(db, "insert").mockReturnValueOnce({
      values: () => ({
        returning: async () => [mockCreated],
      }),
    } as any);

    const findManySpy = vi
      .spyOn(db.query.locations, "findMany")
      .mockResolvedValueOnce([mockCreated]);

    const created = await clientCreate({
      name: "Kho Bình Thạnh",
      addressLine1: "123 Xô Viết Nghệ Tĩnh",
      city: "TP.HCM",
    });
    expect(created.name).toBe("Kho Bình Thạnh");

    const list = await clientList();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(mockCreated.id);

    insertSpy.mockRestore();
    findManySpy.mockRestore();
  });

  it("listAdjustments retrieves ledger sorted newest first", async () => {
    const client = createProcedureClient(listAdjustments, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    const mockAdjustments = [
      {
        id: "70000000-0000-4000-a000-000000000001",
        variantId: "30000000-0000-4000-a000-000000000001",
        locationId: "40000000-0000-4000-a000-000000000001",
        staffId: mockUser.id,
        delta: 10,
        reason: "received" as const,
        note: "PO-555",
        referenceId: null,
        previousQuantity: 0,
        newQuantity: 10,
        createdAt: new Date(),
      },
    ];

    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async () => [{ total: 1 }],
      }),
    } as any);

    const findManySpy = vi
      .spyOn(db.query.inventoryAdjustments, "findMany")
      .mockResolvedValueOnce(mockAdjustments);

    const res = await client({});
    expect(res.items).toHaveLength(1);
    expect(res.items[0].reason).toBe("received");
    expect(res.items[0].delta).toBe(10);
    expect(res.total).toBe(1);

    selectSpy.mockRestore();
    findManySpy.mockRestore();
  });
});
