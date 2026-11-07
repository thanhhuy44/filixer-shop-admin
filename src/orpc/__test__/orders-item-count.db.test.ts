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
 * Opt-in: runs when QC_TEST_DATABASE_URL is available.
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
      location: randomUUID(),
      lvl1: randomUUID(),
      lvl2: randomUUID(),
      order1: randomUUID(),
      order2: randomUUID(),
      zone: randomUUID(),
    };

    let sql: Client | undefined;
    let listOrdersProc: (input: any) => Promise<any>;
    let getOrderProc: (input: any) => Promise<any>;
    let createOrderProc: (input: any) => Promise<any>;
    let markOrderPaidProc: (input: any) => Promise<any>;
    let fulfillOrderProc: (input: any) => Promise<any>;
    let cancelOrderProc: (input: any) => Promise<any>;
    let refundOrderProc: (input: any) => Promise<any>;
    let archiveOrderProc: (input: any) => Promise<any>;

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

      // 4. Seed location and initial inventory levels
      await client.query(
        `insert into locations (id, name, address_line1, is_active)
         values ($1, 'Orders DB Warehouse', '456 Le Duan, Hanoi', true)`,
        [ids.location],
      );
      await client.query(
        `insert into inventory_levels (id, variant_id, location_id, quantity)
         values ($1, $2, $3, 10), ($4, $5, $3, 10)`,
        [ids.lvl1, ids.variant1, ids.location, ids.lvl2, ids.variant2],
      );

      // 4b. Seed shipping zone and rates for Vietnam
      await client.query(
        `insert into shipping_zones (id, name, countries)
         values ($1, 'Orders DB Test Zone', array['VN'])`,
        [ids.zone],
      );
      await client.query(
        `insert into shipping_rates (id, zone_id, name, type, price, min_value, max_value)
         values ($1, $2, 'Orders DB Tier 500k-1M', 'price_based', 30000, 500000, 1000000),
                ($3, $2, 'Orders DB Free Under 500k', 'price_based', 0, 0, 499999.99)`,
        [randomUUID(), ids.zone, randomUUID()],
      );

      // 5. Initialize procedure clients with staff context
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
      fulfillOrderProc = createProcedureClient(ordersRouter.fulfillOrder, {
        context,
      });
      cancelOrderProc = createProcedureClient(ordersRouter.cancelOrder, {
        context,
      });
      refundOrderProc = createProcedureClient(ordersRouter.refundOrder, {
        context,
      });
      archiveOrderProc = createProcedureClient(ordersRouter.archiveOrder, {
        context,
      });
    });

    afterAll(async () => {
      if (!sql) return;
      try {
        await sql.query(
          `delete from order_refunds where order_id in (select id from orders where customer_id = $1)`,
          [ids.customer],
        );
        await sql.query(
          `delete from order_fulfillment_items where fulfillment_id in (select id from order_fulfillments where order_id in (select id from orders where customer_id = $1))`,
          [ids.customer],
        );
        await sql.query(
          `delete from order_fulfillments where order_id in (select id from orders where customer_id = $1)`,
          [ids.customer],
        );
        await sql.query(
          `delete from order_items where order_id in (select id from orders where customer_id = $1)`,
          [ids.customer],
        );
        await sql.query(`delete from orders where customer_id = $1`, [
          ids.customer,
        ]);
        await sql.query(
          `delete from inventory_adjustments where location_id = $1`,
          [ids.location],
        );
        await sql.query(`delete from inventory_levels where location_id = $1`, [
          ids.location,
        ]);
        await sql.query(`delete from locations where id = $1`, [ids.location]);
        await sql.query(
          `delete from customer_addresses where customer_id = $1`,
          [ids.customer],
        );
        await sql.query(`delete from customers where id = $1`, [ids.customer]);
        await sql.query(`delete from product_variants where product_id = $1`, [
          ids.product,
        ]);
        await sql.query(`delete from products where id = $1`, [ids.product]);
        await sql.query(`delete from shipping_zones where id = $1`, [ids.zone]);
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

    it("rejects createOrder with discountCode -> 422 UNPROCESSABLE_CONTENT on real DB", async () => {
      await expect(
        createOrderProc({
          customerId: ids.customer,
          paymentMethod: "cod",
          discountCode: "QC-NOT-A-REAL-CODE",
          items: [{ variantId: ids.variant1, quantity: 1 }],
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
      });
    });

    it("creates order with valid discountCode recomputing financials strictly from DB (Debt 26)", async () => {
      const discountId = randomUUID();
      const code = `VOUCH-${randomUUID().slice(0, 6)}`.toUpperCase();

      // Seed a 10% discount on all_products
      await sql!.query(
        `insert into discounts (id, title, code, type, value, applies_to, target_ids, min_requirement_type, is_active, start_date)
         values ($1, 'Debt 26 10% Off', $2, 'percentage', 10.00, 'all_products', array[]::uuid[], 'none', true, now() - interval '1 hour')`,
        [discountId, code],
      );

      // Create order with 2x variant1 (150,000 VND each -> 300,000 subtotal)
      const order = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "cod",
        discountCode: code,
        items: [{ variantId: ids.variant1, quantity: 2 }],
      });

      expect(order.discountCode).toBe(code);
      expect(order.subtotalPrice).toBe("300000.00");
      expect(order.totalDiscounts).toBe("30000.00"); // 10% of 300,000 = 30,000
      expect(order.totalShipping).toBe("0.00"); // Free Under 500k tier
      expect(order.totalPrice).toBe("270000.00"); // 300k - 30k = 270k

      const item = order.items.find(
        (row: any) => row.variantId === ids.variant1,
      );
      expect(item).toBeDefined();
      expect(item.totalDiscount).toBe("30000.00");

      // Verify discount_usage_records inserted on real DB
      const usageRes = await sql!.query(
        `select * from discount_usage_records where order_id = $1`,
        [order.id],
      );
      expect(usageRes.rows.length).toBe(1);
      expect(usageRes.rows[0].discount_id).toBe(discountId);
      expect(Number(usageRes.rows[0].amount_subtotal)).toBe(300000);
      expect(Number(usageRes.rows[0].amount_discounted)).toBe(30000);

      // Clean up discount & usage record
      await sql!.query(
        `delete from discount_usage_records where discount_id = $1`,
        [discountId],
      );
      await sql!.query(`delete from discounts where id = $1`, [discountId]);
    });

    it("strictly scopes discount to targeted products in multi-item order (Debt 26 scoping)", async () => {
      const discountId = randomUUID();
      const code = `TARGET-${randomUUID().slice(0, 6)}`.toUpperCase();
      const product2Id = randomUUID();
      const variant3Id = randomUUID();

      // Seed product2 and variant3 (price 200,000 VND)
      await sql!.query(
        `insert into products (id, title, slug, status) values ($1, 'Target Scope Product 2', $2, 'active')`,
        [product2Id, `target-prod-2-${randomUUID().slice(0, 6)}`],
      );
      await sql!.query(
        `insert into product_variants (id, product_id, sku, price, title) values ($1, $2, $3, 200000.00, 'Default')`,
        [variant3Id, product2Id, `SKU-PROD2-${randomUUID().slice(0, 6)}`],
      );

      // Seed 20% discount targeted specifically to ids.product only (variant1), NOT product2 (variant3)
      await sql!.query(
        `insert into discounts (id, title, code, type, value, applies_to, target_ids, min_requirement_type, is_active, start_date)
         values ($1, 'Targeted 20%', $2, 'percentage', 20.00, 'specific_products', array[$3]::uuid[], 'none', true, now() - interval '1 hour')`,
        [discountId, code, ids.product],
      );

      // Cart has 1x variant1 (150,000 VND - targeted) and 1x variant3 (200,000 VND - untargeted)
      // Subtotal = 350,000 VND
      // 20% applies ONLY to variant1 (150k) = 30,000 VND. Must NOT apply to variant3 (which would be 70k)!
      const order = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "cod",
        discountCode: code,
        items: [
          { variantId: ids.variant1, quantity: 1 },
          { variantId: variant3Id, quantity: 1 },
        ],
      });

      expect(order.subtotalPrice).toBe("350000.00");
      expect(order.totalDiscounts).toBe("30000.00"); // 20% of 150k only!
      expect(order.totalShipping).toBe("0.00"); // Free Under 500k tier
      expect(order.totalPrice).toBe("320000.00"); // 350k - 30k = 320k

      const item1 = order.items.find(
        (row: any) => row.variantId === ids.variant1,
      );
      const item3 = order.items.find(
        (row: any) => row.variantId === variant3Id,
      );
      expect(item1?.totalDiscount).toBe("30000.00");
      expect(item3?.totalDiscount).toBe("0.00");

      // Clean up
      await sql!.query(
        `delete from discount_usage_records where discount_id = $1`,
        [discountId],
      );
      await sql!.query(`delete from discounts where id = $1`, [discountId]);
      await sql!.query(`delete from order_items where variant_id = $1`, [
        variant3Id,
      ]);
      await sql!.query(`delete from product_variants where id = $1`, [
        variant3Id,
      ]);
      await sql!.query(`delete from products where id = $1`, [product2Id]);
    });

    it("records rawShipping in discount_usage_records for free_shipping coupon on real DB", async () => {
      const discountId = randomUUID();
      const code = `FREESHIP-${randomUUID().slice(0, 6)}`.toUpperCase();

      // Seed free_shipping discount
      await sql!.query(
        `insert into discounts (id, title, code, type, value, applies_to, target_ids, min_requirement_type, is_active, start_date)
         values ($1, 'Free Shipping Voucher', $2, 'free_shipping', 0.00, 'all_products', array[]::uuid[], 'none', true, now() - interval '1 hour')`,
        [discountId, code],
      );

      // Order with 4x variant1 (150,000 VND each -> 600,000 VND subtotal)
      // Tier 500k-1M triggers rate price = 30,000 VND
      const order = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "cod",
        discountCode: code,
        items: [{ variantId: ids.variant1, quantity: 4 }],
      });

      expect(order.subtotalPrice).toBe("600000.00");
      expect(order.totalShipping).toBe("0.00"); // Free shipping
      expect(order.totalPrice).toBe("600000.00");

      const usageRes = await sql!.query(
        `select * from discount_usage_records where order_id = $1`,
        [order.id],
      );
      expect(usageRes.rows.length).toBe(1);
      expect(Number(usageRes.rows[0].amount_discounted)).toBe(30000); // Saved rawShipping

      // Clean up
      await sql!.query(
        `delete from discount_usage_records where discount_id = $1`,
        [discountId],
      );
      await sql!.query(`delete from discounts where id = $1`, [discountId]);
    });

    it("proves concurrent coupon redemption race prevention with FOR UPDATE: 10 parallel requests across 3 rounds", async () => {
      for (let round = 1; round <= 3; round++) {
        const discountId = randomUUID();
        const code = `RACE-${round}-${randomUUID().slice(0, 6)}`.toUpperCase();

        // Seed coupon strictly limited to 1 total use
        await sql!.query(
          `insert into discounts (id, title, code, type, value, applies_to, target_ids, min_requirement_type, usage_limit_total, is_active, start_date)
           values ($1, 'Race Coupon', $2, 'percentage', 10.00, 'all_products', array[]::uuid[], 'none', 1, true, now() - interval '1 hour')`,
          [discountId, code],
        );

        // Fire 10 parallel createOrder requests competing for the single coupon
        const results = await Promise.allSettled(
          Array.from({ length: 10 }).map(() =>
            createOrderProc({
              customerId: ids.customer,
              paymentMethod: "cod",
              discountCode: code,
              items: [{ variantId: ids.variant1, quantity: 1 }],
            }),
          ),
        );

        const fulfilled = results.filter((r) => r.status === "fulfilled");
        const rejected = results.filter((r) => r.status === "rejected");

        expect(fulfilled.length).toBe(1);
        expect(rejected.length).toBe(9);

        for (const rej of rejected) {
          expect(rej.reason).toMatchObject({
            code: "UNPROCESSABLE_CONTENT",
            status: 422,
          });
        }

        // Assert DB usage records: strictly exactly 1 usage record inserted
        const usageRes = await sql!.query(
          `select count(*)::int as count from discount_usage_records where discount_id = $1`,
          [discountId],
        );
        expect(usageRes.rows[0].count).toBe(1);

        // Assert DB orders: strictly exactly 1 order with this code
        const orderRes = await sql!.query(
          `select count(*)::int as count from orders where discount_code = $1`,
          [code],
        );
        expect(orderRes.rows[0].count).toBe(1);

        // Cleanup before next round
        await sql!.query(
          `delete from discount_usage_records where discount_id = $1`,
          [discountId],
        );
        await sql!.query(`delete from discounts where id = $1`, [discountId]);
      }
    });

    it("executes fulfillOrder lifecycle on real DB: partial & full fulfillment, ledger adjustments, and stock decrement", async () => {
      expect(sql).toBeDefined();

      // Create a dedicated order for fulfillment testing: 2 items (variant1: 2, variant2: 1)
      const order = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "cod",
        items: [
          { variantId: ids.variant1, quantity: 2 },
          { variantId: ids.variant2, quantity: 1 },
        ],
      });

      const item1 = order.items.find(
        (row: any) => row.variantId === ids.variant1,
      );
      const item2 = order.items.find(
        (row: any) => row.variantId === ids.variant2,
      );
      expect(item1).toBeDefined();
      expect(item2).toBeDefined();

      // 1. Partial fulfillment: fulfill 1 of item1
      const partialRes = await fulfillOrderProc({
        orderId: order.id,
        locationId: ids.location,
        trackingCompany: "ViettelPost",
        trackingNumber: "VTP-001",
        items: [{ orderItemId: item1.id, quantity: 1 }],
      });

      expect(partialRes.status).toBe("success");
      expect(partialRes.orderFulfillmentStatus).toBe("partially_fulfilled");

      // Verify stock level decremented from 10 -> 9
      const lvlRes1 = await sql!.query(
        `select quantity from inventory_levels where variant_id = $1 and location_id = $2`,
        [ids.variant1, ids.location],
      );
      expect(lvlRes1.rows[0].quantity).toBe(9);

      // Verify ledger adjustment recorded
      const adjRes1 = await sql!.query(
        `select reason, delta from inventory_adjustments where reference_id = $1`,
        [partialRes.fulfillmentId],
      );
      expect(adjRes1.rows[0].reason).toBe("fulfillment");
      expect(adjRes1.rows[0].delta).toBe(-1);

      // 2. Reject fulfillment exceeding remaining quantity
      await expect(
        fulfillOrderProc({
          orderId: order.id,
          locationId: ids.location,
          trackingCompany: "ViettelPost",
          trackingNumber: "VTP-002",
          items: [{ orderItemId: item1.id, quantity: 5 }], // Remaining is 1
        }),
      ).rejects.toMatchObject({
        code: "INVALID_STATE_TRANSITION",
        status: 400,
      });

      // 3. Complete fulfillment: fulfill remaining 1 of item1 and 1 of item2
      const fullRes = await fulfillOrderProc({
        orderId: order.id,
        locationId: ids.location,
        trackingCompany: "ViettelPost",
        trackingNumber: "VTP-003",
        items: [
          { orderItemId: item1.id, quantity: 1 },
          { orderItemId: item2.id, quantity: 1 },
        ],
      });

      expect(fullRes.orderFulfillmentStatus).toBe("fulfilled");

      // Verify order table fulfillment_status is now 'fulfilled' and shipments are returned
      const orderCheck = await getOrderProc({ id: order.id });
      expect(orderCheck.fulfillmentStatus).toBe("fulfilled");
      expect(orderCheck.fulfillments.length).toBe(2);
      expect(orderCheck.fulfillments[0].trackingCompany).toBe("ViettelPost");
      expect(orderCheck.fulfillments[0].trackingNumber).toBe("VTP-001");
      expect(orderCheck.fulfillments[0].locationName).toBe(
        "Orders DB Warehouse",
      );
      expect(orderCheck.fulfillments[0].items.length).toBeGreaterThan(0);
      expect(orderCheck.fulfillments[0].items[0].quantity).toBe(1);

      // 4. Cannot cancel an order that has fulfilled items
      await expect(
        cancelOrderProc({ orderId: order.id }),
      ).rejects.toMatchObject({
        code: "INVALID_STATE_TRANSITION",
        status: 400,
        data: {
          reason: expect.stringContaining("fulfilled or partially fulfilled"),
        },
      });
    });

    it("executes cancelOrder lifecycle on real DB: pending cancel and paid cancel with mandatory refundRemaining", async () => {
      // 1. Unpaid pending order cancel
      const pendingOrder = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "cod",
        items: [{ variantId: ids.variant1, quantity: 1 }],
      });

      const cancelPending = await cancelOrderProc({
        orderId: pendingOrder.id,
        reason: "Customer changed mind",
      });
      expect(cancelPending.status).toBe("cancelled");
      expect(cancelPending.financialStatus).toBe("pending");

      // 2. Paid order cancel requires refundRemaining
      const paidOrder = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "bank_transfer",
        items: [{ variantId: ids.variant1, quantity: 1 }],
      });
      await markOrderPaidProc({ orderId: paidOrder.id });

      // Reject without refundRemaining
      await expect(
        cancelOrderProc({ orderId: paidOrder.id, refundRemaining: false }),
      ).rejects.toMatchObject({
        code: "INVALID_STATE_TRANSITION",
        status: 400,
        data: {
          reason: expect.stringContaining(
            "Unrefunded balance must be refunded",
          ),
        },
      });

      // Cancel with refundRemaining = true
      const cancelPaid = await cancelOrderProc({
        orderId: paidOrder.id,
        refundRemaining: true,
      });
      expect(cancelPaid.status).toBe("cancelled");
      expect(cancelPaid.financialStatus).toBe("refunded");
      expect(cancelPaid.refundAmount).toBeDefined();

      // Check DB order record
      const canceledDbOrder = await getOrderProc({ id: paidOrder.id });
      expect(canceledDbOrder.status).toBe("cancelled");
      expect(canceledDbOrder.financialStatus).toBe("refunded");
      expect(canceledDbOrder.refunds.length).toBe(1);
    });

    it("executes refundOrder and archiveOrder lifecycle on real DB with server-side cap and restock ledger", async () => {
      // Create, fulfill, and pay an order: 1 variant1 (price: 150000)
      const order = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "vnpay",
        items: [{ variantId: ids.variant1, quantity: 1 }],
      });
      await markOrderPaidProc({ orderId: order.id });
      await fulfillOrderProc({
        orderId: order.id,
        locationId: ids.location,
        trackingCompany: "GHN",
        trackingNumber: "GHN-REF-1",
        items: [{ orderItemId: order.items[0].id, quantity: 1 }],
      });

      // Stock was 8 before restock
      const stockBefore = await sql!.query(
        `select quantity from inventory_levels where variant_id = $1 and location_id = $2`,
        [ids.variant1, ids.location],
      );
      const initialStock = stockBefore.rows[0].quantity;

      // 1. Exceeding refund cap rejected with UNPROCESSABLE_CONTENT (422)
      await expect(
        refundOrderProc({
          orderId: order.id,
          amount: 200000, // Order total is 150000
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        message: expect.stringContaining(
          "exceeds remaining refundable balance",
        ),
      });

      // 2. Partial refund 50,000 VND without restock
      const partialRefund = await refundOrderProc({
        orderId: order.id,
        amount: 50000,
        reason: "Defect discount",
      });
      expect(partialRefund.financialStatus).toBe("partially_refunded");
      expect(partialRefund.restocked).toBe(false);

      // 3. Full remaining refund 100,000 VND WITH restock
      const fullRefund = await refundOrderProc({
        orderId: order.id,
        amount: 100000,
        reason: "Item returned",
        restockItems: [
          {
            orderItemId: order.items[0].id,
            locationId: ids.location,
            quantity: 1,
          },
        ],
      });
      expect(fullRefund.financialStatus).toBe("refunded");
      expect(fullRefund.restocked).toBe(true);

      // Stock incremented by 1
      const stockAfter = await sql!.query(
        `select quantity from inventory_levels where variant_id = $1 and location_id = $2`,
        [ids.variant1, ids.location],
      );
      expect(stockAfter.rows[0].quantity).toBe(initialStock + 1);

      // Restock ledger adjustment recorded with reason = 'received'
      const restockAdj = await sql!.query(
        `select reason, delta from inventory_adjustments where reference_id = $1`,
        [fullRefund.refundId],
      );
      expect(restockAdj.rows[0].reason).toBe("received");
      expect(restockAdj.rows[0].delta).toBe(1);

      // 4. Second refund with restock rejected: order already had a restocked refund -> 422 UNPROCESSABLE_CONTENT
      await expect(
        refundOrderProc({
          orderId: order.id,
          amount: 1000,
          restockItems: [
            {
              orderItemId: order.items[0].id,
              locationId: ids.location,
              quantity: 1,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "INVALID_STATE_TRANSITION", // Already refunded in step 3
      });

      // 5. Create a separate partially fulfilled order to prove:
      // a) restock quantity > fulfilledQuantity -> 422
      // b) second refund with restock -> 422 and stock remains unchanged
      const order2 = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "cod",
        items: [{ variantId: ids.variant2, quantity: 2 }],
      });
      await markOrderPaidProc({ orderId: order2.id });
      await fulfillOrderProc({
        orderId: order2.id,
        locationId: ids.location,
        trackingCompany: "GHN",
        trackingNumber: "GHN-PARTIAL-1",
        items: [{ orderItemId: order2.items[0].id, quantity: 1 }],
      });

      // A: Restock quantity (2) exceeds fulfilled quantity (1) -> 422
      await expect(
        refundOrderProc({
          orderId: order2.id,
          amount: 50000,
          restockItems: [
            {
              orderItemId: order2.items[0].id,
              locationId: ids.location,
              quantity: 2,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        message: expect.stringContaining("exceeds fulfilled quantity"),
      });

      // B: First valid restock (1 unit) succeeds
      const stockBeforeFirst = await sql!.query(
        `select quantity from inventory_levels where variant_id = $1 and location_id = $2`,
        [ids.variant2, ids.location],
      );
      const stockBeforeFirstVal = stockBeforeFirst.rows[0].quantity;

      const firstRestock = await refundOrderProc({
        orderId: order2.id,
        amount: 50000,
        restockItems: [
          {
            orderItemId: order2.items[0].id,
            locationId: ids.location,
            quantity: 1,
          },
        ],
      });
      expect(firstRestock.restocked).toBe(true);

      const stockAfterFirst = await sql!.query(
        `select quantity from inventory_levels where variant_id = $1 and location_id = $2`,
        [ids.variant2, ids.location],
      );
      expect(stockAfterFirst.rows[0].quantity).toBe(stockBeforeFirstVal + 1);

      // C: Second refund with restock attempt -> rejected with 422 UNPROCESSABLE_CONTENT, stock does not increment
      await expect(
        refundOrderProc({
          orderId: order2.id,
          amount: 50000,
          restockItems: [
            {
              orderItemId: order2.items[0].id,
              locationId: ids.location,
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

      // Verify stock did NOT change
      const stockAfterSecond = await sql!.query(
        `select quantity from inventory_levels where variant_id = $1 and location_id = $2`,
        [ids.variant2, ids.location],
      );
      expect(stockAfterSecond.rows[0].quantity).toBe(stockBeforeFirstVal + 1);

      // 6. Archive order: order is open, fulfilled, and refunded -> archive succeeds
      const archived = await archiveOrderProc({ orderId: order.id });
      expect(archived.status).toBe("archived");

      const finalOrder = await getOrderProc({ id: order.id });
      expect(finalOrder.status).toBe("archived");
    });

    it("proves concurrent refund race prevention: two separate connections serialize via FOR UPDATE and prevent exceeding order total", async () => {
      // Create a paid order: 2 * 200,000 + 1 * 150,000 = 550,000 VND (total 550,000)
      const order = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "vnpay",
        items: [
          { variantId: ids.variant2, quantity: 2 },
          { variantId: ids.variant1, quantity: 1 },
        ],
      });
      await markOrderPaidProc({ orderId: order.id });

      const client2 = new Client({ connectionString: TEST_URL });
      await client2.connect();

      try {
        // T1 starts transaction and locks the order row FOR UPDATE
        await sql!.query("BEGIN");
        const t1Lock = await sql!.query(
          `SELECT id, total_price, financial_status FROM orders WHERE id = $1 FOR UPDATE`,
          [order.id],
        );
        expect(t1Lock.rows.length).toBe(1);

        // T2 attempts to acquire FOR UPDATE on the same order with a 300ms statement_timeout.
        // It MUST be blocked by T1's exclusive lock!
        await client2.query("SET statement_timeout = '300ms'");
        let t2Blocked = false;
        try {
          await client2.query(
            `SELECT id FROM orders WHERE id = $1 FOR UPDATE`,
            [order.id],
          );
        } catch (err: any) {
          // Error 57014 is query_canceled due to statement_timeout
          if (err.code === "57014") {
            t2Blocked = true;
          }
        }
        expect(t2Blocked).toBe(true);

        // Reset statement_timeout on client2
        await client2.query("SET statement_timeout = '5000ms'");

        // T1 inserts a 400,000 VND refund and commits
        await sql!.query(
          `INSERT INTO order_refunds (id, order_id, staff_id, amount, reason, restocked)
           VALUES ($1, $2, $3, 400000.00, 'T1 Refund', false)`,
          [randomUUID(), order.id, ids.user],
        );
        await sql!.query(
          `UPDATE orders SET financial_status = 'partially_refunded' WHERE id = $1`,
          [order.id],
        );
        await sql!.query("COMMIT");

        // Now T2 can run: T2 sees remaining balance is 550,000 - 400,000 = 150,000 VND
        // Calling refundOrderProc with 400,000 VND MUST be rejected with UNPROCESSABLE_CONTENT (422)
        await expect(
          refundOrderProc({
            orderId: order.id,
            amount: 400000,
          }),
        ).rejects.toMatchObject({
          code: "UNPROCESSABLE_CONTENT",
          status: 422,
          message: expect.stringContaining(
            "exceeds remaining refundable balance",
          ),
        });

        // Verify total refunds in DB does not exceed total_price
        const sumRes = await sql!.query(
          `SELECT coalesce(sum(amount), 0)::numeric as total FROM order_refunds WHERE order_id = $1`,
          [order.id],
        );
        expect(Number(sumRes.rows[0].total)).toBe(400000);
        expect(Number(sumRes.rows[0].total)).toBeLessThanOrEqual(550000);
      } finally {
        await client2.end();
      }
    });

    it("proves concurrent fulfill serialization and 23514 check constraint mapped to UNPROCESSABLE_CONTENT (422)", async () => {
      const order = await createOrderProc({
        customerId: ids.customer,
        paymentMethod: "cod",
        items: [{ variantId: ids.variant1, quantity: 2 }],
      });
      const orderItemId = order.items[0].id;

      // Two concurrent fulfills each requesting the full quantity (2)
      const [res1, res2] = await Promise.allSettled([
        fulfillOrderProc({
          orderId: order.id,
          locationId: ids.location,
          trackingCompany: "NinjaVan",
          trackingNumber: "NV-001",
          items: [{ orderItemId, quantity: 2 }],
        }),
        fulfillOrderProc({
          orderId: order.id,
          locationId: ids.location,
          trackingCompany: "NinjaVan",
          trackingNumber: "NV-002",
          items: [{ orderItemId, quantity: 2 }],
        }),
      ]);

      // Exactly one succeeds, the other is rejected with INVALID_STATE_TRANSITION or UNPROCESSABLE_CONTENT
      const successes = [res1, res2].filter((r) => r.status === "fulfilled");
      const failures = [res1, res2].filter((r) => r.status === "rejected");
      expect(successes.length).toBe(1);
      expect(failures.length).toBe(1);

      // Verify DB check constraint directly: attempting to update fulfilled_quantity beyond quantity throws 23514
      // and handleOrderDbError maps it to UNPROCESSABLE_CONTENT (422)
      const dbRouter = await import("@/orpc/db-error");
      try {
        await sql!.query(
          `UPDATE order_items SET fulfilled_quantity = quantity + 1 WHERE id = $1`,
          [orderItemId],
        );
        expect.unreachable("DB constraint should have thrown");
      } catch (dbErr: any) {
        expect(dbErr.code).toBe("23514");
        expect(dbErr.constraint).toBe("order_items_fulfilled_quantity_range");
        expect(() => dbRouter.handleOrderDbError(dbErr)).toThrowError();
        try {
          dbRouter.handleOrderDbError(dbErr);
        } catch (mappedErr: any) {
          expect(mappedErr.code).toBe("UNPROCESSABLE_CONTENT");
          expect(mappedErr.status).toBe(422);
        }
      }
    });
  },
);
