/**
 * Real PostgreSQL verification for Orders procedures (PR A).
 *
 * Verifies:
 * 1. orders.list computes itemCount as sum(quantity) using correlated subquery
 *    with explicit table prefixes ("order_items"."order_id" = "orders"."id"),
 *    proving itemCount is NOT row count and NOT 0.
 * 2. orders.create generates sequential orderNumber, customer/address snapshots,
 *    and line items in real DB transaction.
 * 3. orders.markPaid transitions financialStatus from pending -> paid in real DB.
 *
 * Opt-in: runs when QC_TEST_DATABASE_URL or DATABASE_URL is available.
 */
import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.QC_TEST_DATABASE_URL;
const MARKER = `qc-ord-${randomUUID().slice(0, 8)}`;

describe.skipIf(!TEST_URL)(
  "orders procedures & item-count aggregate (real PostgreSQL)",
  () => {
    const ids = {
      store: randomUUID(),
      user: randomUUID(),
      staff: randomUUID(),
      customer: randomUUID(),
      product: randomUUID(),
      variant1: randomUUID(),
      variant2: randomUUID(),
      order1: randomUUID(),
      order2: randomUUID(),
    };

    let sql: Client | undefined;
    let listOrdersProc: (input: any) => Promise<any>;
    let getOrderProc: (input: any) => Promise<any>;
    let createOrderProc: (input: any) => Promise<any>;
    let markOrderPaidProc: (input: any) => Promise<any>;

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL;

      const client = new Client({ connectionString: TEST_URL });
      await client.connect();
      sql = client;

      // 1. Seed store, user, staff
      await client.query(
        `insert into stores (id, name, currency, locale, timezone)
       values ($1, 'Orders DB Test Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')`,
        [ids.store],
      );
      await client.query(
        `insert into "user" (id, email, name, email_verified)
       values ($1, $2, 'Orders Real DB Tester', false)`,
        [ids.user, `${MARKER}-tester@filixer.test`],
      );
      await client.query(
        `insert into staff_members (id, user_id, store_id, role, status)
       values ($1, $2, $3, 'owner', 'active')`,
        [ids.staff, ids.user, ids.store],
      );

      // 2. Seed customer with default address
      await client.query(
        `insert into customers (id, first_name, last_name, email, phone)
       values ($1, 'Nguyen', $2, $3, '0988776655')`,
        [ids.customer, MARKER, `${MARKER}-cust@filixer.test`],
      );
      await client.query(
        `insert into customer_addresses (id, customer_id, address_line1, city, country, is_default)
       values ($1, $2, '123 Le Loi', 'Ho Chi Minh', 'VN', true)`,
        [randomUUID(), ids.customer],
      );

      // 3. Seed product & variants
      await client.query(
        `insert into products (id, title, slug, status)
       values ($1, 'Orders Proof Product', $2, 'active')`,
        [ids.product, `${MARKER}-prod`],
      );
      await client.query(
        `insert into product_variants (id, product_id, sku, price, title)
       values ($1, $2, $3, 150000.00, 'Size M')`,
        [ids.variant1, ids.product, `${MARKER}-SKU-M`],
      );
      await client.query(
        `insert into product_variants (id, product_id, sku, price, title)
       values ($1, $2, $3, 200000.00, 'Size L')`,
        [ids.variant2, ids.product, `${MARKER}-SKU-L`],
      );

      // 4. Initialize procedure clients with staff context
      const ordersRouter = await import("@/orpc/router/orders");
      const context = () => ({
        user: {
          id: ids.user,
          email: `${MARKER}-tester@filixer.test`,
          name: "Tester",
        },
        staff: {
          id: ids.staff,
          role: "owner" as const,
          status: "active" as const,
          storeId: ids.store,
        },
        store: { id: ids.store },
      });

      listOrdersProc = createProcedureClient(ordersRouter.listOrders, {
        context,
      });
      getOrderProc = createProcedureClient(ordersRouter.getOrder, { context });
      createOrderProc = createProcedureClient(ordersRouter.createOrder, {
        context,
      });
      markOrderPaidProc = createProcedureClient(ordersRouter.markOrderPaid, {
        context,
      });
    });

    afterAll(async () => {
      if (!sql) return;
      try {
        await sql.query(
          `delete from order_items where order_id in (select id from orders where customer_id = $1)`,
          [ids.customer],
        );
        await sql.query(`delete from orders where customer_id = $1`, [
          ids.customer,
        ]);
        await sql.query(
          `delete from customer_addresses where customer_id = $1`,
          [ids.customer],
        );
        await sql.query(`delete from customers where id = $1`, [ids.customer]);
        await sql.query(`delete from product_variants where product_id = $1`, [
          ids.product,
        ]);
        await sql.query(`delete from products where id = $1`, [ids.product]);
        await sql.query(`delete from staff_members where id = $1`, [ids.staff]);
        await sql.query(`delete from "user" where id = $1`, [ids.user]);
        await sql.query(`delete from stores where id = $1`, [ids.store]);
      } finally {
        await sql.end();
      }
    });

    it("proves orders.list computes itemCount = sum(quantity) via correlated subquery on real DB", async () => {
      expect(sql).toBeDefined();

      // Insert Order 1 with 2 line items:
      // Line 1: quantity = 2
      // Line 2: quantity = 3
      // Line count = 2, but sum(quantity) = 5
      await sql!.query(
        `insert into orders (
        id, customer_id, customer_name, customer_email,
        status, financial_status, fulfillment_status,
        currency, subtotal_price, total_discounts, total_tax, total_shipping, total_price,
        payment_method, shipping_address
      ) values (
        $1, $2, 'Multi-item Customer', $3,
        'open', 'pending', 'unfulfilled',
        'VND', 900000.00, 0.00, 0.00, 0.00, 900000.00,
        'cod', '123 Le Loi, HCMC'
      )`,
        [ids.order1, ids.customer, `${MARKER}-cust@filixer.test`],
      );

      await sql!.query(
        `insert into order_items (
        id, order_id, variant_id, product_title, variant_title, sku,
        quantity, fulfilled_quantity, unit_price, total_discount
      ) values
        ($1, $2, $3, 'Orders Proof Product', 'Size M', 'SKU-M', 2, 0, 150000.00, 0.00),
        ($4, $2, $5, 'Orders Proof Product', 'Size L', 'SKU-L', 3, 0, 200000.00, 0.00)`,
        [randomUUID(), ids.order1, ids.variant1, randomUUID(), ids.variant2],
      );

      // Insert Order 2 with 1 line item: quantity = 4
      await sql!.query(
        `insert into orders (
        id, customer_id, customer_name, customer_email,
        status, financial_status, fulfillment_status,
        currency, subtotal_price, total_discounts, total_tax, total_shipping, total_price,
        payment_method, shipping_address
      ) values (
        $1, $2, 'Single-item Customer', $3,
        'open', 'pending', 'unfulfilled',
        'VND', 600000.00, 0.00, 0.00, 0.00, 600000.00,
        'bank_transfer', '123 Le Loi, HCMC'
      )`,
        [ids.order2, ids.customer, `${MARKER}-cust@filixer.test`],
      );

      await sql!.query(
        `insert into order_items (
        id, order_id, variant_id, product_title, variant_title, sku,
        quantity, fulfilled_quantity, unit_price, total_discount
      ) values
        ($1, $2, $3, 'Orders Proof Product', 'Size M', 'SKU-M', 4, 0, 150000.00, 0.00)`,
        [randomUUID(), ids.order2, ids.variant1],
      );

      // Call real listOrders procedure
      const result = await listOrdersProc({ q: `${MARKER}-cust@filixer.test` });
      expect(result.items.length).toBe(2);

      const order1Item = result.items.find((o: any) => o.id === ids.order1);
      const order2Item = result.items.find((o: any) => o.id === ids.order2);

      expect(order1Item).toBeDefined();
      expect(order2Item).toBeDefined();

      // CRITICAL PROOF: itemCount must equal 5 (sum of 2 + 3), NOT 2 (count of rows) and NOT 0 (missing table prefix)
      expect(order1Item.itemCount).toBe(5);
      expect(order2Item.itemCount).toBe(4);
    });

    it("creates order via createOrder procedure and verifies details on real DB", async () => {
      const created = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "cod",
        items: [
          { variantId: ids.variant1, quantity: 3 }, // 3 * 150,000 = 450,000
          { variantId: ids.variant2, quantity: 1 }, // 1 * 200,000 = 200,000 (strictly from catalog variant price)
        ],
        shippingFee: 30000,
        taxFee: 0,
        notes: "Real DB test order",
      });

      expect(created.id).toBeDefined();
      expect(created.orderNumber).toMatch(/^#\d{4,}$/);
      expect(created.status).toBe("open");
      expect(created.financialStatus).toBe("pending");
      expect(created.fulfillmentStatus).toBe("unfulfilled");
      expect(created.customerName).toBe(`Nguyen ${MARKER}`);
      expect(created.shippingAddress).toContain("123 Le Loi");
      expect(parseFloat(created.subtotalPrice)).toBe(650000);
      expect(parseFloat(created.totalShipping)).toBe(30000);
      expect(parseFloat(created.totalPrice)).toBe(680000);
      expect(created.items.length).toBe(2);

      // Verify getOrder procedure returns matching snapshots
      const fetched = await getOrderProc({ id: created.id });
      expect(fetched.id).toBe(created.id);
      expect(fetched.items.length).toBe(2);
      expect(fetched.items[0]?.productTitle).toBe("Orders Proof Product");

      // Verify listOrders computes itemCount = 3 + 1 = 4
      const list = await listOrdersProc({ q: created.orderNumber });
      expect(list.items.length).toBe(1);
      expect(list.items[0]?.itemCount).toBe(4);
      expect(list.items[0]?.totalPrice).toBe("680000.00");

      // Transition to paid via markOrderPaid
      const paidOrder = await markOrderPaidProc({ orderId: created.id });
      expect(paidOrder.financialStatus).toBe("paid");

      // Second call to markOrderPaid must be rejected with INVALID_STATE_TRANSITION
      await expect(
        markOrderPaidProc({ orderId: created.id }),
      ).rejects.toMatchObject({
        code: "INVALID_STATE_TRANSITION",
        status: 400,
      });
    });

    it("enforces RBAC on real DB: fulfillment cannot createOrder or markOrderPaid (403)", async () => {
      const ordersRouter = await import("@/orpc/router/orders");
      const fulfillmentContext = () => ({
        user: {
          id: ids.user,
          email: `${MARKER}-tester@filixer.test`,
          name: "Tester",
        },
        staff: {
          id: ids.staff,
          role: "fulfillment" as const,
          status: "active" as const,
          storeId: ids.store,
        },
        store: { id: ids.store },
      });

      const fulfillmentCreateProc = createProcedureClient(
        ordersRouter.createOrder,
        { context: fulfillmentContext },
      );
      const fulfillmentMarkPaidProc = createProcedureClient(
        ordersRouter.markOrderPaid,
        { context: fulfillmentContext },
      );

      // 1. fulfillment attempting createOrder -> 403 FORBIDDEN
      await expect(
        fulfillmentCreateProc({
          customerId: ids.customer,
          paymentMethod: "cod",
          items: [{ variantId: ids.variant1, quantity: 1 }],
        }),
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
        status: 403,
      });

      // 2. fulfillment attempting markOrderPaid on order1 (pending) -> 403 FORBIDDEN
      await expect(
        fulfillmentMarkPaidProc({ orderId: ids.order1 }),
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
        status: 403,
      });
    });

    it("rejects createOrder with discountCode -> 422 VALIDATION_FAILED on real DB", async () => {
      await expect(
        createOrderProc({
          customerId: ids.customer,
          paymentMethod: "cod",
          discountCode: "QC-NOT-A-REAL-CODE",
          items: [{ variantId: ids.variant1, quantity: 1 }],
        }),
      ).rejects.toMatchObject({
        code: "VALIDATION_FAILED",
      });
    });
  },
);
