/**
 * Real PostgreSQL verification for Storefront Public API (Phase 12 / TASK-12.2).
 *
 * Verifies against live database queries:
 * 1. sort=price-asc on products with multiple variants sorts by true minimum variant price.
 * 2. sort=price-desc on products with multiple variants sorts by true maximum variant price.
 * 3. collection manual filtering & pagination (page 1 and page 2) maintains manual position ordering and offset.
 * 4. collections/bySlug for manual collection returns items in manual position order without 500.
 * 5. available computed from live inventory levels (quantity > 0).
 *
 * Opt-in: runs when QC_TEST_DATABASE_URL is available. Fail-closed if points to 'shop_admin'.
 */
import { RPCHandler } from "@orpc/server/fetch";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getTestDatabaseUrl } from "@/test/db-url.ts";

const TEST_URL = getTestDatabaseUrl();
const STOREFRONT_KEY = "test-storefront-secret-key-min-32-chars-long";

describe.skipIf(!TEST_URL)(
  "storefront procedures & SQL subqueries (real PostgreSQL)",
  () => {
    const MARKER = `qc-sf-${randomUUID().slice(0, 8)}`;
    const ids = {
      location: randomUUID(),
      prodA: randomUUID(),
      prodB: randomUUID(),
      prodC: randomUUID(),
      prodD: randomUUID(),
      prodDraft: randomUUID(),
      varA1: randomUUID(),
      varA2: randomUUID(),
      varB1: randomUUID(),
      varB2: randomUUID(),
      varC1: randomUUID(),
      varD1: randomUUID(),
      varDraft: randomUUID(),
      invA: randomUUID(),
      invB: randomUUID(),
      invC: randomUUID(),
      invD: randomUUID(),
      manualCol: randomUUID(),
      optA_color: randomUUID(),
      optA_size: randomUUID(),
      valA_red: randomUUID(),
      valA_s: randomUUID(),
      valA_m: randomUUID(),
    };

    const slugs = {
      prodA: `${MARKER}-ao-dai-lua`,
      prodB: `${MARKER}-ao-dai-sen`,
      prodC: `${MARKER}-ao-dai-gam`,
      prodD: `${MARKER}-ao-dai-cachtan`,
      prodDraft: `${MARKER}-ao-dai-draft`,
      manualCol: `${MARKER}-col-manual`,
    };

    let sql: Client | undefined;
    let handler: RPCHandler<any>;

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL;
      process.env.STOREFRONT_API_KEY = STOREFRONT_KEY;

      const client = new Client({ connectionString: TEST_URL });
      await client.connect();
      sql = client;

      // 1. Seed location
      await client.query(
        `insert into locations (id, name, is_active, is_fulfillment_origin)
         values ($1, 'Storefront Test Warehouse', true, true)
         on conflict do nothing`,
        [ids.location],
      );

      // 2. Seed products (4 active, 1 draft)
      // Prod A: min price 150k, max price 300k, available: true
      await client.query(
        `insert into products (id, title, slug, status, tags)
         values ($1, 'Áo dài lụa Hà Đông', $2, 'active', ARRAY['ao-dai', 'tet']::text[])`,
        [ids.prodA, slugs.prodA],
      );
      await client.query(
        `insert into product_variants (id, product_id, sku, price, compare_at_price, title)
         values ($1, $2, $3, 300000.00, 350000.00, 'Lụa đỏ / S'),
                ($4, $2, $5, 150000.00, null, 'Lụa đỏ / M')`,
        [ids.varA1, ids.prodA, `${MARKER}-A1`, ids.varA2, `${MARKER}-A2`],
      );
      await client.query(
        `insert into inventory_levels (id, variant_id, location_id, quantity)
         values ($1, $2, $3, 10)`,
        [ids.invA, ids.varA1, ids.location],
      );

      // Seed options and option values for Prod A
      await client.query(
        `insert into product_options (id, product_id, name, position)
         values ($1, $2, 'Màu sắc', 0),
                ($3, $2, 'Kích cỡ', 1)`,
        [ids.optA_color, ids.prodA, ids.optA_size],
      );
      await client.query(
        `insert into product_option_values (id, option_id, value, position)
         values ($1, $2, 'Lụa đỏ', 0),
                ($3, $4, 'S', 0),
                ($5, $4, 'M', 1)`,
        [ids.valA_red, ids.optA_color, ids.valA_s, ids.optA_size, ids.valA_m],
      );
      // Link variants to option values in product_variant_option_values
      await client.query(
        `insert into product_variant_option_values (variant_id, option_value_id)
         values ($1, $2), ($1, $3),
                ($4, $2), ($4, $5)`,
        [ids.varA1, ids.valA_red, ids.valA_s, ids.varA2, ids.valA_m],
      );

      // Prod B: min price 250k, max price 500k, available: true
      await client.query(
        `insert into products (id, title, slug, status, tags)
         values ($1, 'Áo dài thêu hoa sen', $2, 'active', ARRAY['ao-dai']::text[])`,
        [ids.prodB, slugs.prodB],
      );
      await client.query(
        `insert into product_variants (id, product_id, sku, price, title)
         values ($1, $2, $3, 500000.00, 'Hồng sen / S'),
                ($4, $2, $5, 250000.00, 'Hồng sen / M')`,
        [ids.varB1, ids.prodB, `${MARKER}-B1`, ids.varB2, `${MARKER}-B2`],
      );
      await client.query(
        `insert into inventory_levels (id, variant_id, location_id, quantity)
         values ($1, $2, $3, 5)`,
        [ids.invB, ids.varB1, ids.location],
      );

      // Prod C: min price 100k, max price 100k, available: false (qty 0)
      await client.query(
        `insert into products (id, title, slug, status, tags)
         values ($1, 'Áo dài gấm hoàng gia', $2, 'active', ARRAY['ao-dai']::text[])`,
        [ids.prodC, slugs.prodC],
      );
      await client.query(
        `insert into product_variants (id, product_id, sku, price, title)
         values ($1, $2, $3, 100000.00, 'Vàng gấm / S')`,
        [ids.varC1, ids.prodC, `${MARKER}-C1`],
      );
      await client.query(
        `insert into inventory_levels (id, variant_id, location_id, quantity)
         values ($1, $2, $3, 0)`,
        [ids.invC, ids.varC1, ids.location],
      );

      // Prod D: min price 180k, max price 180k, available: true
      await client.query(
        `insert into products (id, title, slug, status, tags)
         values ($1, 'Áo dài cách tân nữ', $2, 'active', ARRAY['cachtan']::text[])`,
        [ids.prodD, slugs.prodD],
      );
      await client.query(
        `insert into product_variants (id, product_id, sku, price, title)
         values ($1, $2, $3, 180000.00, 'Xanh ngọc / S')`,
        [ids.varD1, ids.prodD, `${MARKER}-D1`],
      );
      await client.query(
        `insert into inventory_levels (id, variant_id, location_id, quantity)
         values ($1, $2, $3, 3)`,
        [ids.invD, ids.varD1, ids.location],
      );

      // Prod Draft: price 50k (should be completely filtered out)
      await client.query(
        `insert into products (id, title, slug, status, tags)
         values ($1, 'Áo dài nháp chưa bán', $2, 'draft', ARRAY['draft']::text[])`,
        [ids.prodDraft, slugs.prodDraft],
      );
      await client.query(
        `insert into product_variants (id, product_id, sku, price, title)
         values ($1, $2, $3, 50000.00, 'Nháp / S')`,
        [ids.varDraft, ids.prodDraft, `${MARKER}-DRAFT`],
      );

      // 3. Seed manual collection with explicit positions
      // Order: Prod B (pos 0), Prod A (pos 1), Prod C (pos 2), Prod D (pos 3), Prod Draft (pos 4)
      await client.query(
        `insert into collections (id, title, slug, type, is_published)
         values ($1, 'Bộ sưu tập Tết Giáp Thìn', $2, 'manual', true)`,
        [ids.manualCol, slugs.manualCol],
      );
      await client.query(
        `insert into collection_products (collection_id, product_id, position)
         values ($1, $2, 0),
                ($1, $3, 1),
                ($1, $4, 2),
                ($1, $5, 3),
                ($1, $6, 4)`,
        [
          ids.manualCol,
          ids.prodB,
          ids.prodA,
          ids.prodC,
          ids.prodD,
          ids.prodDraft,
        ],
      );

      // 4. Initialize real router with DB connection
      const routerModule = await import("@/orpc/router/index.ts");
      handler = new RPCHandler(routerModule.default);
    });

    afterAll(async () => {
      if (!sql) return;
      try {
        await sql.query(`delete from collections where id = $1`, [
          ids.manualCol,
        ]);
        await sql.query(
          `delete from products where id in ($1, $2, $3, $4, $5)`,
          [ids.prodA, ids.prodB, ids.prodC, ids.prodD, ids.prodDraft],
        );
        await sql.query(`delete from locations where id = $1`, [ids.location]);
      } finally {
        await sql.end();
      }
    });

    const callRpc = async (path: string, body: Record<string, any> = {}) => {
      const req = new Request(`http://localhost:3000/api/rpc/${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-storefront-key": STOREFRONT_KEY,
        },
        body: JSON.stringify({ json: body }),
      });

      const { response } = await handler.handle(req, {
        prefix: "/api/rpc",
        context: {
          headers: req.headers,
        },
      });

      return response;
    };

    it("verifies sort=price-asc sorts by minimum variant price across multiple variants on live DB", async () => {
      const res = await callRpc("storefront/catalog/list", {
        sort: "price-asc",
        limit: 20,
      });

      expect(res?.status).toBe(200);
      const data = await res?.json();
      const validIds = new Set<string>([
        ids.prodA,
        ids.prodB,
        ids.prodC,
        ids.prodD,
      ]);
      const items = (
        data.json.items as Array<{ id: string; priceMin: number }>
      ).filter((i) => validIds.has(i.id));

      expect(items.length).toBe(4);
      // Min prices: Prod C (100k) < Prod A (150k) < Prod D (180k) < Prod B (250k)
      expect(items[0]?.id).toBe(ids.prodC);
      expect(items[0]?.priceMin).toBe(100000);

      expect(items[1]?.id).toBe(ids.prodA);
      expect(items[1]?.priceMin).toBe(150000);

      expect(items[2]?.id).toBe(ids.prodD);
      expect(items[2]?.priceMin).toBe(180000);

      expect(items[3]?.id).toBe(ids.prodB);
      expect(items[3]?.priceMin).toBe(250000);

      // Verify draft product is excluded
      const draftFound = data.json.items.some(
        (i: any) => i.id === ids.prodDraft,
      );
      expect(draftFound).toBe(false);
    });

    it("verifies sort=price-desc sorts by maximum variant price on live DB", async () => {
      const res = await callRpc("storefront/catalog/list", {
        sort: "price-desc",
        limit: 20,
      });

      expect(res?.status).toBe(200);
      const data = await res?.json();
      const validIds = new Set<string>([
        ids.prodA,
        ids.prodB,
        ids.prodC,
        ids.prodD,
      ]);
      const items = (
        data.json.items as Array<{ id: string; priceMax: number }>
      ).filter((i) => validIds.has(i.id));

      expect(items.length).toBe(4);
      // Max prices: Prod B (500k) > Prod A (300k) > Prod D (180k) > Prod C (100k)
      expect(items[0]?.id).toBe(ids.prodB);
      expect(items[0]?.priceMax).toBe(500000);

      expect(items[1]?.id).toBe(ids.prodA);
      expect(items[1]?.priceMax).toBe(300000);

      expect(items[2]?.id).toBe(ids.prodD);
      expect(items[2]?.priceMax).toBe(180000);

      expect(items[3]?.id).toBe(ids.prodC);
      expect(items[3]?.priceMax).toBe(100000);
    });

    it("verifies catalog.list with manual collection pagination: page 1 returns first 2 items by position", async () => {
      const res = await callRpc("storefront/catalog/list", {
        collection: slugs.manualCol,
        limit: 2,
        page: 1,
      });

      expect(res?.status).toBe(200);
      const data = await res?.json();
      expect(data.json.total).toBe(4); // 4 active products, draft excluded
      expect(data.json.totalPages).toBe(2);
      expect(data.json.page).toBe(1);

      const items = data.json.items;
      expect(items.length).toBe(2);
      // Position 0 = Prod B, Position 1 = Prod A
      expect(items[0]?.id).toBe(ids.prodB);
      expect(items[1]?.id).toBe(ids.prodA);
    });

    it("verifies catalog.list with manual collection pagination: page 2 returns next 2 items with correct offset", async () => {
      const res = await callRpc("storefront/catalog/list", {
        collection: slugs.manualCol,
        limit: 2,
        page: 2,
      });

      expect(res?.status).toBe(200);
      const data = await res?.json();
      expect(data.json.total).toBe(4);
      expect(data.json.page).toBe(2);

      const items = data.json.items;
      expect(items.length).toBe(2);
      // Position 2 = Prod C, Position 3 = Prod D
      expect(items[0]?.id).toBe(ids.prodC);
      expect(items[1]?.id).toBe(ids.prodD);
    });

    it("verifies collections/bySlug for manual collection returns items in exact position order", async () => {
      const res = await callRpc("storefront/collections/bySlug", {
        slug: slugs.manualCol,
        limit: 10,
        page: 1,
      });

      expect(res?.status).toBe(200);
      const data = await res?.json();
      expect(data.json.slug).toBe(slugs.manualCol);
      expect(data.json.title).toBe("Bộ sưu tập Tết Giáp Thìn");
      expect(data.json.products.total).toBe(4);

      const items = data.json.products.items;
      expect(items.length).toBe(4);
      expect(items.map((i: any) => i.id)).toEqual([
        ids.prodB, // pos 0
        ids.prodA, // pos 1
        ids.prodC, // pos 2
        ids.prodD, // pos 3
      ]);
    });

    it("verifies available flag reflects live inventory levels (quantity > 0)", async () => {
      const res = await callRpc("storefront/catalog/list", {
        collection: slugs.manualCol,
        limit: 10,
      });

      expect(res?.status).toBe(200);
      const data = await res?.json();
      const prodA = data.json.items.find((i: any) => i.id === ids.prodA);
      const prodC = data.json.items.find((i: any) => i.id === ids.prodC);

      // Prod A has qty 10 on varA1 -> available: true
      expect(prodA?.available).toBe(true);
      // Prod C has qty 0 on varC1 -> available: false
      expect(prodC?.available).toBe(false);
    });

    it("verifies catalog.bySlug returns exact optionValues from product_variant_option_values relational table", async () => {
      const res = await callRpc("storefront/catalog/bySlug", {
        slug: slugs.prodA,
      });

      expect(res?.status).toBe(200);
      const data = await res?.json();
      expect(data.json.id).toBe(ids.prodA);
      expect(data.json.slug).toBe(slugs.prodA);

      const variants = data.json.variants;
      expect(variants.length).toBe(2);

      const var1 = variants.find((v: any) => v.id === ids.varA1);
      const var2 = variants.find((v: any) => v.id === ids.varA2);

      expect(var1?.optionValues).toEqual({
        "Màu sắc": "Lụa đỏ",
        "Kích cỡ": "S",
      });
      expect(var2?.optionValues).toEqual({
        "Màu sắc": "Lụa đỏ",
        "Kích cỡ": "M",
      });
    });
  },
);
