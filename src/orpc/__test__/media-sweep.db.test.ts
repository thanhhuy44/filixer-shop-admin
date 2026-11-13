/**
 * Orphan sweep against real PostgreSQL — TASK-15.2c.
 *
 * The unit tests inject `loadReferencedUrls`, so the SQL that builds the
 * reference set never runs there. This test seeds the three tables the four URL
 * columns live in — with the spellings legacy rows really hold (bare key, `%2E`,
 * old CDN base, a NULL mobile banner) — and proves the planner leaves every one
 * of them alone while still finding the one genuinely orphaned object.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { describe, expect, it } from "vitest";

import * as schema from "@/db/schema.ts";
import { createDrizzleReferencedUrlLoader } from "@/orpc/media-references.ts";
import { planOrphanMediaSweep } from "@/orpc/media-sweep.ts";
import type { MediaSweepObject } from "@/orpc/media-sweep.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

const testUrl = getTestDatabaseUrl();
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-11-13T12:00:00.000Z");

describe.skipIf(!testUrl)("orphan sweep (real PostgreSQL)", () => {
  it("protects rows from all four media columns and finds only the true orphan", async () => {
    if (!testUrl) throw new Error("QC_TEST_DATABASE_URL is required");

    const productId = randomUUID();
    const collectionId = randomUUID();
    const bannerId = randomUUID();
    const mediaId = randomUUID();

    const productKey = `products/${productId}/${randomUUID()}-cover.webp`;
    const collectionKey = `collections/${collectionId}/${randomUUID()}-hero.webp`;
    // A legacy row stored the same object with a percent-encoded extension.
    const collectionStoredUrl = collectionKey.replace(/\.webp$/, "%2Ewebp");
    const bannerKey = `banners/${bannerId}/${randomUUID()}-desktop.webp`;
    const orphanKey = `products/${randomUUID()}/${randomUUID()}-orphan.webp`;
    const freshKey = `products/${randomUUID()}/${randomUUID()}-fresh.webp`;
    const strayKey = "private/backup/old.webp";

    const object = (objectKey: string, daysOld: number): MediaSweepObject => ({
      key: objectKey,
      lastModified: new Date(NOW.getTime() - daysOld * DAY),
      sizeBytes: 2048,
    });

    const pool = new Pool({ connectionString: testUrl });

    try {
      await pool.query(
        `INSERT INTO products (id, title, slug) VALUES ($1, 'Sweep Product', $2)`,
        [productId, `media-sweep-${productId}`],
      );
      await pool.query(
        `INSERT INTO product_media (id, product_id, url) VALUES ($1, $2, $3)`,
        [mediaId, productId, productKey],
      );
      await pool.query(
        `INSERT INTO collections (id, title, slug, image_url) VALUES ($1, 'Sweep Collection', $2, $3)`,
        [collectionId, `media-sweep-${collectionId}`, collectionStoredUrl],
      );
      await pool.query(
        `INSERT INTO campaign_banners
           (id, title, desktop_image_url, mobile_image_url, target_url, placement)
         VALUES ($1, 'Sweep Banner', $2, NULL, '/sale', 'home_hero')`,
        [bannerId, `https://old-cdn.example.net/media/${bannerKey}`],
      );

      const loadReferencedUrls = createDrizzleReferencedUrlLoader(
        drizzle(pool, { schema }),
      );
      const referencedUrls = await loadReferencedUrls();

      // The loader must return the raw stored spellings: parsing is the
      // planner's job, with the same function the 409 guard uses.
      expect(referencedUrls).toEqual(
        expect.arrayContaining([
          productKey,
          collectionStoredUrl,
          `https://old-cdn.example.net/media/${bannerKey}`,
        ]),
      );

      const plan = planOrphanMediaSweep({
        objects: [
          object(productKey, 30),
          object(collectionKey, 30),
          object(bannerKey, 30),
          object(orphanKey, 30),
          object(freshKey, 2),
          object(strayKey, 30),
        ],
        referencedUrls,
        now: NOW,
      });

      const protectedKeys = plan.skipped
        .filter((skip) => skip.reason === "referenced")
        .map((skip) => skip.key);

      expect(protectedKeys).toEqual(
        expect.arrayContaining([productKey, collectionKey, bannerKey]),
      );
      // Only the unreferenced, old, in-shape object is offered for deletion.
      expect(plan.orphans.map((entry) => entry.key)).toEqual([orphanKey]);
      expect(plan.skipped).toEqual(
        expect.arrayContaining([
          { key: freshKey, reason: "too_recent" },
          { key: strayKey, reason: "outside_scope" },
        ]),
      );
    } finally {
      await pool.query(`DELETE FROM product_media WHERE id = $1`, [mediaId]);
      await pool.query(`DELETE FROM products WHERE id = $1`, [productId]);
      await pool.query(`DELETE FROM collections WHERE id = $1`, [collectionId]);
      await pool.query(`DELETE FROM campaign_banners WHERE id = $1`, [
        bannerId,
      ]);
      await pool.end();
    }
  });
});
