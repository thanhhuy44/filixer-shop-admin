/**
 * Real PostgreSQL verification for Product Variant Reconciliation & Order/Inventory Safety.
 *
 * Catches:
 * 1. Variant update in-place for products with existing orders (proves FK RESTRICT is NOT violated).
 * 2. Variant UUID stability: update preserves variant UUIDs and inventory levels.
 * 3. Omitted variant referenced in order_items throws 409 variant_has_orders (rollback verified).
 * 4. Omitted variant with positive inventory throws 409 variant_has_inventory.
 * 5. Cross-product variant ID injection throws 422 variant_not_in_product (fail-closed, 0 byte change).
 *
 * Opt-in: runs when QC_TEST_DATABASE_URL is available. Fail-closed if points to 'shop_admin'.
 */
import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getTestDatabaseUrl } from "@/test/db-url.ts";

const TEST_URL = getTestDatabaseUrl();
const MARKER = `qc-reconcile-${randomUUID().slice(0, 8)}`;

describe.skipIf(!TEST_URL)(
  "product variant reconciliation & order/inventory safety (real PostgreSQL)",
  () => {
    const ids = {
      store: randomUUID(),
      location: randomUUID(),
      user: randomUUID(),
      staff: randomUUID(),
      customer: randomUUID(),
      order: randomUUID(),
      prodA: randomUUID(),
      prodB: randomUUID(),
      varA1: randomUUID(),
      varA2: randomUUID(),
      varB1: randomUUID(),
    };

    let sql: Client | undefined;
    let updateProductProc: (input: any) => Promise<any>;

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL;

      const client = new Client({ connectionString: TEST_URL });
      await client.connect();
      sql = client;

      // 1. Setup store, location, user, staff
      await client.query(
        `insert into stores (id, name, currency, locale, timezone)
         values ($1, 'QC Reconcile Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')
         on conflict do nothing`,
        [ids.store],
      );
      await client.query(
        `insert into locations (id, name, is_active, is_fulfillment_origin)
         values ($1, 'QC Reconcile Warehouse', true, true)
         on conflict do nothing`,
        [ids.location],
      );
      await client.query(
        `insert into "user" (id, email, name, email_verified)
         values ($1, $2, 'QC Reconcile Tester', false)
         on conflict do nothing`,
        [ids.user, `${MARKER}@filixer.test`],
      );
      await client.query(
        `insert into staff_members (id, user_id, store_id, role, status)
         values ($1, $2, $3, 'owner', 'active')
         on conflict do nothing`,
        [ids.staff, ids.user, ids.store],
      );

      // 2. Setup customer and order
      await client.query(
        `insert into customers (id, first_name, last_name, email, phone)
         values ($1, 'Nguyen', 'Van A', $2, '0901234567')`,
        [ids.customer, `${MARKER}-customer@filixer.test`],
      );

      // 3. Setup Product A with 2 variants
      await client.query(
        `insert into products (id, title, slug, status)
         values ($1, 'Ao Dai Reconcile Test', $2, 'active')`,
        [ids.prodA, `${MARKER}-prod-a`],
      );
      await client.query(
        `insert into product_variants (id, product_id, title, sku, price)
         values ($1, $2, 'Red / S', $3, 500000.00),
                ($4, $2, 'Red / M', $5, 520000.00)`,
        [
          ids.varA1,
          ids.prodA,
          `${MARKER}-SKU-A1`,
          ids.varA2,
          `${MARKER}-SKU-A2`,
        ],
      );

      // Inventory for varA1 (10 units) and varA2 (5 units)
      await client.query(
        `insert into inventory_levels (variant_id, location_id, quantity)
         values ($1, $3, 10), ($2, $3, 5)`,
        [ids.varA1, ids.varA2, ids.location],
      );

      // 4. Setup Product B with 1 variant
      await client.query(
        `insert into products (id, title, slug, status)
         values ($1, 'Product B Other', $2, 'active')`,
        [ids.prodB, `${MARKER}-prod-b`],
      );
      await client.query(
        `insert into product_variants (id, product_id, title, sku, price)
         values ($1, $2, 'Blue / L', $3, 400000.00)`,
        [ids.varB1, ids.prodB, `${MARKER}-SKU-B1`],
      );

      // 5. Order references varA1 in order_items (FK RESTRICT)
      await client.query(
        `insert into orders (id, order_number, customer_id, customer_name, payment_method, shipping_address, fulfillment_status, financial_status, currency, subtotal_price, total_price)
         values ($1, $2, $3, 'Nguyen Van A', 'cod', '123 Le Loi, Q1, HCM', 'unfulfilled', 'paid', 'VND', 500000.00, 500000.00)`,
        [ids.order, `${MARKER}-ORD-1`, ids.customer],
      );
      await client.query(
        `insert into order_items (id, order_id, variant_id, product_title, variant_title, sku, quantity, unit_price)
         values ($1, $2, $3, 'Ao Dai Reconcile Test', 'Red / S', $4, 1, 500000.00)`,
        [randomUUID(), ids.order, ids.varA1, `${MARKER}-SKU-A1`],
      );

      const productsModule = await import("@/orpc/router/products.ts");
      updateProductProc = createProcedureClient(productsModule.updateProduct, {
        context: () => ({
          user: { id: ids.user, email: `${MARKER}@filixer.test` },
          staff: {
            id: ids.staff,
            userId: ids.user,
            storeId: ids.store,
            role: "owner",
            status: "active",
            permissions: ["*"],
          },
          store: { id: ids.store },
        }),
      });
    });

    afterAll(async () => {
      if (!sql) return;
      try {
        await sql.query(`delete from order_items where order_id = $1`, [
          ids.order,
        ]);
        await sql.query(`delete from orders where id = $1`, [ids.order]);
        await sql.query(`delete from customers where id = $1`, [ids.customer]);
        await sql.query(`delete from inventory_levels where location_id = $1`, [
          ids.location,
        ]);
        await sql.query(`delete from products where id in ($1, $2)`, [
          ids.prodA,
          ids.prodB,
        ]);
        await sql.query(`delete from staff_members where id = $1`, [ids.staff]);
        await sql.query(`delete from "user" where id = $1`, [ids.user]);
        await sql.query(`delete from locations where id = $1`, [ids.location]);
        await sql.query(`delete from stores where id = $1`, [ids.store]);
      } finally {
        await sql.end();
      }
    });

    it("successfully updates product variants in place when product has existing orders (does not violate FK RESTRICT)", async () => {
      // varA1 has existing order! Updating price and title in place must succeed:
      const res = await updateProductProc({
        id: ids.prodA,
        title: "Ao Dai Reconcile Test Updated",
        variants: [
          {
            id: ids.varA1,
            title: "Red / S Premium",
            sku: `${MARKER}-SKU-A1`,
            price: 550000,
          },
          {
            id: ids.varA2,
            title: "Red / M",
            sku: `${MARKER}-SKU-A2`,
            price: 520000,
          },
        ],
      });

      expect(res.id).toBe(ids.prodA);

      // Verify variant IDs in database remain unchanged (UUID stability)
      const var1Res = await sql!.query(
        `select id, title, price, sku from product_variants where id = $1`,
        [ids.varA1],
      );
      expect(var1Res.rows.length).toBe(1);
      expect(var1Res.rows[0].title).toBe("Red / S Premium");
      expect(parseFloat(var1Res.rows[0].price)).toBe(550000);

      // Verify inventory balance is preserved (not wiped out by cascade delete)
      const inv1Res = await sql!.query(
        `select quantity from inventory_levels where variant_id = $1 and location_id = $2`,
        [ids.varA1, ids.location],
      );
      expect(inv1Res.rows.length).toBe(1);
      expect(inv1Res.rows[0].quantity).toBe(10);
    });

    it("rejects removing an ordered variant with 409 CONFLICT (variant_has_orders)", async () => {
      // Payload only supplies varA2, omitting varA1 which has orders:
      await expect(
        updateProductProc({
          id: ids.prodA,
          variants: [
            {
              id: ids.varA2,
              title: "Red / M",
              sku: `${MARKER}-SKU-A2`,
              price: 520000,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "CONFLICT",
        status: 409,
        data: {
          field: "variants",
          reason: "variant_has_orders",
          variantId: ids.varA1,
        },
      });

      // Verify rollback: varA1 is still present in database
      const var1Res = await sql!.query(
        `select id from product_variants where id = $1`,
        [ids.varA1],
      );
      expect(var1Res.rows.length).toBe(1);
    });

    it("rejects removing a variant with positive stock with 409 CONFLICT (variant_has_inventory)", async () => {
      // varA2 has 5 units in stock, no orders. Omitting it must throw 409 variant_has_inventory:
      await expect(
        updateProductProc({
          id: ids.prodA,
          variants: [
            {
              id: ids.varA1,
              title: "Red / S Premium",
              sku: `${MARKER}-SKU-A1`,
              price: 550000,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "CONFLICT",
        status: 409,
        data: {
          field: "variants",
          reason: "variant_has_inventory",
          variantId: ids.varA2,
        },
      });

      // Verify rollback: varA2 still exists with 5 units stock
      const inv2Res = await sql!.query(
        `select quantity from inventory_levels where variant_id = $1 and location_id = $2`,
        [ids.varA2, ids.location],
      );
      expect(inv2Res.rows[0].quantity).toBe(5);
    });

    it("rejects cross-product variant ID injection with 422 (variant_not_in_product) and leaves both products untouched", async () => {
      const beforeA = await sql!.query(
        `select md5(p::text) as hash, updated_at from products p where id = $1`,
        [ids.prodA],
      );
      const beforeB = await sql!.query(
        `select md5(p::text) as hash, updated_at from products p where id = $1`,
        [ids.prodB],
      );

      // Attempt to update Product A using varB1 (which belongs to Product B):
      await expect(
        updateProductProc({
          id: ids.prodA,
          variants: [
            {
              id: ids.varB1,
              title: "Injected Variant",
              sku: `${MARKER}-INJECT`,
              price: 100000,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "variants",
          reason: "variant_not_in_product",
          variantId: ids.varB1,
        },
      });

      // Verify zero byte change in both products
      const afterA = await sql!.query(
        `select md5(p::text) as hash, updated_at from products p where id = $1`,
        [ids.prodA],
      );
      const afterB = await sql!.query(
        `select md5(p::text) as hash, updated_at from products p where id = $1`,
        [ids.prodB],
      );

      expect(afterA.rows[0].hash).toBe(beforeA.rows[0].hash);
      expect(afterB.rows[0].hash).toBe(beforeB.rows[0].hash);
      expect(afterA.rows[0].updated_at.toISOString()).toBe(
        beforeA.rows[0].updated_at.toISOString(),
      );
      expect(afterB.rows[0].updated_at.toISOString()).toBe(
        beforeB.rows[0].updated_at.toISOString(),
      );
    });
  },
);
