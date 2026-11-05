import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import { opsSummary, summary } from "@/orpc/router/dashboard.ts";
import {
  dashboardSearchSchema,
  dashboardSummaryOutputSchema,
  opsSummaryOutputSchema,
} from "@/orpc/schema/dashboard.ts";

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

describe("Dashboard Search Schema Validation (TASK-10.1b)", () => {
  it("defaults period to 7d when no input is provided", () => {
    const parsed = dashboardSearchSchema.parse({});
    expect(parsed.period).toBe("7d");
    expect(parsed.from).toBeUndefined();
    expect(parsed.to).toBeUndefined();
  });

  it("strips from and to when period is not custom", () => {
    const parsed = dashboardSearchSchema.parse({
      period: "30d",
      from: "2026-01-01",
      to: "2026-01-30",
    });
    expect(parsed.period).toBe("30d");
    expect(parsed.from).toBeUndefined();
    expect(parsed.to).toBeUndefined();
  });

  it("requires both from and to when period is custom", () => {
    expect(() =>
      dashboardSearchSchema.parse({
        period: "custom",
        from: "2026-01-01",
      }),
    ).toThrow();

    expect(() =>
      dashboardSearchSchema.parse({
        period: "custom",
        to: "2026-01-01",
      }),
    ).toThrow();
  });

  it("throws error when from > to", () => {
    expect(() =>
      dashboardSearchSchema.parse({
        period: "custom",
        from: "2026-05-10",
        to: "2026-05-01",
      }),
    ).toThrow();
  });

  it("throws error when custom range exceeds 366 days", () => {
    expect(() =>
      dashboardSearchSchema.parse({
        period: "custom",
        from: "2025-01-01",
        to: "2026-02-01", // > 366 days
      }),
    ).toThrow();
  });

  it("accepts valid custom range <= 366 days", () => {
    const parsed = dashboardSearchSchema.parse({
      period: "custom",
      from: "2026-01-01",
      to: "2026-01-15",
    });
    expect(parsed.period).toBe("custom");
    expect(parsed.from).toBe("2026-01-01");
    expect(parsed.to).toBe("2026-01-15");
  });
});

describe("Dashboard Output Schema Invariants (TASK-10.1b)", () => {
  it("validates that OpsSummaryOutputSchema has strictly zero monetary keys", () => {
    const allowedKeys = ["pendingFulfillment", "lowStockItems", "totalOrders"];
    const shape = opsSummaryOutputSchema.shape;
    const schemaKeys = Object.keys(shape);

    expect(schemaKeys.sort()).toEqual(allowedKeys.sort());

    const monetaryForbiddenKeys = [
      "grossSales",
      "netSales",
      "aov",
      "salesTrend",
      "topProducts",
      "recentOrders",
      "revenue",
      "totalPrice",
    ];

    for (const forbidden of monetaryForbiddenKeys) {
      expect(schemaKeys).not.toContain(forbidden);
    }
  });

  it("validates dashboardSummaryOutputSchema structure", () => {
    const sample = {
      grossSales: 1000000,
      netSales: 950000,
      totalOrders: 10,
      aov: 100000,
      pendingFulfillment: 3,
      salesTrend: [
        {
          date: "2026-11-01T00:00:00",
          label: "01/11",
          grossSales: 500000,
          netSales: 475000,
          orderCount: 5,
        },
      ],
      lowStockItems: [
        {
          variantId: "00000000-0000-4000-a000-000000000001",
          productId: "00000000-0000-4000-a000-000000000002",
          productTitle: "Test Product",
          inventoryQuantity: 2,
        },
      ],
      recentOrders: [
        {
          id: "00000000-0000-4000-a000-000000000003",
          orderNumber: "#1001",
          createdAt: new Date().toISOString(),
          status: "open",
          financialStatus: "paid",
          fulfillmentStatus: "unfulfilled",
          customerName: "Nguyen Van A",
          itemCount: 2,
          totalPrice: "500000.00",
        },
      ],
      topProducts: [
        {
          variantId: "00000000-0000-4000-a000-000000000001",
          productId: "00000000-0000-4000-a000-000000000002",
          productTitle: "Test Product",
          unitsSold: 20,
          totalRevenue: 2000000,
        },
      ],
    };

    const parsed = dashboardSummaryOutputSchema.parse(sample);
    expect(parsed.grossSales).toBe(1000000);
    expect(parsed.salesTrend).toHaveLength(1);
    expect(parsed.lowStockItems).toHaveLength(1);
    expect(parsed.topProducts).toHaveLength(1);
  });
});

