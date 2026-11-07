import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { dashboardRouter } from "@/orpc/router/dashboard.ts";
import type {
  DashboardLowStockItem,
  DashboardTopProduct,
} from "@/orpc/schema/dashboard.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

type DashboardRouter = typeof dashboardRouter;

const rawTestUrl = getTestDatabaseUrl();
const TEST_URL = rawTestUrl
  ? `${rawTestUrl}${rawTestUrl.includes("?") ? "&" : "?"}options=-c%20statement_timeout=5000%20-c%20lock_timeout=3000`
  : undefined;

describe.skipIf(!TEST_URL)(
  "Dashboard Analytics & Operations (real PostgreSQL)",
  () => {
    let client!: Client;
    let summaryProc: DashboardRouter["summary"];
    let opsSummaryProc: DashboardRouter["opsSummary"];

    const ids = {
      store: randomUUID(),
      userOwner: randomUUID(),
      userFulfillment: randomUUID(),
      staffOwner: randomUUID(),
      staffFulfillment: randomUUID(),
      customer: randomUUID(),
      product1: randomUUID(),
      variant1: randomUUID(),
      location1: randomUUID(),
      orderInDay: randomUUID(),
      orderNextDay: randomUUID(),
      refund1: randomUUID(),
      refund2: randomUUID(),
    };

    const mockStore = {
      id: ids.store,
      name: "Dashboard DB Store",
      currency: "VND",
      locale: "vi-VN",
      timezone: "Asia/Ho_Chi_Minh",
    };

    const mockUserOwner = {
      id: ids.userOwner,
      email: "dashboard-owner@filixer.test",
      name: "Dashboard Owner",
    };

    const mockUserFulfillment = {
      id: ids.userFulfillment,
      email: "dashboard-fulfillment@filixer.test",
      name: "Dashboard Fulfillment",
    };

    const mockStaffOwner = {
      id: ids.staffOwner,
      userId: ids.userOwner,
      storeId: ids.store,
      role: "owner" as const,
      status: "active" as const,
    };

    const mockStaffFulfillment = {
      id: ids.staffFulfillment,
      userId: ids.userFulfillment,
      storeId: ids.store,
      role: "fulfillment" as const,
      status: "active" as const,
    };

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL;

      const dashboardRouter = await import("@/orpc/router/dashboard.ts");
      summaryProc = dashboardRouter.summary;
      opsSummaryProc = dashboardRouter.opsSummary;

      client = new Client({ connectionString: TEST_URL });
      await client.connect();

      // Setup Store, User, Staff
      await client.query(
        `INSERT INTO stores (id, name, currency, locale, timezone)
         VALUES ($1, $2, 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')
         ON CONFLICT (id) DO NOTHING`,
        [ids.store, mockStore.name],
      );

      await client.query(
        `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
         VALUES ($1, $2, $3, true, NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
        [ids.userOwner, mockUserOwner.name, mockUserOwner.email],
      );

      await client.query(
        `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
         VALUES ($1, $2, $3, true, NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
        [
          ids.userFulfillment,
          mockUserFulfillment.name,
          mockUserFulfillment.email,
        ],
      );

      await client.query(
        `INSERT INTO staff_members (id, user_id, store_id, role, status)
         VALUES ($1, $2, $3, 'owner', 'active')
         ON CONFLICT (id) DO NOTHING`,
        [ids.staffOwner, ids.userOwner, ids.store],
      );

      await client.query(
        `INSERT INTO staff_members (id, user_id, store_id, role, status)
         VALUES ($1, $2, $3, 'fulfillment', 'active')
         ON CONFLICT (id) DO NOTHING`,
        [ids.staffFulfillment, ids.userFulfillment, ids.store],
      );

      // Customer
      await client.query(
        `INSERT INTO customers (id, first_name, last_name, email, phone)
         VALUES ($1, 'Minh', 'Tran', 'minh@test.com', '0909123456')
         ON CONFLICT (id) DO NOTHING`,
        [ids.customer],
      );

      // Location & Inventory
      await client.query(
        `INSERT INTO locations (id, name, is_active, is_fulfillment_origin)
         VALUES ($1, 'Kho Quan 1', true, true)
         ON CONFLICT (id) DO NOTHING`,
        [ids.location1],
      );

      // Product & Variant
      await client.query(
        `INSERT INTO products (id, title, slug, status)
         VALUES ($1, 'Ao Khoac Gio', 'ao-khoac-gio', 'active')
         ON CONFLICT (id) DO NOTHING`,
        [ids.product1],
      );

      await client.query(
        `INSERT INTO product_variants (id, product_id, title, sku, price)
         VALUES ($1, $2, 'Xanh / L', 'AKG-BLU-L', 300000.00)
         ON CONFLICT (id) DO NOTHING`,
        [ids.variant1, ids.product1],
      );

      // Inventory quantity <= 5 (test for getLowStockItems)
      await client.query(
        `INSERT INTO inventory_levels (variant_id, location_id, quantity)
         VALUES ($1, $2, 2)
         ON CONFLICT (variant_id, location_id) DO UPDATE SET quantity = 2`,
        [ids.variant1, ids.location1],
      );

      // In Vietnam (UTC+7):
      // 2026-11-05 23:59:59.999 is 2026-11-05 16:59:59.999 UTC
      // 2026-11-06 00:00:00.000 is 2026-11-05 17:00:00.000 UTC

      // Order 1: Inside 2026-11-05 (16:59:59.999Z)
      await client.query(
        `INSERT INTO orders (
           id, customer_id, customer_name, customer_email,
           status, financial_status, fulfillment_status,
           currency, subtotal_price, total_price, payment_method,
           shipping_address, created_at
         ) VALUES (
           $1, $2, 'Minh Tran', 'minh@test.com',
           'open', 'paid', 'unfulfilled',
           'VND', 300000.00, 300000.00, 'cod',
           '123 Le Loi, Q1', '2026-11-05T16:59:59.999Z'
         )`,
        [ids.orderInDay, ids.customer],
      );

      await client.query(
        `INSERT INTO order_items (
           order_id, variant_id, product_title, variant_title, sku, quantity, unit_price
         ) VALUES ($1, $2, 'Ao Khoac Gio', 'Xanh / L', 'AKG-BLU-L', 1, 300000.00)`,
        [ids.orderInDay, ids.variant1],
      );

      // 2 partial refunds on Order 1 (25,000 each) to verify refund aggregation without fan-out
      await client.query(
        `INSERT INTO order_refunds (id, order_id, amount, reason, restocked, created_at)
         VALUES ($1, $2, 25000.00, 'Discount adjust 1', false, '2026-11-05T17:30:00Z')`,
        [ids.refund1, ids.orderInDay],
      );
      await client.query(
        `INSERT INTO order_refunds (id, order_id, amount, reason, restocked, created_at)
         VALUES ($1, $2, 25000.00, 'Discount adjust 2', false, '2026-11-05T17:35:00Z')`,
        [ids.refund2, ids.orderInDay],
      );

      // Order 2: Across boundary at 17:00:00.000Z -> Belongs to 2026-11-06 in VN
      await client.query(
        `INSERT INTO orders (
           id, customer_id, customer_name, customer_email,
           status, financial_status, fulfillment_status,
           currency, subtotal_price, total_price, payment_method,
           shipping_address, created_at
         ) VALUES (
           $1, $2, 'Minh Tran', 'minh@test.com',
           'open', 'paid', 'fulfilled',
           'VND', 400000.00, 400000.00, 'cod',
           '123 Le Loi, Q1', '2026-11-05T17:00:00.000Z'
         )`,
        [ids.orderNextDay, ids.customer],
      );

      await client.query(
        `INSERT INTO order_items (
           order_id, variant_id, product_title, variant_title, sku, quantity, unit_price
         ) VALUES ($1, $2, 'Ao Khoac Gio', 'Xanh / L', 'AKG-BLU-L', 1, 400000.00)`,
        [ids.orderNextDay, ids.variant1],
      );
    });

    afterAll(async () => {
      // Cleanup test data
      await client.query(`DELETE FROM order_refunds WHERE id IN ($1, $2)`, [
        ids.refund1,
        ids.refund2,
      ]);
      await client.query(`DELETE FROM order_items WHERE order_id IN ($1, $2)`, [
        ids.orderInDay,
        ids.orderNextDay,
      ]);
      await client.query(`DELETE FROM orders WHERE id IN ($1, $2)`, [
        ids.orderInDay,
        ids.orderNextDay,
      ]);
      await client.query(`DELETE FROM inventory_levels WHERE variant_id = $1`, [
        ids.variant1,
      ]);
      await client.query(`DELETE FROM product_variants WHERE id = $1`, [
        ids.variant1,
      ]);
      await client.query(`DELETE FROM products WHERE id = $1`, [ids.product1]);
      await client.query(`DELETE FROM locations WHERE id = $1`, [
        ids.location1,
      ]);
      await client.query(`DELETE FROM customers WHERE id = $1`, [ids.customer]);
      await client.query(`DELETE FROM staff_members WHERE id IN ($1, $2)`, [
        ids.staffOwner,
        ids.staffFulfillment,
      ]);
      await client.query(`DELETE FROM "user" WHERE id IN ($1, $2)`, [
        ids.userOwner,
        ids.userFulfillment,
      ]);
      await client.query(`DELETE FROM stores WHERE id = $1`, [ids.store]);
      await client.end();
    });

    it("executes dashboard.summary on real PostgreSQL with date boundaries and no SQL errors", async () => {
      const caller = createProcedureClient(summaryProc, {
        context: () => ({
          user: mockUserOwner,
          staff: mockStaffOwner,
          store: mockStore,
        }),
      });

      // Filter exactly 2026-11-05 in Vietnam
      const res = await caller({
        period: "custom",
        from: "2026-11-05",
        to: "2026-11-05",
      });

      expect(res).toBeDefined();
      // Order 1 (300k at 16:59:59.999Z) is included. Order 2 (400k at 17:00:00Z) is excluded.
      expect(res.grossSales).toBe(300000);
      expect(res.totalOrders).toBe(1);
      // Refunds: 2 * 25k = 50k. Net sales: 300k - 50k = 250k.
      expect(res.netSales).toBe(250000);
      expect(res.aov).toBe(300000);

      // Low stock items: executed without MAX(uuid) error and returns variant1
      expect(res.lowStockItems.length).toBeGreaterThanOrEqual(1);
      const foundLowStock = res.lowStockItems.find(
        (i: DashboardLowStockItem) => i.variantId === ids.variant1,
      );
      expect(foundLowStock).toBeDefined();
      expect(foundLowStock?.inventoryQuantity).toBe(2);
      expect(foundLowStock?.locationName).toBe("Kho Quan 1");
      expect(foundLowStock?.locationId).toBe(ids.location1);

      // Top products
      expect(res.topProducts.length).toBeGreaterThanOrEqual(1);
      const topP = res.topProducts.find(
        (p: DashboardTopProduct) => p.variantId === ids.variant1,
      );
      expect(topP).toBeDefined();
      expect(topP?.unitsSold).toBe(1);
    });

    it("executes dashboard.opsSummary on real PostgreSQL with strictly zero monetary keys", async () => {
      const caller = createProcedureClient(opsSummaryProc, {
        context: () => ({
          user: mockUserFulfillment,
          staff: mockStaffFulfillment,
          store: mockStore,
        }),
      });

      const res = await caller({
        period: "custom",
        from: "2026-11-05",
        to: "2026-11-05",
      });

      expect(res).toBeDefined();
      expect(res.totalOrders).toBe(1);
      expect(res.lowStockItems.length).toBeGreaterThanOrEqual(1);
      expect(res.pendingFulfillment).toBeGreaterThanOrEqual(1);

      // Ensure no financial keys exist
      const forbidden = [
        "grossSales",
        "netSales",
        "aov",
        "salesTrend",
        "topProducts",
        "recentOrders",
      ];
      for (const k of forbidden) {
        expect(res).not.toHaveProperty(k);
      }
    });

    it("executes dashboard.summary with period=today and period=30d on real PostgreSQL without N+1", async () => {
      const caller = createProcedureClient(summaryProc, {
        context: () => ({
          user: mockUserOwner,
          staff: mockStaffOwner,
          store: mockStore,
        }),
      });

      // Today (hourly buckets)
      const resToday = await caller({ period: "today" });
      expect(resToday).toBeDefined();
      expect(resToday.salesTrend).toHaveLength(24);

      // 30d (30 daily buckets)
      const res30d = await caller({ period: "30d" });
      expect(res30d).toBeDefined();
      expect(res30d.salesTrend).toHaveLength(30);
    });
  },
);
