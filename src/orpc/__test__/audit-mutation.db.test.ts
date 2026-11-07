import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { recordAuditLog as recordAuditLogType } from "@/orpc/audit-helper.ts";
import type { auditRouter } from "@/orpc/router/audit.ts";
import type { discountsRouter } from "@/orpc/router/discounts.ts";
import type { inventoryRouter } from "@/orpc/router/inventory.ts";
import type { ordersRouter } from "@/orpc/router/orders.ts";
import type { productsRouter } from "@/orpc/router/products.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

type ProductsRouter = typeof productsRouter;
type InventoryRouter = typeof inventoryRouter;
type OrdersRouter = typeof ordersRouter;
type DiscountsRouter = typeof discountsRouter;
type AuditRouter = typeof auditRouter;

const rawTestUrl = getTestDatabaseUrl();
const TEST_URL = rawTestUrl
  ? `${rawTestUrl}${rawTestUrl.includes("?") ? "&" : "?"}options=-c%20statement_timeout=5000%20-c%20lock_timeout=3000`
  : undefined;

describe.skipIf(!TEST_URL)(
  "Audit Log Recording Inside Mutation Transactions (real PostgreSQL - TASK-10.1c)",
  () => {
    let client!: Client;
    let dbInstance: any;
    let recordAuditLog: typeof recordAuditLogType;

    let createProductProc: ProductsRouter["createProduct"];
    let updateProductProc: ProductsRouter["updateProduct"];
    let archiveProductProc: ProductsRouter["archiveProduct"];
    let deleteProductProc: ProductsRouter["deleteProduct"];

    let adjustLevelProc: InventoryRouter["adjustLevel"];
    let transferStockProc: InventoryRouter["transferStock"];

    let createOrderProc: OrdersRouter["create"];
    let markOrderPaidProc: OrdersRouter["markPaid"];
    let fulfillOrderProc: OrdersRouter["fulfill"];
    let cancelOrderProc: OrdersRouter["cancel"];
    let refundOrderProc: OrdersRouter["refund"];
    let archiveOrderProc: OrdersRouter["archive"];

    let createDiscountProc: DiscountsRouter["create"];
    let updateDiscountProc: DiscountsRouter["update"];
    let deleteDiscountProc: DiscountsRouter["delete"];

    let listAuditLogsProc: AuditRouter["list"];

    const ids = {
      store: randomUUID(),
      user: randomUUID(),
      staff: randomUUID(),
      customer: randomUUID(),
      location1: randomUUID(),
      location2: randomUUID(),
      zone: randomUUID(),
      rate: randomUUID(),
    };

    const mockUser = {
      id: ids.user,
      name: "Tran Audit Tester",
      email: "audit-tester@filixer.test",
    };

    const mockStore = {
      id: ids.store,
      name: "Audit Test Store",
      currency: "VND",
      locale: "vi-VN",
      timezone: "Asia/Ho_Chi_Minh",
    };

    const mockStaff = {
      id: ids.staff,
      userId: ids.user,
      storeId: ids.store,
      role: "owner" as const,
      status: "active" as const,
    };

    const mockContext = () => ({
      user: mockUser,
      staff: mockStaff,
      store: mockStore,
    });

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL;

      const [pRouter, iRouter, oRouter, dRouter, aHelper, dbMod] =
        await Promise.all([
          import("@/orpc/router/products.ts"),
          import("@/orpc/router/inventory.ts"),
          import("@/orpc/router/orders.ts"),
          import("@/orpc/router/discounts.ts"),
          import("@/orpc/audit-helper.ts"),
          import("@/db/index.ts"),
        ]);

      recordAuditLog = aHelper.recordAuditLog;

      createProductProc = pRouter.createProduct;
      updateProductProc = pRouter.updateProduct;
      archiveProductProc = pRouter.archiveProduct;
      deleteProductProc = pRouter.deleteProduct;

      adjustLevelProc = iRouter.adjustLevel;
      transferStockProc = iRouter.transferStock;

      createOrderProc = oRouter.createOrder;
      markOrderPaidProc = oRouter.markOrderPaid;
      fulfillOrderProc = oRouter.fulfillOrder;
      cancelOrderProc = oRouter.cancelOrder;
      refundOrderProc = oRouter.refundOrder;
      archiveOrderProc = oRouter.archiveOrder;

      createDiscountProc = dRouter.createDiscount;
      updateDiscountProc = dRouter.updateDiscount;
      deleteDiscountProc = dRouter.deleteDiscount;

      const auditMod = await import("@/orpc/router/audit.ts");
      listAuditLogsProc = auditMod.auditRouter.list;

      dbInstance = dbMod.db;

      client = new Client({ connectionString: TEST_URL });
      await client.connect();

      // Seed Store, User, Staff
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
        [ids.user, mockUser.name, mockUser.email],
      );

      await client.query(
        `INSERT INTO staff_members (id, user_id, store_id, role, status)
         VALUES ($1, $2, $3, 'owner', 'active')
         ON CONFLICT (id) DO NOTHING`,
        [ids.staff, ids.user, ids.store],
      );

      // Seed Customer
      await client.query(
        `INSERT INTO customers (id, first_name, last_name, email, phone)
         VALUES ($1, 'Nguyen', 'Van B', 'vanb@test.com', '0912345678')
         ON CONFLICT (id) DO NOTHING`,
        [ids.customer],
      );

      // Seed 2 Locations
      await client.query(
        `INSERT INTO locations (id, name, is_active, is_fulfillment_origin)
         VALUES ($1, 'Kho Quan 1', true, true), ($2, 'Kho Quan 7', true, true)
         ON CONFLICT (id) DO NOTHING`,
        [ids.location1, ids.location2],
      );

      // Seed Shipping Zone and Flat Rate for VN
      await client.query(
        `INSERT INTO shipping_zones (id, name, countries)
         VALUES ($1, 'Audit VN Zone', ARRAY['VN'])
         ON CONFLICT (id) DO NOTHING`,
        [ids.zone],
      );

      await client.query(
        `INSERT INTO shipping_rates (id, zone_id, name, type, price)
         VALUES ($1, $2, 'Standard Shipping', 'flat', 30000.00)
         ON CONFLICT (id) DO NOTHING`,
        [ids.rate, ids.zone],
      );
    });

    afterAll(async () => {
      // Cleanup all test records (audit_logs is append-only by DB trigger, so not deleted)
      await client.query(`DELETE FROM discounts WHERE title LIKE '%Audit%'`);
      await client.query(
        `DELETE FROM inventory_adjustments WHERE location_id IN ($1, $2)`,
        [ids.location1, ids.location2],
      );
      await client.query(
        `DELETE FROM order_fulfillment_items WHERE fulfillment_id IN (
           SELECT id FROM order_fulfillments WHERE order_id IN (
             SELECT id FROM orders WHERE customer_id = $1
           )
         )`,
        [ids.customer],
      );
      await client.query(
        `DELETE FROM order_fulfillments WHERE order_id IN (
           SELECT id FROM orders WHERE customer_id = $1
         )`,
        [ids.customer],
      );
      await client.query(`DELETE FROM order_refunds WHERE staff_id = $1`, [
        ids.user,
      ]);
      await client.query(
        `DELETE FROM order_items WHERE order_id IN (
           SELECT id FROM orders WHERE customer_id = $1
         )`,
        [ids.customer],
      );
      await client.query(`DELETE FROM orders WHERE customer_id = $1`, [
        ids.customer,
      ]);
      await client.query(
        `DELETE FROM inventory_levels WHERE location_id IN ($1, $2)`,
        [ids.location1, ids.location2],
      );
      await client.query(`DELETE FROM locations WHERE id IN ($1, $2)`, [
        ids.location1,
        ids.location2,
      ]);
      await client.query(`DELETE FROM shipping_rates WHERE id = $1`, [
        ids.rate,
      ]);
      await client.query(`DELETE FROM shipping_zones WHERE id = $1`, [
        ids.zone,
      ]);
      await client.query(
        `DELETE FROM product_variant_option_values WHERE variant_id IN (
           SELECT id FROM product_variants WHERE product_id IN (
             SELECT id FROM products WHERE title LIKE 'Ao Thun Audit%'
           )
         )`,
      );
      await client.query(
        `DELETE FROM product_variants WHERE product_id IN (
           SELECT id FROM products WHERE title LIKE 'Ao Thun Audit%'
         )`,
      );
      await client.query(
        `DELETE FROM products WHERE title LIKE 'Ao Thun Audit%'`,
      );
      await client.query(`DELETE FROM customers WHERE id = $1`, [ids.customer]);
      await client.query(`DELETE FROM staff_members WHERE id = $1`, [
        ids.staff,
      ]);
      await client.query(`DELETE FROM "user" WHERE id = $1`, [ids.user]);
      await client.query(`DELETE FROM stores WHERE id = $1`, [ids.store]);
      await client.end();
    });

    it("proves atomic transaction rollback: poison-pill after audit insert leaves ZERO orphaned audit rows", async () => {
      const poisonEntityId = randomUUID();

      await expect(
        dbInstance.transaction(async (tx: any) => {
          // 1. Insert audit log inside tx
          await recordAuditLog({
            tx,
            context: mockContext(),
            action: "product.create",
            entityType: "product",
            entityId: poisonEntityId,
            newValues: { title: "Poison Product" },
          });

          // 2. Poison-pill: Throw error to abort transaction
          throw new Error("POISON_PILL_TRANSACTION_ROLLBACK");
        }),
      ).rejects.toThrow("POISON_PILL_TRANSACTION_ROLLBACK");

      // Verify that NO audit log row was committed to the database
      const auditRes = await client.query(
        `SELECT COUNT(*)::int AS count FROM audit_logs WHERE entity_id = $1`,
        [poisonEntityId],
      );
      expect(auditRes.rows[0].count).toBe(0);
    });

    it("records audit logs inside mutation transactions across products, inventory, orders, and discounts", async () => {
      const callerCreateProd = createProcedureClient(createProductProc, {
        context: mockContext,
      });
      const callerUpdateProd = createProcedureClient(updateProductProc, {
        context: mockContext,
      });
      const callerArchiveProd = createProcedureClient(archiveProductProc, {
        context: mockContext,
      });
      const callerDeleteProd = createProcedureClient(deleteProductProc, {
        context: mockContext,
      });

      const callerAdjust = createProcedureClient(adjustLevelProc, {
        context: mockContext,
      });
      const callerTransfer = createProcedureClient(transferStockProc, {
        context: mockContext,
      });

      const callerCreateOrder = createProcedureClient(createOrderProc, {
        context: mockContext,
      });
      const callerMarkPaid = createProcedureClient(markOrderPaidProc, {
        context: mockContext,
      });
      const callerFulfill = createProcedureClient(fulfillOrderProc, {
        context: mockContext,
      });
      const callerCancelOrder = createProcedureClient(cancelOrderProc, {
        context: mockContext,
      });
      const callerRefund = createProcedureClient(refundOrderProc, {
        context: mockContext,
      });
      const callerArchiveOrder = createProcedureClient(archiveOrderProc, {
        context: mockContext,
      });

      const callerCreateDisc = createProcedureClient(createDiscountProc, {
        context: mockContext,
      });
      const callerUpdateDisc = createProcedureClient(updateDiscountProc, {
        context: mockContext,
      });
      const callerDeleteDisc = createProcedureClient(deleteDiscountProc, {
        context: mockContext,
      });

      // 1. Product Lifecycle: Create (draft) -> Update -> Archive
      const prod = await callerCreateProd({
        title: "Ao Thun Audit Test",
        status: "draft",
        options: [],
        variants: [
          {
            title: "Default Variant",
            sku: `AT-AUD-${randomUUID().slice(0, 6)}`,
            price: 200000,
            optionValues: {},
          },
        ],
        media: [],
      });
      expect(prod.id).toBeDefined();

      const prodUpdated = await callerUpdateProd({
        id: prod.id,
        title: "Ao Thun Audit Test (Updated)",
      });
      expect(prodUpdated.title).toBe("Ao Thun Audit Test (Updated)");

      const prodArchived = await callerArchiveProd({
        id: prod.id,
      });
      expect(prodArchived.status).toBe("archived");

      // Draft product for deletion
      const prodDraft = await callerCreateProd({
        title: "Ao Thun Draft To Delete",
        status: "draft",
        options: [],
        variants: [
          {
            title: "Default",
            sku: `AT-DFT-${randomUUID().slice(0, 6)}`,
            price: 150000,
            optionValues: {},
          },
        ],
        media: [],
      });
      await callerDeleteProd({ id: prodDraft.id });

      // 2. Inventory: Adjust -> Transfer
      const variantRes = await client.query(
        `SELECT id FROM product_variants WHERE product_id = $1 LIMIT 1`,
        [prod.id],
      );
      const variantId = variantRes.rows[0].id;

      await callerAdjust({
        variantId,
        locationId: ids.location1,
        delta: 20,
        reason: "received",
        note: "Initial stock for audit test",
      });

      await callerTransfer({
        variantId,
        fromLocationId: ids.location1,
        toLocationId: ids.location2,
        quantity: 5,
        note: "Transfer stock test",
      });

      // 3. Discount: Create -> Update -> Delete
      const discountCode = `VOUCH-${randomUUID().slice(0, 6)}`.toUpperCase();
      const disc = await callerCreateDisc({
        title: "Giam 10% Audit",
        isAutomatic: false,
        code: discountCode,
        type: "percentage",
        value: 10,
        appliesTo: "all_products",
        targetIds: [],
        minRequirementType: "none",
        minRequirementValue: 0,
        isActive: true,
        startDate: "2026-11-01",
      });
      expect(disc.id).toBeDefined();

      await callerUpdateDisc({
        id: disc.id,
        title: "Giam 15% Audit",
        value: 15,
      });

      await callerDeleteDisc({ id: disc.id });

      // 4. Order Lifecycle: Create -> Mark Paid -> Fulfill -> Refund -> Archive
      const order = await callerCreateOrder({
        customerId: ids.customer,
        shippingAddress: "456 Nguyen Trai, Q1",
        paymentMethod: "cod",
        items: [
          {
            variantId,
            quantity: 2,
          },
        ],
      });
      expect(order.id).toBeDefined();

      await callerMarkPaid({ orderId: order.id });

      // Find order item for fulfillment
      const itemRes = await client.query(
        `SELECT id FROM order_items WHERE order_id = $1 LIMIT 1`,
        [order.id],
      );
      const orderItemId = itemRes.rows[0].id;

      await callerFulfill({
        orderId: order.id,
        locationId: ids.location2,
        trackingCompany: "GHTK",
        trackingNumber: "GHTK123456",
        items: [
          {
            orderItemId,
            quantity: 2,
          },
        ],
      });

      await callerRefund({
        orderId: order.id,
        amount: 430000,
        reason: "Customer full refund",
      });

      await callerArchiveOrder({ orderId: order.id });

      // 5. Order Cancel Lifecycle: Create -> Cancel
      const orderToCancel = await callerCreateOrder({
        customerId: ids.customer,
        shippingAddress: "789 Hai Ba Trung, Q3",
        paymentMethod: "cod",
        items: [
          {
            variantId,
            quantity: 1,
          },
        ],
      });
      expect(orderToCancel.id).toBeDefined();

      await callerCancelOrder({
        orderId: orderToCancel.id,
        reason: "Customer changed mind",
      });

      // VERIFICATION: Check recorded audit_logs in real DB
      const logsRes = await client.query(
        `SELECT action, entity_type, entity_id, actor_name, actor_email, staff_id, old_values, new_values
         FROM audit_logs
         WHERE staff_id = $1
         ORDER BY occurred_at ASC`,
        [ids.staff],
      );

      const logs = logsRes.rows;
      expect(logs.length).toBeGreaterThanOrEqual(16);

      // Verify all actions were recorded with correct metadata snapshot
      const actions = logs.map((l: any) => l.action);
      expect(actions).toContain("product.create");
      expect(actions).toContain("product.update");
      expect(actions).toContain("product.archive");
      expect(actions).toContain("product.delete");
      expect(actions).toContain("inventory.adjust");
      expect(actions).toContain("inventory.transfer");
      expect(actions).toContain("discount.create");
      expect(actions).toContain("discount.update");
      expect(actions).toContain("discount.delete");
      expect(actions).toContain("order.create");
      expect(actions).toContain("order.mark_paid");
      expect(actions).toContain("order.fulfill");
      expect(actions).toContain("order.cancel");
      expect(actions).toContain("order.refund");
      expect(actions).toContain("order.archive");

      // Verify product.archive captured real previous status (draft, not hardcoded active)
      const archiveLog = logs.find((l: any) => l.action === "product.archive");
      expect(archiveLog).toBeDefined();
      expect(archiveLog.old_values).toEqual({ status: "draft" });
      expect(archiveLog.new_values).toEqual({ status: "archived" });

      // Verify order.cancel recorded properly
      const cancelLog = logs.find((l: any) => l.action === "order.cancel");
      expect(cancelLog).toBeDefined();
      expect(cancelLog.old_values).toEqual({
        status: "open",
        financialStatus: "pending",
      });
      expect(cancelLog.new_values).toEqual({
        status: "cancelled",
        financialStatus: "pending",
        cancelReason: "Customer changed mind",
      });

      // Verify actor snapshot identity
      for (const log of logs) {
        expect(log.actor_name).toBe(mockUser.name);
        expect(log.actor_email).toBe(mockUser.email);
        expect(log.staff_id).toBe(ids.staff);
      }
    });

    it("proves end-to-end integration: real mutation audit row is readable via audit.listAuditLogs (owner) and rejects fulfillment with 403", async () => {
      // 1. Create a product as Owner
      const callerCreateProd = createProcedureClient(createProductProc, {
        context: mockContext,
      });

      const uniqueTitle = `Ao Dai E2E Audit ${randomUUID().slice(0, 6)}`;
      const prod = await callerCreateProd({
        title: uniqueTitle,
        status: "active",
        options: [],
        variants: [
          {
            title: "Default Variant",
            sku: `E2E-AUD-${randomUUID().slice(0, 6)}`,
            price: 250000,
            optionValues: {},
          },
        ],
        media: [],
      });

      // 2. Query audit logs as Owner -> 200 OK, finds the product.create audit log
      const ownerAuditClient = createProcedureClient(listAuditLogsProc, {
        context: mockContext,
      });

      const ownerLogs = await ownerAuditClient({
        action: "product.create",
        entityType: "product",
      });

      expect(ownerLogs.items).toBeDefined();
      const createdLog = ownerLogs.items.find(
        (item: any) => item.entityId === prod.id,
      );
      expect(createdLog).toBeDefined();
      expect(createdLog?.actorName).toBe(mockUser.name);
      expect(createdLog?.action).toBe("product.create");
      expect((createdLog?.newValues as any)?.title).toBe(uniqueTitle);

      // 3. Query audit logs as Fulfillment -> 403 FORBIDDEN
      const fulfillmentAuditClient = createProcedureClient(listAuditLogsProc, {
        context: () => ({
          user: mockUser,
          staff: {
            ...mockStaff,
            id: randomUUID(),
            role: "fulfillment" as const,
          },
          store: mockStore,
        }),
      });

      await expect(
        fulfillmentAuditClient({
          action: "product.create",
        }),
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
        status: 403,
      });
    });
  },
);
