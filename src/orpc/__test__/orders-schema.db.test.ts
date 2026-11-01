/**
 * Real PostgreSQL verification for Phase 7 Orders schema & constraints (Migration 0010).
 *
 * Verifies database-level invariants:
 * 1. order_items snapshots (product_title, variant_title, sku, unit_price)
 * 2. order_items check constraints (fulfilled_quantity range, quantity > 0)
 * 3. orders total_price check constraint (>= 0) and unique order_number
 * 4. order_refunds amount check constraint (> 0) and staff_id
 *
 * Opt-in: skips unless QC_TEST_DATABASE_URL is set.
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.QC_TEST_DATABASE_URL;

describe.skipIf(!TEST_URL)(
  "orders schema constraints (real PostgreSQL)",
  () => {
    const ids = {
      store: randomUUID(),
      user: randomUUID(),
      staff: randomUUID(),
      customer: randomUUID(),
      product: randomUUID(),
      variant: randomUUID(),
      location: randomUUID(),
      order: randomUUID(),
      orderItem: randomUUID(),
    };

    let sql: Client | undefined;

    beforeAll(async () => {
      const client = new Client({ connectionString: TEST_URL });
      await client.connect();
      sql = client;

      // Seed prerequisites
      await client.query(
        `insert into stores (id, name, currency, locale, timezone)
       values ($1, 'Orders Test Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')`,
        [ids.store],
      );
      await client.query(
        `insert into "user" (id, email, name, email_verified)
       values ($1, $2, 'Orders Tester', false)`,
        [ids.user, `orders-test-${ids.user}@filixer.test`],
      );
      await client.query(
        `insert into staff_members (id, user_id, store_id, role, status)
       values ($1, $2, $3, 'owner', 'active')`,
        [ids.staff, ids.user, ids.store],
      );
      await client.query(
        `insert into customers (id, first_name, last_name, email)
       values ($1, 'Order', 'Customer', $2)`,
        [ids.customer, `cust-${ids.customer}@filixer.test`],
      );
      await client.query(
        `insert into products (id, title, slug, status)
       values ($1, 'Order Test Product', $2, 'active')`,
        [ids.product, `order-prod-${ids.product}`],
      );
      await client.query(
        `insert into product_variants (id, product_id, sku, price, title)
       values ($1, $2, $3, 50000.00, 'Default')`,
        [ids.variant, ids.product, `SKU-ORD-${ids.variant.slice(0, 8)}`],
      );
      await client.query(
        `insert into locations (id, name, address_line1, is_active)
       values ($1, 'Test Warehouse', '123 Test St', true)`,
        [ids.location],
      );
    });

    afterAll(async () => {
      if (!sql) return;
      try {
        await sql.query(`delete from order_refunds where order_id = $1`, [
          ids.order,
        ]);
        await sql.query(
          `delete from order_fulfillment_items where order_item_id = $1`,
          [ids.orderItem],
        );
        await sql.query(`delete from order_fulfillments where order_id = $1`, [
          ids.order,
        ]);
        await sql.query(`delete from order_items where order_id = $1`, [
          ids.order,
        ]);
        await sql.query(`delete from orders where id = $1`, [ids.order]);
        await sql.query(`delete from locations where id = $1`, [ids.location]);
        await sql.query(`delete from product_variants where id = $1`, [
          ids.variant,
        ]);
        await sql.query(`delete from products where id = $1`, [ids.product]);
        await sql.query(`delete from customers where id = $1`, [ids.customer]);
        await sql.query(`delete from staff_members where id = $1`, [ids.staff]);
        await sql.query(`delete from "user" where id = $1`, [ids.user]);
        await sql.query(`delete from stores where id = $1`, [ids.store]);
      } finally {
        await sql.end();
      }
    });

    it("inserts valid order with customer snapshots and snapshots order_items without join dependency", async () => {
      expect(sql).toBeDefined();

      // Insert order with customer snapshot and shipping address
      await sql!.query(
        `insert into orders (
        id, order_number, customer_id, customer_name, customer_phone, customer_email,
        status, financial_status, fulfillment_status,
        currency, subtotal_price, total_discounts, total_tax, total_shipping, total_price,
        payment_method, shipping_address
      ) values (
        $1, '#ORD-1001', $2, 'Order Customer Snapshot', '0901234567', 'cust@filixer.test',
        'open', 'pending', 'unfulfilled',
        'VND', 100000.00, 0.00, 0.00, 0.00, 100000.00,
        'cod', '123 Nguyen Hue, Q1, HCMC'
      )`,
        [ids.order, ids.customer],
      );

      // Insert order item snapshotting product and variant
      await sql!.query(
        `insert into order_items (
        id, order_id, variant_id, product_title, variant_title, sku,
        quantity, fulfilled_quantity, unit_price, total_discount
      ) values (
        $1, $2, $3, 'Snapshot Product Title', 'Snapshot Variant', 'SKU-SNAP-1',
        2, 0, 50000.00, 0.00
      )`,
        [ids.orderItem, ids.order, ids.variant],
      );

      // Read back and assert order snapshot
      const orderRes = await sql!.query(
        `select customer_name, customer_phone, customer_email, shipping_address
       from orders where id = $1`,
        [ids.order],
      );
      expect(orderRes.rows[0].customer_name).toBe("Order Customer Snapshot");
      expect(orderRes.rows[0].customer_phone).toBe("0901234567");
      expect(orderRes.rows[0].customer_email).toBe("cust@filixer.test");
      expect(orderRes.rows[0].shipping_address).toBe(
        "123 Nguyen Hue, Q1, HCMC",
      );

      // Read back and assert item snapshot isolation
      const res = await sql!.query(
        `select product_title, variant_title, sku, unit_price, fulfilled_quantity
       from order_items where id = $1`,
        [ids.orderItem],
      );
      expect(res.rows[0].product_title).toBe("Snapshot Product Title");
      expect(res.rows[0].variant_title).toBe("Snapshot Variant");
      expect(res.rows[0].sku).toBe("SKU-SNAP-1");
      expect(parseFloat(res.rows[0].unit_price)).toBe(50000);
      expect(res.rows[0].fulfilled_quantity).toBe(0);
    });

    it("auto-generates sequential order_number using sequence when not provided", async () => {
      expect(sql).toBeDefined();
      const autoOrderId = randomUUID();
      await sql!.query(
        `insert into orders (
        id, customer_id, customer_name, payment_method, shipping_address,
        subtotal_price, total_price
      ) values (
        $1, $2, 'Auto Seq Customer', 'cod', '456 Le Loi, Q1, HCMC',
        50000.00, 50000.00
      )`,
        [autoOrderId, ids.customer],
      );

      const res = await sql!.query(
        `select order_number from orders where id = $1`,
        [autoOrderId],
      );
      expect(res.rows[0].order_number).toMatch(/^#\d{4,}$/);

      // Clean up
      await sql!.query(`delete from orders where id = $1`, [autoOrderId]);
    });

    it("rejects empty or whitespace-only shipping_address via check constraint", async () => {
      expect(sql).toBeDefined();
      await expect(
        sql!.query(
          `insert into orders (
          id, customer_id, customer_name, payment_method, shipping_address,
          subtotal_price, total_price
        ) values (
          $1, $2, 'Test Empty Address', 'cod', '   ',
          50000.00, 50000.00
        )`,
          [randomUUID(), ids.customer],
        ),
      ).rejects.toThrow(/orders_shipping_address_not_empty/);
    });

    it("rejects duplicate order_number via UNIQUE constraint", async () => {
      expect(sql).toBeDefined();
      await expect(
        sql!.query(
          `insert into orders (
          id, order_number, customer_id, customer_name, payment_method, shipping_address,
          subtotal_price, total_price
        ) values (
          $1, '#ORD-1001', $2, 'Dup Customer', 'cod', '123 Address',
          100000.00, 100000.00
        )`,
          [randomUUID(), ids.customer],
        ),
      ).rejects.toThrow(/orders_order_number_unique/);
    });

    it("enforces order_items_fulfilled_quantity_range check constraint (fulfilled <= quantity)", async () => {
      expect(sql).toBeDefined();
      await expect(
        sql!.query(
          `insert into order_items (
          id, order_id, variant_id, product_title, sku, quantity, fulfilled_quantity, unit_price
        ) values (
          $1, $2, $3, 'Item Overfulfill', 'SKU-ERR-1', 2, 5, 50000.00
        )`,
          [randomUUID(), ids.order, ids.variant],
        ),
      ).rejects.toThrow(/order_items_fulfilled_quantity_range/);
    });

    it("enforces order_items_quantity_positive check constraint (quantity > 0)", async () => {
      expect(sql).toBeDefined();
      await expect(
        sql!.query(
          `insert into order_items (
          id, order_id, variant_id, product_title, sku, quantity, fulfilled_quantity, unit_price
        ) values (
          $1, $2, $3, 'Item Zero', 'SKU-ERR-2', 0, 0, 50000.00
        )`,
          [randomUUID(), ids.order, ids.variant],
        ),
      ).rejects.toThrow(/order_items_quantity_positive/);
    });

    it("enforces order_refunds_amount_positive check constraint (amount > 0)", async () => {
      expect(sql).toBeDefined();
      await expect(
        sql!.query(
          `insert into order_refunds (
          id, order_id, staff_id, amount
        ) values (
          $1, $2, $3, 0.00
        )`,
          [randomUUID(), ids.order, ids.user],
        ),
      ).rejects.toThrow(/order_refunds_amount_positive/);
    });

    it("enforces orders_total_price_non_negative check constraint (total_price >= 0)", async () => {
      expect(sql).toBeDefined();
      await expect(
        sql!.query(
          `insert into orders (
          id, order_number, customer_id, customer_name, shipping_address, payment_method, subtotal_price, total_price
        ) values (
          $1, '#ORD-NEG-1', $2, 'Negative Price Cust', '123 Address', 'cod', 100000.00, -50.00
        )`,
          [randomUUID(), ids.customer],
        ),
      ).rejects.toThrow(/orders_total_price_non_negative/);
    });
  },
);
