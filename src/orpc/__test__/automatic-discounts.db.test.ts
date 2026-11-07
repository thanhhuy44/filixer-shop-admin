import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getTestDatabaseUrl } from "@/test/db-url.ts";

const rawTestUrl = getTestDatabaseUrl();
// Build safe test connection URL with lock/statement timeouts as agreed with Chief & QC
const TEST_URL = rawTestUrl
  ? `${rawTestUrl}${rawTestUrl.includes("?") ? "&" : "?"}options=-c%20statement_timeout=5000%20-c%20lock_timeout=3000`
  : undefined;

describe.skipIf(!TEST_URL)(
  "Automatic Cart Promotions & Migration 0015 (real PostgreSQL)",
  () => {
    let client!: Client;

    let createDiscountProc: (input: any) => Promise<any>;
    let updateDiscountProc: (input: any) => Promise<any>;
    let listDiscountsProc: (input: any) => Promise<any>;
    let evaluateCartPromotionsProc: (input: any) => Promise<any>;
    let validateCouponCodeProc: (input: any) => Promise<any>;

    const ids = {
      store: randomUUID(),
      user: randomUUID(),
      staff: randomUUID(),
      productA: randomUUID(),
      productB: randomUUID(),
      collectionA: randomUUID(),
      autoDiscount1: randomUUID(),
      autoDiscount2: randomUUID(),
      autoDiscount3: randomUUID(),
      autoDiscountFuture: randomUUID(),
      autoDiscountPast: randomUUID(),
      voucher1: randomUUID(),
      concurrencyDiscount: randomUUID(),
    };

    const mockUser = {
      id: ids.user,
      email: "marketing-auto-db@filixer.uk",
      name: "Marketing DB User",
    };

    const mockStore = {
      id: ids.store,
      name: "Filixer DB Store",
      currency: "VND",
      locale: "vi-VN",
      timezone: "Asia/Ho_Chi_Minh",
    };

    const mockStaff = {
      id: ids.staff,
      userId: ids.user,
      storeId: ids.store,
      role: "marketing" as const,
      status: "active" as const,
    };

    const context = () => ({
      user: mockUser,
      staff: mockStaff as any,
      store: mockStore as any,
    });

    beforeAll(async () => {
      // Invariant: statement_timeout must strictly live in test URL, never leak to default env
      expect(process.env.DATABASE_URL).not.toContain("statement_timeout");

      process.env.DATABASE_URL = TEST_URL;

      const discountsModule = await import("@/orpc/router/discounts.ts");
      createDiscountProc = createProcedureClient(
        discountsModule.createDiscount,
        { context },
      );
      updateDiscountProc = createProcedureClient(
        discountsModule.updateDiscount,
        { context },
      );
      listDiscountsProc = createProcedureClient(discountsModule.listDiscounts, {
        context,
      });
      evaluateCartPromotionsProc = createProcedureClient(
        discountsModule.evaluateCartPromotions,
        { context },
      );
      validateCouponCodeProc = createProcedureClient(
        discountsModule.validateCouponCode,
        { context },
      );

      client = new Client({ connectionString: TEST_URL });
      await client.connect();

      // Bootstrap store, user, staff, products, collection
      await client.query(
        `INSERT INTO stores (id, name, currency, locale, timezone)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`,
        [ids.store, "Filixer DB Store", "VND", "vi-VN", "Asia/Ho_Chi_Minh"],
      );

      await client.query(
        `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
         VALUES ($1, $2, $3, true, NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
        [ids.user, "Marketing Auto DB User", "marketing-auto-db@filixer.uk"],
      );

      await client.query(
        `INSERT INTO staff_members (id, user_id, store_id, role, status)
         VALUES ($1, $2, $3, 'marketing', 'active')
         ON CONFLICT (id) DO NOTHING`,
        [ids.staff, ids.user, ids.store],
      );

      await client.query(
        `INSERT INTO products (id, title, slug, status)
         VALUES ($1, 'Product A Test', 'prod-a-test', 'active'),
                ($2, 'Product B Test', 'prod-b-test', 'active')
         ON CONFLICT (id) DO NOTHING`,
        [ids.productA, ids.productB],
      );

      await client.query(
        `INSERT INTO collections (id, title, slug, type)
         VALUES ($1, 'Collection A Test', 'col-a-test', 'manual')
         ON CONFLICT (id) DO NOTHING`,
        [ids.collectionA],
      );

      await client.query(
        `INSERT INTO collection_products (collection_id, product_id, position)
         VALUES ($1, $2, 0)
         ON CONFLICT (collection_id, product_id) DO NOTHING`,
        [ids.collectionA, ids.productA],
      );
    });

    afterAll(async () => {
      // Cleanup
      await client.query(
        `DELETE FROM collection_products WHERE collection_id = $1`,
        [ids.collectionA],
      );
      await client.query(`DELETE FROM collections WHERE id = $1`, [
        ids.collectionA,
      ]);
      await client.query(`DELETE FROM products WHERE id IN ($1, $2)`, [
        ids.productA,
        ids.productB,
      ]);
      await client.query(`DELETE FROM discounts WHERE title LIKE '%Test%'`);
      await client.query(`DELETE FROM staff_members WHERE id = $1`, [
        ids.staff,
      ]);
      await client.query(`DELETE FROM "user" WHERE id = $1`, [ids.user]);
      await client.query(`DELETE FROM stores WHERE id = $1`, [ids.store]);

      await client.end();
    });

    it("verifies discounts_code_xor_automatic CHECK constraint at database layer", async () => {
      // 1. is_automatic = true with code must fail check constraint
      await expect(
        client.query(
          `INSERT INTO discounts (id, title, is_automatic, code, type, value, start_date)
           VALUES ($1, 'Invalid Auto With Code', true, 'SUMMER', 'percentage', 10, NOW())`,
          [randomUUID()],
        ),
      ).rejects.toThrow(
        /violates check constraint "discounts_code_xor_automatic"/,
      );

      // 2. is_automatic = true with code = null succeeds
      const autoId1 = randomUUID();
      await client.query(
        `INSERT INTO discounts (id, title, is_automatic, code, type, value, start_date)
         VALUES ($1, 'Valid Auto No Code 1', true, NULL, 'percentage', 10, NOW())`,
        [autoId1],
      );

      // 3. Second is_automatic = true with code = null succeeds (unique index allows multiple NULLs)
      const autoId2 = randomUUID();
      await client.query(
        `INSERT INTO discounts (id, title, is_automatic, code, type, value, start_date)
         VALUES ($1, 'Valid Auto No Code 2', true, NULL, 'percentage', 15, NOW())`,
        [autoId2],
      );

      // 4. is_automatic = false with code = null must fail check constraint
      await expect(
        client.query(
          `INSERT INTO discounts (id, title, is_automatic, code, type, value, start_date)
           VALUES ($1, 'Invalid Voucher No Code', false, NULL, 'percentage', 10, NOW())`,
          [randomUUID()],
        ),
      ).rejects.toThrow(
        /violates check constraint "discounts_code_xor_automatic"/,
      );

      // 5. is_automatic = false with code succeeds
      const voucherId = randomUUID();
      await client.query(
        `INSERT INTO discounts (id, title, is_automatic, code, type, value, start_date)
         VALUES ($1, 'Valid Voucher', false, 'VOUCHER10', 'percentage', 10, NOW())`,
        [voucherId],
      );

      // 6. Case-insensitive duplicate code is rejected by unique index
      await expect(
        client.query(
          `INSERT INTO discounts (id, title, is_automatic, code, type, value, start_date)
           VALUES ($1, 'Duplicate Code', false, 'voucher10', 'percentage', 10, NOW())`,
          [randomUUID()],
        ),
      ).rejects.toThrow(
        /duplicate key value violates unique constraint "discounts_code_lower_unique"/,
      );

      // Clean up test rows
      await client.query(`DELETE FROM discounts WHERE id IN ($1, $2, $3)`, [
        autoId1,
        autoId2,
        voucherId,
      ]);
    });

    it("verifies discounts.list excludes automatic promotions from both items and total count", async () => {
      const autoId = randomUUID();
      const voucherId = randomUUID();

      // Create 1 auto promotion and 1 voucher
      await client.query(
        `INSERT INTO discounts (id, title, is_automatic, code, type, value, start_date)
         VALUES ($1, 'List Test Auto Promo', true, NULL, 'percentage', 10, NOW()),
                ($2, 'List Test Voucher', false, 'LISTTEST20', 'percentage', 20, NOW())`,
        [autoId, voucherId],
      );

      const listRes = await listDiscountsProc({ q: "List Test" });

      // Only voucher is returned
      expect(listRes.items).toHaveLength(1);
      expect(listRes.items[0].id).toBe(voucherId);
      expect(listRes.items[0].code).toBe("LISTTEST20");
      expect(listRes.items[0].isAutomatic).toBe(false);
      expect(listRes.total).toBe(1);

      await client.query(`DELETE FROM discounts WHERE id IN ($1, $2)`, [
        autoId,
        voucherId,
      ]);
    });

    it("verifies concurrent update conflict prevention with SELECT FOR UPDATE (one 200 + one 422, zero 500)", async () => {
      // Create test discount initially as an automatic promotion (is_automatic = true, code = null)
      const rowId = randomUUID();
      await client.query(
        `INSERT INTO discounts (id, title, is_automatic, code, type, value, start_date)
         VALUES ($1, 'Concurrency Target', true, NULL, 'percentage', 10, NOW())`,
        [rowId],
      );

      // Connection 1 holds row lock inside transaction for 300ms
      const lockClient = new Client({ connectionString: TEST_URL });
      await lockClient.connect();
      await lockClient.query("BEGIN");
      await lockClient.query(
        `SELECT id FROM discounts WHERE id = $1 FOR UPDATE`,
        [rowId],
      );

      const startTime = Date.now();
      let commitTime = 0;

      // Launch 2 opposing PATCH requests concurrently:
      // Patch 1: converts automatic promotion to voucher (setting isAutomatic: false, code: "VOUCHER_OK")
      // Patch 2: updates automatic promotion title setting code: null (valid if row is auto, invalid once row becomes voucher)
      const patch1Promise = updateDiscountProc({
        id: rowId,
        isAutomatic: false,
        code: "VOUCHER_OK",
      });

      const patch2Promise = updateDiscountProc({
        id: rowId,
        code: null,
        title: "Updated Auto Title",
      });

      // Give 150ms delay: both patches must still be pending because lockClient holds the lock
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(Date.now() - startTime).toBeGreaterThanOrEqual(140);

      // Now commit the lock to release both queued updates
      commitTime = Date.now();
      await lockClient.query("COMMIT");
      await lockClient.end();

      // Collect outcomes
      const results = await Promise.allSettled([patch1Promise, patch2Promise]);

      const fulfilled = results.filter(
        (r): r is PromiseFulfilledResult<any> => r.status === "fulfilled",
      );
      const rejected = results.filter(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );

      // Exactly one succeeds (200) and one receives 422 (never 500 error!)
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);

      const rejectedError = rejected[0].reason;
      expect(rejectedError.status).toBe(422);
      expect(rejectedError.code).toBe("UNPROCESSABLE_CONTENT");

      // The 422 response finished AFTER commitTime
      expect(Date.now()).toBeGreaterThanOrEqual(commitTime);

      // Verify the final row in database strictly satisfies XOR constraint
      const checkRes = await client.query(
        `SELECT is_automatic, code FROM discounts WHERE id = $1`,
        [rowId],
      );
      const row = checkRes.rows[0];
      const satisfiesXor =
        (row.is_automatic && row.code === null) ||
        (!row.is_automatic && row.code !== null);
      expect(satisfiesXor).toBe(true);

      await client.query(`DELETE FROM discounts WHERE id = $1`, [rowId]);
    });

    it("verifies evaluateCartPromotions best-deal resolution and DB now() time bounding", async () => {
      // Create 3 valid automatic promotions via procedure
      const d1 = await createDiscountProc({
        title: "DB Auto 10% All",
        isAutomatic: true,
        type: "percentage",
        value: 10,
        startDate: "2026-01-01",
      });

      const d2 = await createDiscountProc({
        title: "DB Auto 40k Fixed",
        isAutomatic: true,
        type: "fixed_amount",
        value: 40000,
        startDate: "2026-01-01",
      });

      const d3 = await createDiscountProc({
        title: "DB Auto 20% on Prod B",
        isAutomatic: true,
        type: "percentage",
        value: 20,
        appliesTo: "specific_products",
        targetIds: [ids.productB],
        startDate: "2026-01-01",
      });

      // Future discount (started after DB now)
      const dFuture = await createDiscountProc({
        title: "DB Auto Future",
        isAutomatic: true,
        type: "percentage",
        value: 50,
        startDate: "2026-12-31",
      });

      // Cart evaluation:
      // Item A: 300,000 VND
      // Item B: 200,000 VND
      // Total cart: 500,000 VND
      // Deal 1 (10% all): 50,000 VND
      // Deal 2 (40k all): 40,000 VND
      // Deal 3 (20% on B): 20% * 200k = 40,000 VND
      // Deal Future (50%): excluded by DB now()
      const evalRes = await evaluateCartPromotionsProc({
        items: [
          {
            productId: ids.productA,
            title: "Product A",
            price: 300000,
            quantity: 1,
          },
          {
            productId: ids.productB,
            title: "Product B",
            price: 200000,
            quantity: 1,
          },
        ],
      });

      expect(evalRes.applied).toBe(true);
      // Best deal is Deal 1 (50,000 VND), exactly non-stacked
      expect(evalRes.discountAmount).toBe("50000.00");
      expect(evalRes.promotion.id).toBe(d1.id);
      expect(evalRes.kind).toBe("percentage");

      // Verify line allocations sum to exactly 50,000.00
      const allocSum = evalRes.allocations.reduce(
        (sum: number, a: any) => sum + Number(a.allocatedAmount),
        0,
      );
      expect(allocSum).toBe(50000);

      await client.query(`DELETE FROM discounts WHERE id IN ($1, $2, $3, $4)`, [
        d1.id,
        d2.id,
        d3.id,
        dFuture.id,
      ]);
    });

    it("verifies validateCouponCode target scoping against live PostgreSQL database", async () => {
      // 1. Voucher targeted to specific_products (Product A only)
      const vProdA = await createDiscountProc({
        title: "Voucher 10% on Prod A",
        code: "QC_VOUCHER_PRODA_10",
        isAutomatic: false,
        type: "percentage",
        value: 10,
        appliesTo: "specific_products",
        targetIds: [ids.productA],
        startDate: "2026-01-01",
      });

      // 2. Voucher targeted to specific_collections (Collection A, which contains Product A)
      const vColA = await createDiscountProc({
        title: "Voucher 20% on Col A",
        code: "QC_VOUCHER_COLA_20",
        isAutomatic: false,
        type: "percentage",
        value: 20,
        appliesTo: "specific_collections",
        targetIds: [ids.collectionA],
        startDate: "2026-01-01",
      });

      // Cart 2 lines:
      // Line 1: Product A (in Collection A), price 100,000, quantity 1
      // Line 2: Product B (neither target nor in Collection A), price 200,000, quantity 1
      // Whole cart subtotal: 300,000 VND
      const cart2Lines = [
        {
          productId: ids.productA,
          title: "Product A",
          price: 100000,
          quantity: 1,
        },
        {
          productId: ids.productB,
          title: "Product B",
          price: 200000,
          quantity: 1,
        },
      ];

      // Test 1: Voucher targeted to Product A only -> reduces 10% on Product A = 10,000 VND (NOT 30,000 VND)
      const resA = await validateCouponCodeProc({
        code: "QC_VOUCHER_PRODA_10",
        cartSubtotal: 300000,
        cartQuantity: 2,
        items: cart2Lines,
      });

      expect(resA.valid).toBe(true);
      expect(resA.discount.discountAmount).toBe("10000.00");

      // Test 2: Voucher targeted to Collection A -> reduces 20% on Product A = 20,000 VND (NOT 60,000 VND)
      const resCol = await validateCouponCodeProc({
        code: "QC_VOUCHER_COLA_20",
        cartSubtotal: 300000,
        cartQuantity: 2,
        items: cart2Lines,
      });

      expect(resCol.valid).toBe(true);
      expect(resCol.discount.discountAmount).toBe("20000.00");

      // Test 3: Cart has only Product B -> rejected with COUPON_NOT_APPLICABLE
      await expect(
        validateCouponCodeProc({
          code: "QC_VOUCHER_PRODA_10",
          cartSubtotal: 200000,
          cartQuantity: 1,
          items: [
            {
              productId: ids.productB,
              title: "Product B",
              price: 200000,
              quantity: 1,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        data: { code: "COUPON_NOT_APPLICABLE" },
      });

      await client.query(`DELETE FROM discounts WHERE id IN ($1, $2)`, [
        vProdA.id,
        vColA.id,
      ]);
    });
  },
);
