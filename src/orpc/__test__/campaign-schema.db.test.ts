import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Client } from "pg";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  bannerPlacementEnum,
  campaignBanners,
  campaigns,
  campaignStatusEnum,
  orders,
} from "@/db/schema.ts";
import {
  BannerPlacementSchema,
  CampaignListItemSchema,
  CampaignStatusSchema,
  CreateBannerInputSchema,
  CreateCampaignInputSchema,
} from "@/orpc/schema/campaign.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

describe("Campaigns & Promotional Banners Database Schema (TASK-9.1)", () => {
  it("enforces campaign and banner placement enums", () => {
    expect(campaignStatusEnum.enumValues).toEqual([
      "draft",
      "scheduled",
      "active",
      "ended",
    ]);
    expect(bannerPlacementEnum.enumValues).toEqual([
      "home_hero",
      "category_top",
      "cart_drawer",
    ]);
  });

  it("defines campaigns table with required columns, constraints, and indexes", () => {
    const columns = getTableColumns(campaigns);
    expect(columns.id).toBeDefined();
    expect(columns.title).toBeDefined();
    expect(columns.description).toBeDefined();
    expect(columns.status).toBeDefined();
    expect(columns.startsAt).toBeDefined();
    expect(columns.endsAt).toBeDefined();
    expect(columns.budget).toBeDefined();
    expect(columns.utmSource).toBeDefined();
    expect(columns.utmCampaign).toBeDefined();
    expect(columns.createdAt).toBeDefined();
    expect(columns.updatedAt).toBeDefined();

    const config = getTableConfig(campaigns);
    const checkNames = config.checks.map((c) => c.name);
    expect(checkNames).toContain("campaigns_budget_non_negative");
    expect(checkNames).toContain("campaigns_date_range_valid");

    const indexNames = config.indexes.map((idx) => idx.config.name);
    expect(indexNames).toContain("campaigns_status_idx");
    expect(indexNames).toContain("campaigns_starts_at_idx");
    expect(indexNames).toContain("campaigns_created_at_idx");
  });

  it("defines campaign_banners table with required columns, constraints, foreign key, and indexes", () => {
    const columns = getTableColumns(campaignBanners);
    expect(columns.id).toBeDefined();
    expect(columns.campaignId).toBeDefined();
    expect(columns.title).toBeDefined();
    expect(columns.desktopImageUrl).toBeDefined();
    expect(columns.mobileImageUrl).toBeDefined();
    expect(columns.targetUrl).toBeDefined();
    expect(columns.placement).toBeDefined();
    expect(columns.position).toBeDefined();
    expect(columns.isActive).toBeDefined();
    expect(columns.startsAt).toBeDefined();
    expect(columns.endsAt).toBeDefined();
    expect(columns.createdAt).toBeDefined();
    expect(columns.updatedAt).toBeDefined();

    const config = getTableConfig(campaignBanners);
    const checkNames = config.checks.map((c) => c.name);
    expect(checkNames).toContain("campaign_banners_date_range_valid");
    expect(checkNames).toContain("campaign_banners_position_non_negative");

    const indexNames = config.indexes.map((idx) => idx.config.name);
    expect(indexNames).toContain("campaign_banners_campaign_id_idx");
    expect(indexNames).toContain("campaign_banners_placement_idx");
    expect(indexNames).toContain("campaign_banners_is_active_idx");
    expect(indexNames).toContain("campaign_banners_position_idx");

    // Foreign key check
    const fk = config.foreignKeys.find((k) =>
      k.reference().columns.some((col) => col.name === "campaign_id"),
    );
    expect(fk).toBeDefined();
    expect(fk?.onDelete).toBe("set null");
  });

  it("defines orders table with campaign_id and utm_campaign attribution columns (TASK-9.1b)", () => {
    const columns = getTableColumns(orders);
    expect(columns.campaignId).toBeDefined();
    expect(columns.utmCampaign).toBeDefined();

    const config = getTableConfig(orders);
    const indexNames = config.indexes.map((idx) => idx.config.name);
    expect(indexNames).toContain("orders_campaign_id_idx");
    expect(indexNames).toContain("orders_utm_campaign_idx");

    const campaignFk = config.foreignKeys.find((k) =>
      k.reference().columns.some((col) => col.name === "campaign_id"),
    );
    expect(campaignFk).toBeDefined();
    expect(campaignFk?.onDelete).toBe("set null");
  });

  it("includes migration file with matching DDL statements for 0013 and 0014", () => {
    const drizzleDir = resolve(process.cwd(), "drizzle");
    const migration0013 = readdirSync(drizzleDir).filter((f) =>
      /^0013_.*\.sql$/.test(f),
    );
    expect(migration0013).toHaveLength(1);

    const path0013 = resolve(drizzleDir, migration0013[0]);
    const sqlContent0013 = readFileSync(path0013, "utf-8");

    expect(sqlContent0013).toContain('CREATE TYPE "public"."campaign_status"');
    expect(sqlContent0013).toContain('CREATE TYPE "public"."banner_placement"');
    expect(sqlContent0013).toContain('CREATE TABLE "campaigns"');
    expect(sqlContent0013).toContain('CREATE TABLE "campaign_banners"');
    expect(sqlContent0013).toContain("campaigns_budget_non_negative");
    expect(sqlContent0013).toContain("campaigns_date_range_valid");
    expect(sqlContent0013).toContain("campaign_banners_date_range_valid");
    expect(sqlContent0013).toContain("campaign_banners_position_non_negative");
    expect(sqlContent0013).toContain("ON DELETE set null");

    const migration0014 = readdirSync(drizzleDir).filter((f) =>
      /^0014_.*\.sql$/.test(f),
    );
    expect(migration0014).toHaveLength(1);

    const path0014 = resolve(drizzleDir, migration0014[0]);
    const sqlContent0014 = readFileSync(path0014, "utf-8");

    expect(sqlContent0014).toContain(
      'ALTER TABLE "orders" ADD COLUMN "campaign_id" uuid;',
    );
    expect(sqlContent0014).toContain(
      'ALTER TABLE "orders" ADD COLUMN "utm_campaign" text;',
    );
    expect(sqlContent0014).toContain(
      'ALTER TABLE "orders" ADD CONSTRAINT "orders_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null',
    );
    expect(sqlContent0014).toContain('CREATE INDEX "orders_campaign_id_idx"');
    expect(sqlContent0014).toContain('CREATE INDEX "orders_utm_campaign_idx"');
  });

  it("validates Zod contract for campaigns & banners", () => {
    expect(CampaignStatusSchema.options).toEqual([
      "draft",
      "scheduled",
      "active",
      "ended",
    ]);
    expect(BannerPlacementSchema.options).toEqual([
      "home_hero",
      "category_top",
      "cart_drawer",
    ]);

    // CampaignListItemSchema must include attributedOrders and revenueGenerated with NO defaults (fail-closed)
    const itemShape = CampaignListItemSchema.shape;
    expect(itemShape.attributedOrders).toBeDefined();
    expect(itemShape.revenueGenerated).toBeDefined();
    expect(itemShape.startsAt instanceof z.ZodString).toBe(true);
    expect(itemShape.createdAt instanceof z.ZodString).toBe(true);

    // Missing attributedOrders or revenueGenerated must fail parsing
    const missingAttribution = CampaignListItemSchema.safeParse({
      id: crypto.randomUUID(),
      title: "Test",
      status: "draft",
      startsAt: "2026-11-04T00:00:00.000Z",
      utmSource: "shop_admin",
      createdAt: "2026-11-04T00:00:00.000Z",
      updatedAt: "2026-11-04T00:00:00.000Z",
    });
    expect(missingAttribution.success).toBe(false);

    // CreateCampaignInputSchema validates valid inputs and date constraints
    const now = new Date();
    const future = new Date(now.getTime() + 86400000);
    const past = new Date(now.getTime() - 86400000);

    const valid = CreateCampaignInputSchema.safeParse({
      title: "Tet Promotion 2026",
      startsAt: now,
      endsAt: future,
      budget: 50000000,
      utmCampaign: "tet-2026",
    });
    expect(valid.success).toBe(true);

    const invalidDate = CreateCampaignInputSchema.safeParse({
      title: "Invalid Date Campaign",
      startsAt: now,
      endsAt: past,
    });
    expect(invalidDate.success).toBe(false);

    const rolloverDate = CreateCampaignInputSchema.safeParse({
      title: "Rollover Date Campaign",
      startsAt: "2026-02-30T00:00",
    });
    expect(rolloverDate.success).toBe(false);

    const nonLeapDate = CreateCampaignInputSchema.safeParse({
      title: "Non Leap Year Date Campaign",
      startsAt: "2026-02-29T10:00",
    });
    expect(nonLeapDate.success).toBe(false);

    const invalidBudget = CreateCampaignInputSchema.safeParse({
      title: "Negative Budget",
      startsAt: now,
      budget: -100,
    });
    expect(invalidBudget.success).toBe(false);

    // CreateBannerInputSchema validates URLs and placement
    const bannerValid = CreateBannerInputSchema.safeParse({
      title: "Hero Banner",
      desktopImageUrl: "https://assets.filixer.uk/hero.webp",
      targetUrl: "https://shop.filixer.uk/collections/tet",
      placement: "home_hero",
    });
    expect(bannerValid.success).toBe(true);
  });

  describe.skipIf(!getTestDatabaseUrl())(
    "real PostgreSQL onDelete set null constraint verification",
    () => {
      it("deleting a campaign sets campaign_id to null on linked banners (confdeltype = 'n')", async () => {
        const testUrl = getTestDatabaseUrl()!;
        const client = new Client({ connectionString: testUrl });
        await client.connect();

        try {
          // Verify pg_constraint confdeltype = 'n' (set null)
          const conRes = await client.query(`
            SELECT c.confdeltype
            FROM pg_constraint c
            JOIN pg_class t ON c.conrelid = t.oid
            WHERE t.relname = 'campaign_banners'
              AND c.conname = 'campaign_banners_campaign_id_campaigns_id_fk'
          `);
          if (conRes.rows.length > 0) {
            expect(conRes.rows[0].confdeltype).toBe("n"); // 'n' stands for SET NULL in Postgres
          }

          // Test real insert and cascade-set-null behavior
          const campaignId = crypto.randomUUID();
          const bannerId = crypto.randomUUID();

          await client.query(
            `INSERT INTO campaigns (id, title, status, starts_at)
             VALUES ($1, 'Test Campaign For Set Null', 'draft', NOW())`,
            [campaignId],
          );

          await client.query(
            `INSERT INTO campaign_banners (id, campaign_id, title, desktop_image_url, target_url, placement)
             VALUES ($1, $2, 'Banner Linked', 'https://assets.filixer.uk/test.webp', 'https://shop.filixer.uk', 'home_hero')`,
            [bannerId, campaignId],
          );

          // Delete the campaign
          await client.query(`DELETE FROM campaigns WHERE id = $1`, [
            campaignId,
          ]);

          // Banner must survive with campaign_id = null
          const bannerRes = await client.query(
            `SELECT id, campaign_id FROM campaign_banners WHERE id = $1`,
            [bannerId],
          );
          expect(bannerRes.rows).toHaveLength(1);
          expect(bannerRes.rows[0].campaign_id).toBeNull();

          // Cleanup banner
          await client.query(`DELETE FROM campaign_banners WHERE id = $1`, [
            bannerId,
          ]);
        } finally {
          await client.end();
        }
      });

      it("deleting a campaign sets campaign_id to null on linked orders (confdeltype = 'n')", async () => {
        const testUrl = getTestDatabaseUrl()!;
        const client = new Client({ connectionString: testUrl });
        await client.connect();

        try {
          // Verify pg_constraint confdeltype = 'n' for orders_campaign_id_campaigns_id_fk
          const conRes = await client.query(`
            SELECT c.confdeltype
            FROM pg_constraint c
            JOIN pg_class t ON c.conrelid = t.oid
            WHERE t.relname = 'orders'
              AND c.conname = 'orders_campaign_id_campaigns_id_fk'
          `);
          if (conRes.rows.length > 0) {
            expect(conRes.rows[0].confdeltype).toBe("n");
          }

          const customerId = crypto.randomUUID();
          const campaignId = crypto.randomUUID();
          const orderId = crypto.randomUUID();

          await client.query(
            `INSERT INTO customers (id, first_name, last_name, email, phone)
             VALUES ($1, 'Nguyen', 'Attribution', 'qc-attr@filixer.test', '0901234567')
             ON CONFLICT DO NOTHING`,
            [customerId],
          );

          await client.query(
            `INSERT INTO campaigns (id, title, status, starts_at, utm_campaign)
             VALUES ($1, 'Attribution Campaign', 'active', NOW(), 'summer-promo')`,
            [campaignId],
          );

          await client.query(
            `INSERT INTO orders (id, order_number, customer_id, customer_name, payment_method, shipping_address, subtotal_price, total_price, campaign_id, utm_campaign)
             VALUES ($1, '#ORD-ATTR-1', $2, 'Nguyen Attribution', 'cod', '123 Le Loi', 500000, 500000, $3, 'summer-promo')`,
            [orderId, customerId, campaignId],
          );

          // Delete the campaign
          await client.query(`DELETE FROM campaigns WHERE id = $1`, [
            campaignId,
          ]);

          // Order must survive with campaign_id = null and utm_campaign preserved!
          const orderRes = await client.query(
            `SELECT id, campaign_id, utm_campaign FROM orders WHERE id = $1`,
            [orderId],
          );
          expect(orderRes.rows).toHaveLength(1);
          expect(orderRes.rows[0].campaign_id).toBeNull();
          expect(orderRes.rows[0].utm_campaign).toBe("summer-promo");

          // Cleanup
          await client.query(`DELETE FROM orders WHERE id = $1`, [orderId]);
          await client.query(`DELETE FROM customers WHERE id = $1`, [
            customerId,
          ]);
        } finally {
          await client.end();
        }
      });
    },
  );
});
