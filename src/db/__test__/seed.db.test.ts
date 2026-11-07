import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getTestDatabaseUrl } from "@/test/db-url.ts";

const TEST_URL = getTestDatabaseUrl();
const STOREFRONT_KEY = "test-storefront-secret-key-min-32-chars-long";

describe.skipIf(!TEST_URL)(
  "database seeder (real PostgreSQL idempotency)",
  () => {
    let pgClient: Client | undefined;
    const marker = `test-seed-${randomUUID().slice(0, 8)}`;
    const testOwnerEmail = `${marker}@filixer.test`;
    const testOwnerPassword = "SeedOwner-2026!";
    const testOwnerName = "Test Seeder Owner";
    const testStoreName = `Store ${marker}`;

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL;
      process.env.STOREFRONT_API_KEY = STOREFRONT_KEY;
      const client = new Client({ connectionString: TEST_URL });
      await client.connect();
      pgClient = client;
    });

    afterAll(async () => {
      if (pgClient) {
        // Clean up seeded user and accounts created by better-auth
        await pgClient.query(`DELETE FROM "user" WHERE email = $1`, [
          testOwnerEmail,
        ]);
        await pgClient.end();
      }
    });

    it("proves idempotent initial owner creation: running seed twice creates no duplicate user or staff", async () => {
      const { seed } = await import("@/db/seed.ts");
      const { auth } = await import("@/lib/auth.ts");

      // Lần 1: Chạy seed lần đầu
      const run1 = await seed({
        ownerEmail: testOwnerEmail,
        ownerPassword: testOwnerPassword,
        ownerName: testOwnerName,
        storeName: testStoreName,
      });

      expect(run1.createdNewUser).toBe(true);
      expect(run1.storeId).toBeDefined();
      expect(run1.locationId).toBeDefined();
      expect(run1.userId).toBeDefined();
      expect(run1.staffId).toBeDefined();
      expect(run1.seededProducts).toBe(3);
      expect(run1.seededVariants).toBe(36);

      // Verify 1 user in DB
      const userRes1 = await pgClient!.query(
        `SELECT id, name, email FROM "user" WHERE email = $1`,
        [testOwnerEmail],
      );
      expect(userRes1.rows.length).toBe(1);

      // Verify staff_members has role = 'owner'
      const staffRes1 = await pgClient!.query(
        `SELECT id, role, status FROM staff_members WHERE user_id = $1 AND store_id = $2`,
        [run1.userId, run1.storeId],
      );
      expect(staffRes1.rows.length).toBe(1);
      expect(staffRes1.rows[0].role).toBe("owner");
      expect(staffRes1.rows[0].status).toBe("active");

      // Verify that better-auth password authentication works with the seeded password
      const signInRes = await auth.api.signInEmail({
        body: {
          email: testOwnerEmail,
          password: testOwnerPassword,
        },
      });
      expect(signInRes.user).toBeDefined();
      expect(signInRes.user.email).toBe(testOwnerEmail);

      // Lần 2: Chạy seed lần thứ hai với cùng tham số
      const run2 = await seed({
        ownerEmail: testOwnerEmail,
        ownerPassword: testOwnerPassword,
        ownerName: testOwnerName,
        storeName: testStoreName,
      });

      expect(run2.createdNewUser).toBe(false);
      expect(run2.storeId).toBe(run1.storeId);
      expect(run2.locationId).toBe(run1.locationId);
      expect(run2.userId).toBe(run1.userId);
      expect(run2.staffId).toBe(run1.staffId);
      expect(run2.seededProducts).toBe(3);
      expect(run2.seededVariants).toBe(36);

      // Assert: User count must still be exactly 1 (no duplicate user created)
      const userRes2 = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM "user" WHERE email = $1`,
        [testOwnerEmail],
      );
      expect(userRes2.rows[0].cnt).toBe(1);

      // Assert: Staff record count must still be exactly 1 with role owner
      const staffRes2 = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM staff_members WHERE user_id = $1 AND store_id = $2`,
        [run1.userId, run1.storeId],
      );
      expect(staffRes2.rows[0].cnt).toBe(1);

      // Assert: Seeded Áo Dài products count is exactly 3 (no duplicate products)
      const prodRes = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM products WHERE slug IN ('ao-dai-truyen-thong', 'ao-dai-cach-tan', 'ao-dai-gam')`,
      );
      expect(prodRes.rows[0].cnt).toBe(3);

      // Assert: Variants count for seeded products is exactly 36 (12 variants x 3 products)
      const varRes = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM product_variants pv
         JOIN products p ON pv.product_id = p.id
         WHERE p.slug IN ('ao-dai-truyen-thong', 'ao-dai-cach-tan', 'ao-dai-gam')`,
      );
      expect(varRes.rows[0].cnt).toBe(36);

      // Assert: Junction table product_variant_option_values has exactly 72 links (36 variants x 2 options)
      const junctionRes = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM product_variant_option_values pvov
         JOIN product_variants pv ON pvov.variant_id = pv.id
         JOIN products p ON pv.product_id = p.id
         WHERE p.slug IN ('ao-dai-truyen-thong', 'ao-dai-cach-tan', 'ao-dai-gam')`,
      );
      expect(junctionRes.rows[0].cnt).toBe(72);

      // Assert: Collection 'ao-dai-tet' exists and has 3 linked products
      const colRes = await pgClient!.query(
        `SELECT id, is_published FROM collections WHERE slug = 'ao-dai-tet'`,
      );
      expect(colRes.rows.length).toBe(1);
      expect(colRes.rows[0].is_published).toBe(true);

      const colProdRes = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM collection_products WHERE collection_id = $1`,
        [colRes.rows[0].id],
      );
      expect(colProdRes.rows[0].cnt).toBe(3);
    }, 25000);

    it("verifies seeded catalog queries cleanly through storefront router (RPCHandler integration)", async () => {
      const { RPCHandler } = await import("@orpc/server/fetch");
      const routerModule = await import("@/orpc/router/index.ts");

      const handler = new RPCHandler(routerModule.default);
      const callRpc = async (path: string, body: Record<string, any> = {}) => {
        const req = new Request(`http://localhost:3000/api/rpc/${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-storefront-key": STOREFRONT_KEY,
          },
          body: JSON.stringify({ json: body }),
        });
        const res = await handler.handle(req, {
          prefix: "/api/rpc",
          context: {
            headers: req.headers,
          },
        });
        if (!res.matched) {
          throw new Error(`RPC route did not match: ${path}`);
        }
        const data = await res.response.json();
        return { status: res.response.status, body: data.json ?? data };
      };

      // 1. storefront/catalog/list returns the seeded Áo Dài products
      const listRes = await callRpc("storefront/catalog/list", {
        page: 1,
        limit: 10,
        sort: "newest",
      });
      expect(listRes.status).toBe(200);
      const items = listRes.body.items as Array<any>;
      const seededItems = items.filter((item) =>
        ["ao-dai-truyen-thong", "ao-dai-cach-tan", "ao-dai-gam"].includes(
          item.slug,
        ),
      );
      expect(seededItems.length).toBe(3);

      for (const item of seededItems) {
        expect(item.colors).toEqual(["Đỏ nhung", "Xanh ngọc", "Trắng sen"]);
        expect(item.available).toBe(true);
        expect(item.thumbnailUrl).toBeTruthy();
        expect(item.thumbnailUrl.startsWith("https://")).toBe(true);
        expect(item.hoverImageUrl).toBeTruthy();
      }

      // 2. storefront/catalog/bySlug returns full detail with optionValues & positive stock
      const detailRes = await callRpc("storefront/catalog/bySlug", {
        slug: "ao-dai-truyen-thong",
      });
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.title).toBe("Áo Dài Truyền Thống");
      expect(detailRes.body.options).toHaveLength(2);
      expect(detailRes.body.variants).toHaveLength(12);

      for (const variant of detailRes.body.variants) {
        expect(variant.available).toBe(true);
        expect(variant.optionValues).toBeDefined();
        expect(variant.optionValues["Màu sắc"]).toBeDefined();
        expect(variant.optionValues["Kích cỡ"]).toBeDefined();
      }

      // 3. storefront/collections/bySlug returns manual collection with 3 products
      const colRes = await callRpc("storefront/collections/bySlug", {
        slug: "ao-dai-tet",
        page: 1,
        limit: 10,
      });
      expect(colRes.status).toBe(200);
      expect(colRes.body.title).toBe("Bộ Sưu Tập Áo Dài Tết");
      expect(colRes.body.products.items).toHaveLength(3);
    });

    it("proves full demo parity seed (TASK-11.1): 50 products, 10 collections, 100 orders, 3 warehouses", async () => {
      const { drizzle } = await import("drizzle-orm/node-postgres");
      const { migrate } = await import("drizzle-orm/node-postgres/migrator");
      const { seed } = await import("@/db/seed.ts");
      const schema = await import("@/db/schema.ts");

      // Create an isolated database specifically for parity verification so shared TEST_URL stays pristine
      const parityDbName = `qc_seed_parity_${randomUUID().slice(0, 8)}`;
      await pgClient!.query(`CREATE DATABASE "${parityDbName}";`);

      const parityUrl = new URL(TEST_URL!);
      parityUrl.pathname = `/${parityDbName}`;
      const parityDbUrl = parityUrl.toString();

      const parityClient = new Client({ connectionString: parityDbUrl });
      await parityClient.connect();
      const parityDb = drizzle(parityClient, { schema });

      try {
        await migrate(parityDb, { migrationsFolder: "./drizzle" });

        const runParity = await seed({
          ownerEmail: testOwnerEmail,
          ownerPassword: testOwnerPassword,
          withDemoParity: true,
          database: parityDb,
        });

        expect(runParity.totalProducts).toBe(53); // 3 original Ao Dai + 50 demo products
        expect(runParity.totalOrders).toBe(100);

        // Verify warehouses in isolated parity DB
        const locRes = await parityClient.query(
          `SELECT count(*)::int as count FROM locations WHERE is_active = true`,
        );
        expect(locRes.rows[0].count).toBeGreaterThanOrEqual(3);

        // Verify collections in isolated parity DB
        const colRes = await parityClient.query(
          `SELECT count(*)::int as count FROM collections`,
        );
        expect(colRes.rows[0].count).toBeGreaterThanOrEqual(10);

        // Verify orders in isolated parity DB
        const ordRes = await parityClient.query(
          `SELECT count(*)::int as count FROM orders WHERE order_number LIKE 'ORD-%'`,
        );
        expect(ordRes.rows[0].count).toBeGreaterThanOrEqual(100);

        // Verify order items in isolated parity DB
        const itemRes = await parityClient.query(
          `SELECT count(*)::int as count FROM order_items`,
        );
        expect(itemRes.rows[0].count).toBeGreaterThanOrEqual(100);
      } finally {
        await parityClient.end();
        await pgClient!.query(`DROP DATABASE IF EXISTS "${parityDbName}";`);
      }
    }, 30000);
  },
);
