import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { describe, expect, it } from "vitest";

import * as schema from "@/db/schema.ts";
import { products, productVariants } from "@/db/schema.ts";
import { buildProductListConditions } from "@/orpc/router/products.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

const testUrl = getTestDatabaseUrl();

/**
 * Real-PostgreSQL guard for the `products.listProducts` 500 when `q` is not
 * empty (found during the Phase 14 gate, pre-existing since TASK-2.2).
 *
 * The raw `sql` fragment rendered `productVariants` columns as
 * `"products"."product_id"`, so the EXISTS subquery referenced a column that
 * does not exist. A mocked query cannot catch that — only executing the exact
 * conditions against a database can. This test runs the production builder on a
 * scratch DB and covers title match, variant-SKU match and the `q = ""` case.
 */
describe.skipIf(!testUrl)(
  "products.listProducts search conditions (real PostgreSQL)",
  () => {
    it("matches title and variant SKU for non-empty q, and keeps q='' unfiltered", async () => {
      if (!testUrl) throw new Error("QC_TEST_DATABASE_URL is required");

      const pool = new Pool({ connectionString: testUrl });
      const database = drizzle(pool, { schema });

      const productId = crypto.randomUUID();
      const otherId = crypto.randomUUID();
      const variantId = crypto.randomUUID();
      // Other DB tests may leave products behind; every assertion below is
      // scoped to this random token so the suite stays order-independent.
      const token = `sfx${productId.slice(0, 8)}`;

      const search = async (q: string): Promise<string[]> => {
        const conditions = buildProductListConditions(
          { status: "all", q },
          database,
        );
        const where = conditions.length > 0 ? and(...conditions) : undefined;
        // Same path as the handler: `db.query.products.findMany` re-renders the
        // raw fragment with its own table aliases, which is where the broken
        // `"products"."product_id"` column came from.
        const rows = await database.query.products.findMany({
          where,
          columns: { id: true },
        });

        return rows.map((row) => row.id);
      };

      try {
        await database.insert(products).values([
          {
            id: productId,
            title: `Ao Dai ${token}`,
            slug: `search-ao-${productId}`,
          },
          {
            id: otherId,
            title: `Quần Jean ${otherId.slice(0, 8)}`,
            slug: `search-jean-${otherId}`,
          },
        ]);
        await database.insert(productVariants).values({
          id: variantId,
          productId,
          title: "S-M",
          sku: `SKU-${token}-S`,
          price: "199000.00",
        });

        const byTitle = await search(token);
        expect(byTitle).toContain(productId);
        expect(byTitle).not.toContain(otherId);
        const bySku = await search(`sku-${token}`);
        expect(bySku).toEqual([productId]);
        await expect(search(`nope-${token}`)).resolves.toEqual([]);

        const all = await search("");
        expect(all).toEqual(expect.arrayContaining([productId, otherId]));
      } finally {
        await database
          .delete(productVariants)
          .where(eq(productVariants.id, variantId));
        await database
          .delete(products)
          .where(inArray(products.id, [productId, otherId]));
        await pool.end();
      }
    });
  },
);
