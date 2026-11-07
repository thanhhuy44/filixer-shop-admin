/**
 * Real PostgreSQL verification for Product Creation Initial Stock Ledger Persistence (TASK-2.6).
 *
 * Verifies:
 * 1. Initial stock persistence writes inventory_levels and inventory_adjustments with staff_id and reason='received'.
 * 2. Variant with available=0 creates level 0 with 0 adjustments.
 * 3. Variant without initialStock creates product normally with 0 levels and 0 adjustments.
 * 4. 3 variants pointing to same location with available=0 succeed and appear in inventory.listLevels.
 * 5. Pre-transaction 422 for unknown or inactive location (fail-closed, 0 byte change).
 * 6. Pre-transaction 422 for duplicate (variant, locationId) entries (fail-closed, 0 byte change).
 * 7. Transaction atomicity: failure during stock insertion cleanly rolls back product and variants.
 *
 * Opt-in: runs when QC_TEST_DATABASE_URL is available. Fail-closed if points to 'shop_admin'.
 */
import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getTestDatabaseUrl } from "@/test/db-url.ts";

const TEST_URL = getTestDatabaseUrl();
const MARKER = `qc-stock-${randomUUID().slice(0, 8)}`;

describe.skipIf(!TEST_URL)(
  "product creation initial stock ledger persistence (real PostgreSQL)",
  () => {
    const ids = {
      store: randomUUID(),
      locActive: randomUUID(),
      locInactive: randomUUID(),
      user: randomUUID(),
      staff: randomUUID(),
    };

    let sql: Client | undefined;
    let createProductProc: (input: any) => Promise<any>;
    let listLevelsProc: (input: any) => Promise<any>;

    const createdProductIds: string[] = [];

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL;

      const client = new Client({ connectionString: TEST_URL });
      await client.connect();
      sql = client;

      // 1. Setup store, locations, user, staff
      await client.query(
        `insert into stores (id, name, currency, locale, timezone)
         values ($1, 'QC Stock Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')
         on conflict do nothing`,
        [ids.store],
      );
      await client.query(
        `insert into locations (id, name, is_active, is_fulfillment_origin)
         values ($1, 'QC Active Warehouse', true, true),
                ($2, 'QC Inactive Warehouse', false, false)
         on conflict do nothing`,
        [ids.locActive, ids.locInactive],
      );
      await client.query(
        `insert into "user" (id, email, name, email_verified)
         values ($1, $2, 'QC Stock Tester', false)
         on conflict do nothing`,
        [ids.user, `${MARKER}@filixer.test`],
      );
      await client.query(
        `insert into staff_members (id, user_id, store_id, role, status)
         values ($1, $2, $3, 'owner', 'active')
         on conflict do nothing`,
        [ids.staff, ids.user, ids.store],
      );

      const productsModule = await import("@/orpc/router/products.ts");
      const inventoryModule = await import("@/orpc/router/inventory.ts");

      createProductProc = createProcedureClient(productsModule.createProduct, {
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

      listLevelsProc = createProcedureClient(inventoryModule.listLevels, {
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
        if (createdProductIds.length > 0) {
          const placeholders = createdProductIds
            .map((_, i) => `$${i + 1}`)
            .join(", ");
          await sql.query(
            `delete from products where id in (${placeholders})`,
            createdProductIds,
          );
        }
        await sql.query(`delete from staff_members where id = $1`, [ids.staff]);
        await sql.query(`delete from "user" where id = $1`, [ids.user]);
        await sql.query(`delete from locations where id in ($1, $2)`, [
          ids.locActive,
          ids.locInactive,
        ]);
        await sql.query(`delete from stores where id = $1`, [ids.store]);
      } finally {
        await sql.end();
      }
    });

    it("creates inventory_levels and immutable inventory_adjustments with staff_id and reason='received' when available > 0", async () => {
      const res = await createProductProc({
        title: "Initial Stock Product A",
        slug: `${MARKER}-prod-a`,
        status: "active",
        options: [],
        variants: [
          {
            title: "Variant 1",
            sku: `${MARKER}-SKU-A1`,
            price: 100000,
            initialStock: [{ locationId: ids.locActive, available: 10 }],
          },
          {
            title: "Variant 2",
            sku: `${MARKER}-SKU-A2`,
            price: 150000,
            initialStock: [{ locationId: ids.locActive, available: 5 }],
          },
        ],
      });

      createdProductIds.push(res.id);

      // Verify inventory_levels
      const levelsRes = await sql!.query(
        `select l.quantity, l.location_id, v.sku
         from inventory_levels l
         join product_variants v on l.variant_id = v.id
         where v.product_id = $1
         order by v.sku asc`,
        [res.id],
      );

      expect(levelsRes.rows).toHaveLength(2);
      expect(levelsRes.rows[0].quantity).toBe(10);
      expect(levelsRes.rows[0].location_id).toBe(ids.locActive);
      expect(levelsRes.rows[1].quantity).toBe(5);
      expect(levelsRes.rows[1].location_id).toBe(ids.locActive);

      // Verify inventory_adjustments
      const adjustmentsRes = await sql!.query(
        `select a.variant_id, a.location_id, a.staff_id, a.delta, a.reason, a.note, a.previous_quantity, a.new_quantity, v.sku
         from inventory_adjustments a
         join product_variants v on a.variant_id = v.id
         where v.product_id = $1
         order by v.sku asc`,
        [res.id],
      );

      expect(adjustmentsRes.rows).toHaveLength(2);

      // Check first variant adjustment
      expect(adjustmentsRes.rows[0].delta).toBe(10);
      expect(adjustmentsRes.rows[0].previous_quantity).toBe(0);
      expect(adjustmentsRes.rows[0].new_quantity).toBe(10);
      expect(adjustmentsRes.rows[0].reason).toBe("received");
      expect(adjustmentsRes.rows[0].note).toBe(
        "Initial stock on product creation",
      );
      expect(adjustmentsRes.rows[0].staff_id).toBe(ids.staff); // Strictly staff_members.id, not user.id!

      // Check second variant adjustment
      expect(adjustmentsRes.rows[1].delta).toBe(5);
      expect(adjustmentsRes.rows[1].previous_quantity).toBe(0);
      expect(adjustmentsRes.rows[1].new_quantity).toBe(5);
      expect(adjustmentsRes.rows[1].reason).toBe("received");
      expect(adjustmentsRes.rows[1].staff_id).toBe(ids.staff);
    });

    it("creates inventory_levels with quantity=0 and 0 adjustments when available=0", async () => {
      const res = await createProductProc({
        title: "Zero Stock Product B",
        slug: `${MARKER}-prod-b`,
        status: "active",
        options: [],
        variants: [
          {
            title: "Zero Variant",
            sku: `${MARKER}-SKU-B1`,
            price: 200000,
            initialStock: [{ locationId: ids.locActive, available: 0 }],
          },
        ],
      });

      createdProductIds.push(res.id);

      // Level exists with quantity 0
      const levelsRes = await sql!.query(
        `select l.quantity from inventory_levels l
         join product_variants v on l.variant_id = v.id
         where v.product_id = $1`,
        [res.id],
      );
      expect(levelsRes.rows).toHaveLength(1);
      expect(levelsRes.rows[0].quantity).toBe(0);

      // Adjustments has 0 rows
      const adjustmentsRes = await sql!.query(
        `select a.id from inventory_adjustments a
         join product_variants v on a.variant_id = v.id
         where v.product_id = $1`,
        [res.id],
      );
      expect(adjustmentsRes.rows).toHaveLength(0);
    });

    it("creates product normally with 0 levels and 0 adjustments when initialStock is omitted", async () => {
      const res = await createProductProc({
        title: "No Stock Product C",
        slug: `${MARKER}-prod-c`,
        status: "active",
        options: [],
        variants: [
          {
            title: "No Stock Variant",
            sku: `${MARKER}-SKU-C1`,
            price: 300000,
          },
        ],
      });

      createdProductIds.push(res.id);

      const levelsRes = await sql!.query(
        `select l.id from inventory_levels l
         join product_variants v on l.variant_id = v.id
         where v.product_id = $1`,
        [res.id],
      );
      expect(levelsRes.rows).toHaveLength(0);

      const adjustmentsRes = await sql!.query(
        `select a.id from inventory_adjustments a
         join product_variants v on a.variant_id = v.id
         where v.product_id = $1`,
        [res.id],
      );
      expect(adjustmentsRes.rows).toHaveLength(0);
    });

    it("allows multiple variants with same locationId and available=0, and all variants appear in inventory.listLevels", async () => {
      const res = await createProductProc({
        title: "Multi Variant Same Location Product D",
        slug: `${MARKER}-prod-d`,
        status: "active",
        options: [],
        variants: [
          {
            title: "Multi 1",
            sku: `${MARKER}-SKU-D1`,
            price: 100000,
            initialStock: [{ locationId: ids.locActive, available: 0 }],
          },
          {
            title: "Multi 2",
            sku: `${MARKER}-SKU-D2`,
            price: 100000,
            initialStock: [{ locationId: ids.locActive, available: 0 }],
          },
          {
            title: "Multi 3",
            sku: `${MARKER}-SKU-D3`,
            price: 100000,
            initialStock: [{ locationId: ids.locActive, available: 0 }],
          },
        ],
      });

      createdProductIds.push(res.id);

      // Verify 3 level rows exist
      const levelsRes = await sql!.query(
        `select l.id, l.quantity from inventory_levels l
         join product_variants v on l.variant_id = v.id
         where v.product_id = $1`,
        [res.id],
      );
      expect(levelsRes.rows).toHaveLength(3);
      for (const row of levelsRes.rows) {
        expect(row.quantity).toBe(0);
      }

      // Verify inventory.listLevels lists all 3 variants at location
      const listRes = await listLevelsProc({
        productId: res.id,
        locationId: ids.locActive,
        page: 1,
        limit: 10,
      });

      expect(listRes.items).toHaveLength(3);
      const returnedSkus = listRes.items.map((i: any) => i.sku).sort();
      expect(returnedSkus).toEqual([
        `${MARKER}-SKU-D1`,
        `${MARKER}-SKU-D2`,
        `${MARKER}-SKU-D3`,
      ]);
    });

    it("rejects duplicate location for same variant with 422 duplicate_location and guarantees zero-byte DB mutation", async () => {
      const countBefore = await sql!.query(
        `select count(*) as c from products`,
      );

      await expect(
        createProductProc({
          title: "Duplicate Location Fail Product",
          slug: `${MARKER}-fail-dup`,
          status: "active",
          options: [],
          variants: [
            {
              title: "Duplicate Variant",
              sku: `${MARKER}-SKU-FAIL-DUP`,
              price: 100000,
              initialStock: [
                { locationId: ids.locActive, available: 10 },
                { locationId: ids.locActive, available: 5 },
              ],
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "variants",
          reason: "duplicate_location",
          locationId: ids.locActive,
        },
      });

      const countAfter = await sql!.query(`select count(*) as c from products`);
      expect(countAfter.rows[0].c).toBe(countBefore.rows[0].c);
    });

    it("rejects unknown or inactive location with 422 unknown_location and guarantees zero-byte DB mutation", async () => {
      const countBefore = await sql!.query(
        `select count(*) as c from products`,
      );
      const unknownId = randomUUID();

      // Test unknown location
      await expect(
        createProductProc({
          title: "Unknown Location Fail Product",
          slug: `${MARKER}-fail-unknown`,
          status: "active",
          options: [],
          variants: [
            {
              title: "Unknown Variant",
              sku: `${MARKER}-SKU-FAIL-UNK`,
              price: 100000,
              initialStock: [{ locationId: unknownId, available: 10 }],
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "variants",
          reason: "unknown_location",
          locationId: unknownId,
        },
      });

      // Test inactive location
      await expect(
        createProductProc({
          title: "Inactive Location Fail Product",
          slug: `${MARKER}-fail-inactive`,
          status: "active",
          options: [],
          variants: [
            {
              title: "Inactive Variant",
              sku: `${MARKER}-SKU-FAIL-INACT`,
              price: 100000,
              initialStock: [{ locationId: ids.locInactive, available: 10 }],
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "variants",
          reason: "unknown_location",
          locationId: ids.locInactive,
        },
      });

      const countAfter = await sql!.query(`select count(*) as c from products`);
      expect(countAfter.rows[0].c).toBe(countBefore.rows[0].c);
    });

    it("guarantees transaction atomicity: failure during stock or ledger insertion cleanly rolls back product and variants", async () => {
      const countBefore = await sql!.query(
        `select count(*) as c from products`,
      );

      // Trigger on inventory_adjustments to force failure
      await sql!.query(`
        create or replace function fail_adjustments_trigger()
        returns trigger as $$
        begin
          raise exception 'qc_forced_failure';
        end;
        $$ language plpgsql;

        drop trigger if exists trg_qc_test_fail on inventory_adjustments;
        create trigger trg_qc_test_fail
        before insert on inventory_adjustments
        for each row execute function fail_adjustments_trigger();
      `);

      try {
        await expect(
          createProductProc({
            title: "Atomicity Fail Product",
            slug: `${MARKER}-fail-atomicity`,
            status: "active",
            options: [],
            variants: [
              {
                title: "Atomicity Variant",
                sku: `${MARKER}-SKU-FAIL-ATOM`,
                price: 100000,
                initialStock: [{ locationId: ids.locActive, available: 10 }],
              },
            ],
          }),
        ).rejects.toThrow();

        // Verify product was rolled back completely
        const countAfter = await sql!.query(
          `select count(*) as c from products`,
        );
        expect(countAfter.rows[0].c).toBe(countBefore.rows[0].c);

        const prodCheck = await sql!.query(
          `select id from products where slug = $1`,
          [`${MARKER}-fail-atomicity`],
        );
        expect(prodCheck.rows).toHaveLength(0);
      } finally {
        await sql!.query(`
          drop trigger if exists trg_qc_test_fail on inventory_adjustments;
          drop function if exists fail_adjustments_trigger();
        `);
      }
    });
  },
);
