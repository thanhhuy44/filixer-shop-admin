import { and, eq, inArray, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { describe, expect, it } from "vitest";

import * as schema from "@/db/schema.ts";
import {
  collections,
  customers,
  orders,
  productMedia,
  products,
  productVariants,
} from "@/db/schema.ts";
import { buildInventoryImageUrlSubquery } from "@/orpc/router/inventory.ts";
import { buildProductListConditions } from "@/orpc/router/products.ts";
import { unaccentIlike } from "@/orpc/search.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

const testUrl = getTestDatabaseUrl();

/**
 * TASK-15.1 — accent-insensitive search on real PostgreSQL.
 *
 * The migration `0018_enable-unaccent` installs the `unaccent` extension, and
 * every search surface now compares `unaccent(column) ILIKE unaccent(pattern)`.
 * A mocked query cannot prove the extension/expression works, so this test seeds
 * accented Vietnamese rows on a scratch DB and exercises the production
 * condition builders.
 *
 * Also guards the `inventory` image subquery refactor: it must prefer the
 * variant's own image over a product-level one without raw table interpolation.
 */
describe.skipIf(!testUrl)(
  "search unaccent & SQL safety (real PostgreSQL)",
  () => {
    it("matches unaccented queries against accented products, collections, customers and orders", async () => {
      if (!testUrl) throw new Error("QC_TEST_DATABASE_URL is required");

      const pool = new Pool({ connectionString: testUrl });
      const database = drizzle(pool, { schema });

      const productId = crypto.randomUUID();
      const decoyProductId = crypto.randomUUID();
      const variantId = crypto.randomUUID();
      const collectionId = crypto.randomUUID();
      const customerId = crypto.randomUUID();
      const orderId = crypto.randomUUID();
      const token = `una${productId.slice(0, 8)}`;

      try {
        await database.insert(products).values([
          {
            id: productId,
            title: "Áo Dài Cách Tân",
            slug: `unaccent-ao-${token}`,
          },
          {
            id: decoyProductId,
            title: "Quần Jean",
            slug: `unaccent-jean-${token}`,
          },
        ]);
        await database.insert(productVariants).values({
          id: variantId,
          productId,
          title: "S-M",
          sku: `S-M-M-DO-${token}`,
          price: "199000.00",
        });

        // Same path as `listProducts`: conditions run through the relational
        // query builder, where the old raw SQL fragment broke (#199).
        const productConditions = buildProductListConditions(
          { status: "all", q: "ao" },
          database,
        );
        const productRows = await database.query.products.findMany({
          where: and(...productConditions),
          columns: { id: true },
        });
        const productIds = productRows.map((row) => row.id);

        expect(productIds).toContain(productId);
        expect(productIds).not.toContain(decoyProductId);

        const skuConditions = buildProductListConditions(
          { status: "all", q: `m-do-${token}` },
          database,
        );
        const skuRows = await database.query.products.findMany({
          where: and(...skuConditions),
          columns: { id: true },
        });
        expect(skuRows.map((row) => row.id)).toEqual([productId]);

        await database.insert(collections).values({
          id: collectionId,
          title: "Áo Dài Bộ Sưu Tập",
          slug: `unaccent-collection-${token}`,
        });
        const collectionRows = await database
          .select({ id: collections.id })
          .from(collections)
          .where(
            and(
              eq(collections.id, collectionId),
              unaccentIlike(collections.title, "%ao dai%"),
            ),
          );
        expect(collectionRows).toHaveLength(1);

        await database.insert(customers).values({
          id: customerId,
          firstName: "Ánh",
          lastName: "Đào",
        });
        const customerRows = await database
          .select({ id: customers.id })
          .from(customers)
          .where(
            and(
              eq(customers.id, customerId),
              or(
                unaccentIlike(customers.firstName, "%anh%"),
                unaccentIlike(customers.lastName, "%dao%"),
                unaccentIlike(
                  sql`concat(${customers.firstName}, ' ', ${customers.lastName})`,
                  "%anh dao%",
                ),
              ),
            ),
          );
        expect(customerRows).toHaveLength(1);

        await database.insert(orders).values({
          id: orderId,
          orderNumber: `#UNA-${token}`,
          customerId,
          customerName: "Nguyễn Áo",
          subtotalPrice: "100000.00",
          totalPrice: "100000.00",
          paymentMethod: "cod",
          shippingAddress: "1 Đường Test, Quận 1",
        });
        const orderRows = await database
          .select({ id: orders.id })
          .from(orders)
          .where(
            and(
              eq(orders.id, orderId),
              unaccentIlike(orders.customerName, "%nguyen ao%"),
            ),
          );
        expect(orderRows).toHaveLength(1);
      } finally {
        await database.delete(orders).where(eq(orders.id, orderId));
        await database.delete(customers).where(eq(customers.id, customerId));
        await database
          .delete(collections)
          .where(eq(collections.id, collectionId));
        await database
          .delete(productVariants)
          .where(inArray(productVariants.id, [variantId]));
        await database
          .delete(products)
          .where(inArray(products.id, [productId, decoyProductId]));
        await pool.end();
      }
    });

    it("builds the inventory image subquery without raw table interpolation", async () => {
      if (!testUrl) throw new Error("QC_TEST_DATABASE_URL is required");

      const pool = new Pool({ connectionString: testUrl });
      const database = drizzle(pool, { schema });

      const productId = crypto.randomUUID();
      const variantId = crypto.randomUUID();
      const plainVariantId = crypto.randomUUID();
      const token = `inv${productId.slice(0, 8)}`;
      const variantImageUrl = `https://cdn.example.com/products/${token}-variant.webp`;
      const productImageUrl = `https://cdn.example.com/products/${token}-product.webp`;

      const mediaIds = [crypto.randomUUID(), crypto.randomUUID()];

      try {
        await database.insert(products).values({
          id: productId,
          title: `Sản phẩm ${token}`,
          slug: `unaccent-inventory-${token}`,
        });
        await database.insert(productVariants).values([
          {
            id: variantId,
            productId,
            title: "Có ảnh riêng",
            sku: `INV-${token}-A`,
            price: "100000.00",
          },
          {
            id: plainVariantId,
            productId,
            title: "Chỉ ảnh chung",
            sku: `INV-${token}-B`,
            price: "100000.00",
          },
        ]);
        await database.insert(productMedia).values([
          {
            id: mediaIds[0],
            productId,
            variantId,
            url: variantImageUrl,
            position: 1,
          },
          {
            id: mediaIds[1],
            productId,
            url: productImageUrl,
            position: 0,
          },
        ]);

        const imageSubquery = sql<
          string | null
        >`(${buildInventoryImageUrlSubquery(database)})`;

        const [withVariantImage] = await database
          .select({ imageUrl: imageSubquery })
          .from(productVariants)
          .innerJoin(products, eq(productVariants.productId, products.id))
          .where(eq(productVariants.id, variantId));
        expect(withVariantImage.imageUrl).toBe(variantImageUrl);

        const [withProductImage] = await database
          .select({ imageUrl: imageSubquery })
          .from(productVariants)
          .innerJoin(products, eq(productVariants.productId, products.id))
          .where(eq(productVariants.id, plainVariantId));
        expect(withProductImage.imageUrl).toBe(productImageUrl);
      } finally {
        await database
          .delete(productMedia)
          .where(inArray(productMedia.id, mediaIds));
        await database
          .delete(productVariants)
          .where(inArray(productVariants.id, [variantId, plainVariantId]));
        await database.delete(products).where(eq(products.id, productId));
        await pool.end();
      }
    });
  },
);
