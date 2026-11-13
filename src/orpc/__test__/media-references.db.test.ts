import { drizzle } from "drizzle-orm/node-postgres";
import { Client, Pool } from "pg";
import { describe, expect, it } from "vitest";

import * as schema from "@/db/schema.ts";
import {
  collectMediaReferences,
  createDrizzleMediaReferenceQueries,
} from "@/orpc/media-references.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

const testUrl = getTestDatabaseUrl();

/**
 * Real-PostgreSQL guard for the QC major on #192.
 *
 * The unit tests mock `MediaReferenceQueries`, so the SQL never runs in CI: a
 * prefilter that was not a superset could drop an encoded row before the JS
 * matcher saw it and the delete would go through. This test seeds the exact
 * shapes that broke that assumption (`%2E`, `%2F`, a legacy CDN base) and a
 * decoy key, then calls the production queries against a scratch database.
 *
 * Fixture (created and removed inside the test, all ids random):
 *   - product P + product_media row with `...-cover%2Ewebp`
 *   - product_media row with `products%2F<P>%2F...`
 *   - campaign_banner mobile column holding a bare encoded key
 *     (`products/<P>/...-cover%2Ewebp`, no scheme) — TASK-15.2a
 *   - product_media decoys: different key, key only in the query string, and
 *     a `.webp.bak` filename
 *   - collection with the same key under an old CDN base
 *   - campaign_banner with desktop canonical + mobile bare `%2E` (no scheme)
 *
 * Skipped unless `QC_TEST_DATABASE_URL` is set (`bun run test:db`); never points
 * at `shop_admin` because `getTestDatabaseUrl` fails closed.
 */
describe.skipIf(!testUrl)("media reference lookup (real PostgreSQL)", () => {
  it("finds %2E / %2F / legacy-base rows by parsed key and ignores decoys", async () => {
    if (!testUrl) throw new Error("QC_TEST_DATABASE_URL is required");

    const client = new Client({ connectionString: testUrl });
    await client.connect();

    const productId = crypto.randomUUID();
    const decoyProductId = crypto.randomUUID();
    const collectionId = crypto.randomUUID();
    const bannerId = crypto.randomUUID();
    const fileId = crypto.randomUUID();

    const key = `products/${productId}/${fileId}-cover.webp`;
    const canonicalUrl = `https://s3.example.com/filixer-media/${key}`;
    const encodedDotUrl = `https://cdn.example.com/assets/products/${productId}/${fileId}-cover%2Ewebp`;
    const encodedSlashUrl = `https://cdn.example.com/assets/products%2F${productId}%2F${fileId}-cover.webp`;
    // TASK-15.2a: bare key, percent-encoded, no scheme — the shape that parsed
    // to `null` and escaped the guard before the decode pass. Stored in the
    // banner's mobile column, whose canonical spelling is `canonicalUrl` only.
    const bareEncodedUrl = `products/${productId}/${fileId}-cover%2Ewebp`;
    const legacyBaseUrl = `https://old-cdn.example.net/media/${key}`;
    const decoyKey = `products/${decoyProductId}/${crypto.randomUUID()}-other.webp`;
    const decoyUrl = `https://cdn.example.com/assets/${decoyKey}`;
    const queryStringDecoyUrl = `https://cdn.example.com/assets/decoy.webp?ref=${key}`;
    const bakDecoyUrl = `https://cdn.example.com/assets/${key}.bak`;

    const mediaIds = [
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
    ];

    const pool = new Pool({ connectionString: testUrl });

    try {
      await client.query(
        `INSERT INTO products (id, title, slug)
         VALUES ($1, 'Media DB Test Product', $2), ($3, 'Media DB Decoy Product', $4)`,
        [
          productId,
          `media-db-test-${productId}`,
          decoyProductId,
          `media-db-decoy-${decoyProductId}`,
        ],
      );
      await client.query(
        `INSERT INTO product_media (id, product_id, url)
         VALUES ($1, $2, $3), ($4, $2, $5),
                ($6, $7, $8), ($9, $7, $10), ($11, $7, $12)`,
        [
          mediaIds[0],
          productId,
          encodedDotUrl,
          mediaIds[1],
          encodedSlashUrl,
          mediaIds[2],
          decoyProductId,
          decoyUrl,
          mediaIds[3],
          queryStringDecoyUrl,
          mediaIds[4],
          bakDecoyUrl,
        ],
      );
      await client.query(
        `INSERT INTO collections (id, title, slug, image_url)
         VALUES ($1, 'Media DB Test Collection', $2, $3)`,
        [collectionId, `media-db-collection-${collectionId}`, legacyBaseUrl],
      );
      await client.query(
        `INSERT INTO campaign_banners
           (id, title, desktop_image_url, mobile_image_url, target_url, placement)
         VALUES ($1, 'Media DB Test Banner', $2, $3, '/sale', 'home_hero')`,
        [bannerId, canonicalUrl, bareEncodedUrl],
      );

      // A Pool, like production `db`: `collectMediaReferences` runs its three
      // queries in parallel and a single `Client` cannot.
      const queries = createDrizzleMediaReferenceQueries(
        drizzle(pool, { schema }),
      );

      // The exact-URL layer only knows the canonical spelling; `%2E`, `%2F`
      // and the legacy CDN base can only be found by the parsed-key layer.
      const references = await collectMediaReferences(
        { urls: [canonicalUrl], key },
        queries,
      );

      expect(references).toHaveLength(4);
      expect(references).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "product",
            table: "product_media",
            field: "url",
            id: productId,
          }),
          expect.objectContaining({
            type: "collection",
            table: "collections",
            field: "image_url",
            id: collectionId,
          }),
          expect.objectContaining({
            type: "banner",
            table: "campaign_banners",
            field: "desktop_image_url",
            id: bannerId,
          }),
          expect.objectContaining({
            type: "banner",
            table: "campaign_banners",
            field: "mobile_image_url",
            id: bannerId,
          }),
        ]),
      );

      // The decoy row must never be reported (no false positive).
      expect(
        references.some((reference) => reference.id === decoyProductId),
      ).toBe(false);
    } finally {
      await pool.end();
      await client.query(`DELETE FROM campaign_banners WHERE id = $1`, [
        bannerId,
      ]);
      await client.query(`DELETE FROM collections WHERE id = $1`, [
        collectionId,
      ]);
      await client.query(
        `DELETE FROM product_media WHERE id = ANY($1::uuid[])`,
        [mediaIds],
      );
      await client.query(`DELETE FROM products WHERE id = ANY($1::uuid[])`, [
        [productId, decoyProductId],
      ]);
      await client.end();
    }
  });
});