describe("Dashboard Procedures RBAC Guards & Execution (TASK-10.1b)", () => {
  it("dashboard.summary strictly returns 403 FORBIDDEN for fulfillment and marketing roles", async () => {
    const fulfillmentClient = createProcedureClient(summary, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    await expect(fulfillmentClient({ period: "7d" })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Role 'fulfillment' is not authorized to view store financials",
    });

    const marketingClient = createProcedureClient(summary, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    await expect(marketingClient({ period: "7d" })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Role 'marketing' is not authorized to view store financials",
    });
  });

  it("dashboard.opsSummary returns 200 OK for fulfillment and marketing roles with NO financial keys in response", async () => {
    let callIdx = 0;
    const createQueryMock = (resolveValue: any) => {
      const builder: any = {
        from: vi.fn(() => builder),
        innerJoin: vi.fn(() => builder),
        leftJoin: vi.fn(() => builder),
        where: vi.fn(() => builder),
        groupBy: vi.fn(() => builder),
        having: vi.fn(() => builder),
        orderBy: vi.fn(() => builder),
        limit: vi.fn(() => builder),
        offset: vi.fn(() => builder),
        as: vi.fn(() => builder),
        then: (onfulfilled: any, onrejected: any) =>
          Promise.resolve(resolveValue).then(onfulfilled, onrejected),
      };
      return builder;
    };

    const selectMock = vi.spyOn(db, "select").mockImplementation((() => {
      callIdx++;
      // Call 1: totalOrders -> [{ count: 42 }]
      // Call 2: pendingFulfillment -> [{ count: 15 }]
      // Call 3: lowStockItems -> [{ variantId: ... }]
      if (callIdx % 3 === 1) {
        return createQueryMock([{ count: 42 }]);
      }
      if (callIdx % 3 === 2) {
        return createQueryMock([{ count: 15 }]);
      }
      return createQueryMock([
        {
          variantId: "00000000-0000-4000-a000-000000000010",
          productId: "00000000-0000-4000-a000-000000000020",
          productTitle: "Áo Thun Basic",
          variantTitle: "Trắng / M",
          sku: "AT-WHT-M",
          inventoryQuantity: 2,
          locationName: "Kho Quận 1",
          locationId: "00000000-0000-4000-a000-000000000030",
          imageUrl: "https://example.com/item.png",
        },
      ]);
    }) as any);

    try {
      const fulfillmentClient = createProcedureClient(opsSummary, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("fulfillment"),
          store: mockStore,
        }),
      });

      const resFulfillment = await fulfillmentClient({ period: "7d" });
      expect(resFulfillment).toBeDefined();
      expect(resFulfillment.totalOrders).toBe(42);
      expect(resFulfillment.pendingFulfillment).toBe(15);
      expect(resFulfillment.lowStockItems).toHaveLength(1);

      // Strictly assert absence of all financial keys
      const forbiddenKeys = [
        "grossSales",
        "netSales",
        "aov",
        "salesTrend",
        "topProducts",
        "recentOrders",
      ];
      for (const k of forbiddenKeys) {
        expect(resFulfillment).not.toHaveProperty(k);
      }

      const marketingClient = createProcedureClient(opsSummary, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("marketing"),
          store: mockStore,
        }),
      });

      const resMarketing = await marketingClient({ period: "30d" });
      expect(resMarketing).toBeDefined();
      expect(resMarketing.totalOrders).toBe(42);
      for (const k of forbiddenKeys) {
        expect(resMarketing).not.toHaveProperty(k);
      }
    } finally {
      selectMock.mockRestore();
    }
  });

  it("dashboard.summary executes for owner and manager returning full payload with O(1) query", async () => {
    let selectCallCount = 0;
    const createQueryMock = (resolveValue: any) => {
      const builder: any = {
        from: vi.fn(() => builder),
        innerJoin: vi.fn(() => builder),
        leftJoin: vi.fn(() => builder),
        where: vi.fn(() => builder),
        groupBy: vi.fn(() => builder),
        having: vi.fn(() => builder),
        orderBy: vi.fn(() => builder),
        limit: vi.fn(() => builder),
        offset: vi.fn(() => builder),
        as: vi.fn(() => builder),
        then: (onfulfilled: any, onrejected: any) =>
          Promise.resolve(resolveValue).then(onfulfilled, onrejected),
      };
      return builder;
    };

    const selectMock = vi.spyOn(db, "select").mockImplementation((() => {
      selectCallCount++;
      // Call 1: refundSubquery
      if (selectCallCount === 1) {
        return createQueryMock([]);
      }
      // Call 2: trend query
      if (selectCallCount === 2) {
        return createQueryMock([
          {
            bucketKey: "2026-11-04",
            bucketDate: "2026-11-04T00:00:00",
            label: "04/11",
            grossSales: "1000000.00",
            orderCount: 5,
            totalRefunded: "50000.00",
          },
        ]);
      }
      // Call 3: pending fulfillment
      if (selectCallCount === 3) {
        return createQueryMock([{ count: 8 }]);
      }
      // Call 4: low stock items
      if (selectCallCount === 4) {
        return createQueryMock([
          {
            variantId: "00000000-0000-4000-a000-000000000010",
            productId: "00000000-0000-4000-a000-000000000020",
            productTitle: "Áo Polo",
            variantTitle: "Đen / L",
            sku: "POLO-BLK-L",
            inventoryQuantity: 3,
            locationName: "Kho Tổng",
            locationId: "00000000-0000-4000-a000-000000000030",
            imageUrl: null,
          },
        ]);
      }
      // Call 5: recent orders
      if (selectCallCount === 5) {
        return createQueryMock([
          {
            id: "00000000-0000-4000-a000-000000000001",
            orderNumber: "#1001",
            createdAt: new Date("2026-11-04T10:00:00Z"),
            status: "open",
            financialStatus: "paid",
            fulfillmentStatus: "unfulfilled",
            customerName: "Trần Thị B",
            customerPhone: "0901234567",
            customerEmail: "b@test.com",
            totalPrice: "250000.00",
            itemCount: 2,
          },
        ]);
      }
      // Call 6: top products
      if (selectCallCount === 6) {
        return createQueryMock([
          {
            variantId: "00000000-0000-4000-a000-000000000010",
            productId: "00000000-0000-4000-a000-000000000020",
            productTitle: "Áo Polo",
            variantTitle: "Đen / L",
            sku: "POLO-BLK-L",
            unitsSold: 15,
            totalRevenue: "3750000.00",
            imageUrl: null,
          },
        ]);
      }
      return createQueryMock([]);
    }) as any);

    try {
      const ownerClient = createProcedureClient(summary, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const res = await ownerClient({ period: "30d" });
      expect(res).toBeDefined();
      expect(res.grossSales).toBe(1000000);
      expect(res.netSales).toBe(950000);
      expect(res.totalOrders).toBe(5);
      expect(res.aov).toBe(200000); // 1,000,000 / 5
      expect(res.pendingFulfillment).toBe(8);
      expect(res.salesTrend).toHaveLength(30); // 30 daily buckets for 30d
      expect(res.lowStockItems).toHaveLength(1);
      expect(res.recentOrders).toHaveLength(1);
      expect(res.topProducts).toHaveLength(1);

      // Verify query calls count: 6 calls total (trend with refund subquery, pending, lowstock, recent, top)
      // for 30d, demonstrating O(1) query complexity without N+1 per day.
      expect(selectCallCount).toBe(6);
    } finally {
      selectMock.mockRestore();
    }
  });
});
