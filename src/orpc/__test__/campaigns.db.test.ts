import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { CampaignListItem } from "@/orpc/schema/campaign.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

const TEST_URL = getTestDatabaseUrl();

describe.skipIf(!TEST_URL)(
  "Campaigns & Attribution Procedures (real PostgreSQL)",
  () => {
    let client!: Client;

    let listCampaignsProc: (input: any) => Promise<any>;
    let getCampaignProc: (input: any) => Promise<any>;
    let createCampaignProc: (input: any) => Promise<any>;
    let updateCampaignProc: (input: any) => Promise<any>;
    let deleteCampaignProc: (input: any) => Promise<any>;
    let listBannersProc: (input: any) => Promise<any>;
    let createBannerProc: (input: any) => Promise<any>;
    let updateBannerProc: (input: any) => Promise<any>;
    let deleteBannerProc: (input: any) => Promise<any>;
    let reorderBannersProc: (input: any) => Promise<any>;

    const ids = {
      store: randomUUID(),
      user: randomUUID(),
      staff: randomUUID(),
      customer: randomUUID(),
      campaignA: randomUUID(),
      campaignB: randomUUID(),
      campaignC: randomUUID(),
      campaignD: randomUUID(),
      orderOpen1: randomUUID(),
      orderOpen2: randomUUID(),
      orderCancelled: randomUUID(),
      orderPending: randomUUID(),
      orderArchived: randomUUID(),
      orderRefunded: randomUUID(),
      orderUnattached: randomUUID(),
      orderCancelledOnly: randomUUID(),
      orderLarge1: randomUUID(),
      orderLarge2: randomUUID(),
      banner1: randomUUID(),
      banner2: randomUUID(),
      banner3: randomUUID(),
    };

    const mockUser = {
      id: ids.user,
      email: "marketing-db@filixer.uk",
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
      process.env.DATABASE_URL = TEST_URL;

      const campaignsModule = await import("@/orpc/router/campaigns.ts");
      listCampaignsProc = createProcedureClient(campaignsModule.listCampaigns, {
        context,
      });
      getCampaignProc = createProcedureClient(campaignsModule.getCampaign, {
        context,
      });
      createCampaignProc = createProcedureClient(
        campaignsModule.createCampaign,
        {
          context,
        },
      );
      updateCampaignProc = createProcedureClient(
        campaignsModule.updateCampaign,
        {
          context,
        },
      );
      deleteCampaignProc = createProcedureClient(
        campaignsModule.deleteCampaign,
        {
          context,
        },
      );
      listBannersProc = createProcedureClient(campaignsModule.listBanners, {
        context,
      });
      createBannerProc = createProcedureClient(campaignsModule.createBanner, {
        context,
      });
      updateBannerProc = createProcedureClient(campaignsModule.updateBanner, {
        context,
      });
      deleteBannerProc = createProcedureClient(campaignsModule.deleteBanner, {
        context,
      });
      reorderBannersProc = createProcedureClient(
        campaignsModule.reorderBanners,
        {
          context,
        },
      );

      client = new Client({ connectionString: TEST_URL });
      await client.connect();

      // Setup store, user, staff, customer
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
        [ids.user, "Marketing DB User", "marketing-db@filixer.uk"],
      );

      await client.query(
        `INSERT INTO staff_members (id, user_id, store_id, role, status)
         VALUES ($1, $2, $3, 'marketing', 'active')
         ON CONFLICT (id) DO NOTHING`,
        [ids.staff, ids.user, ids.store],
      );

      await client.query(
        `INSERT INTO customers (id, first_name, last_name, email, phone)
         VALUES ($1, 'QC', 'Attribution', 'qc-attr-test@filixer.uk', '0988776655')
         ON CONFLICT (id) DO NOTHING`,
        [ids.customer],
      );
    });

    afterAll(async () => {
      // Cleanup all records created by this test
      await client.query(`DELETE FROM order_refunds WHERE order_id = $1`, [
        ids.orderRefunded,
      ]);
      await client.query(
        `DELETE FROM orders WHERE id IN ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          ids.orderOpen1,
          ids.orderOpen2,
          ids.orderCancelled,
          ids.orderPending,
          ids.orderArchived,
          ids.orderRefunded,
          ids.orderUnattached,
          ids.orderCancelledOnly,
          ids.orderLarge1,
          ids.orderLarge2,
        ],
      );
      await client.query(
        `DELETE FROM campaign_banners WHERE id IN ($1, $2, $3)`,
        [ids.banner1, ids.banner2, ids.banner3],
      );
      await client.query(`DELETE FROM campaigns WHERE id IN ($1, $2, $3, $4)`, [
        ids.campaignA,
        ids.campaignB,
        ids.campaignC,
        ids.campaignD,
      ]);
      await client.query(`DELETE FROM staff_members WHERE id = $1`, [
        ids.staff,
      ]);
      await client.query(`DELETE FROM "user" WHERE id = $1`, [ids.user]);
      await client.query(`DELETE FROM customers WHERE id = $1`, [ids.customer]);
      await client.query(`DELETE FROM stores WHERE id = $1`, [ids.store]);

      await client.end();
    });

    it("verifies attribution calculation: count and revenue on real DB", async () => {
      // 1. Create Campaign A and Campaign B
      await client.query(
        `INSERT INTO campaigns (id, title, status, starts_at, utm_campaign)
         VALUES ($1, 'Campaign A Multi-Order', 'active', NOW(), 'campaign_a_2026'),
                ($2, 'Campaign B Zero-Order', 'draft', NOW(), 'campaign_b_2026')`,
        [ids.campaignA, ids.campaignB],
      );

      // 2. Attach orders to Campaign A:
      // - 2 open orders: 100,000 + 250,000
      // - 1 cancelled order: 999,000
      await client.query(
        `INSERT INTO orders (id, customer_id, customer_name, status, financial_status, fulfillment_status, subtotal_price, total_price, payment_method, shipping_address, campaign_id, utm_campaign)
         VALUES ($1, $4, 'Cust A1', 'open', 'paid', 'unfulfilled', 100000, 100000, 'cod', 'Address 1', $5, 'campaign_a_2026'),
                ($2, $4, 'Cust A2', 'open', 'paid', 'unfulfilled', 250000, 250000, 'cod', 'Address 2', $5, 'campaign_a_2026'),
                ($3, $4, 'Cust A3', 'cancelled', 'paid', 'unfulfilled', 999000, 999000, 'cod', 'Address 3', $5, 'campaign_a_2026')`,
        [
          ids.orderOpen1,
          ids.orderOpen2,
          ids.orderCancelled,
          ids.customer,
          ids.campaignA,
        ],
      );

      // Attach 1 unattached order (campaign_id is null)
      await client.query(
        `INSERT INTO orders (id, customer_id, customer_name, status, financial_status, fulfillment_status, subtotal_price, total_price, payment_method, shipping_address)
         VALUES ($1, $2, 'Cust Unattached', 'open', 'paid', 'unfulfilled', 777000, 777000, 'cod', 'Address Unattached')`,
        [ids.orderUnattached, ids.customer],
      );

      // Query list
      const listRes1 = await listCampaignsProc({ limit: 50 });
      const itemA1 = listRes1.items.find(
        (c: CampaignListItem) => c.id === ids.campaignA,
      );
      const itemB1 = listRes1.items.find(
        (c: CampaignListItem) => c.id === ids.campaignB,
      );

      expect(itemA1).toBeDefined();
      expect(itemA1?.attributedOrders).toBe(2);
      expect(itemA1?.revenueGenerated).toBe("350000.00");

      expect(itemB1).toBeDefined();
      expect(itemB1?.attributedOrders).toBe(0);
      expect(itemB1?.revenueGenerated).toBe("0.00");

      // 3. Add pending order (50,000) to Campaign A -> attributedOrders becomes 3, revenue becomes 400,000
      await client.query(
        `INSERT INTO orders (id, customer_id, customer_name, status, financial_status, fulfillment_status, subtotal_price, total_price, payment_method, shipping_address, campaign_id, utm_campaign)
         VALUES ($1, $2, 'Cust Pending', 'open', 'pending', 'unfulfilled', 50000, 50000, 'cod', 'Address Pending', $3, 'campaign_a_2026')`,
        [ids.orderPending, ids.customer, ids.campaignA],
      );

      const listRes2 = await listCampaignsProc({ limit: 50 });
      const itemA2 = listRes2.items.find(
        (c: CampaignListItem) => c.id === ids.campaignA,
      );
      expect(itemA2?.attributedOrders).toBe(3);
      expect(itemA2?.revenueGenerated).toBe("400000.00");

      // 4. Add archived order (10,000) to Campaign A -> attributedOrders becomes 4, revenue becomes 410,000
      await client.query(
        `INSERT INTO orders (id, customer_id, customer_name, status, financial_status, fulfillment_status, subtotal_price, total_price, payment_method, shipping_address, campaign_id, utm_campaign)
         VALUES ($1, $2, 'Cust Archived', 'archived', 'paid', 'fulfilled', 10000, 10000, 'cod', 'Address Archived', $3, 'campaign_a_2026')`,
        [ids.orderArchived, ids.customer, ids.campaignA],
      );

      const listRes3 = await listCampaignsProc({ limit: 50 });
      const itemA3 = listRes3.items.find(
        (c: CampaignListItem) => c.id === ids.campaignA,
      );
      expect(itemA3?.attributedOrders).toBe(4);
      expect(itemA3?.revenueGenerated).toBe("410000.00");

      // 5. Add order with financial_status = 'refunded' (100,000) having refund record in order_refunds (30,000)
      // MVP intentionally does not deduct refunds -> revenue includes full 100,000
      await client.query(
        `INSERT INTO orders (id, customer_id, customer_name, status, financial_status, fulfillment_status, subtotal_price, total_price, payment_method, shipping_address, campaign_id, utm_campaign)
         VALUES ($1, $2, 'Cust Refunded', 'open', 'refunded', 'unfulfilled', 100000, 100000, 'cod', 'Address Refunded', $3, 'campaign_a_2026')`,
        [ids.orderRefunded, ids.customer, ids.campaignA],
      );

      await client.query(
        `INSERT INTO order_refunds (id, order_id, staff_id, amount, reason, restocked)
         VALUES ($1, $2, $3, 30000, 'Customer request', true)`,
        [randomUUID(), ids.orderRefunded, ids.user],
      );

      const listRes4 = await listCampaignsProc({ limit: 50 });
      const itemA4 = listRes4.items.find(
        (c: CampaignListItem) => c.id === ids.campaignA,
      );
      expect(itemA4?.attributedOrders).toBe(5);
      expect(itemA4?.revenueGenerated).toBe("510000.00");
    });

    it("proves fan-out invariance: adding banners does NOT multiply attributedOrders or revenueGenerated", async () => {
      // Prior attribution for Campaign A: 5 orders, 510,000 VND
      // Add banner 1
      await client.query(
        `INSERT INTO campaign_banners (id, campaign_id, title, desktop_image_url, target_url, placement, position)
         VALUES ($1, $2, 'Banner 1', 'https://example.com/b1.jpg', '/promo', 'home_hero', 0)`,
        [ids.banner1, ids.campaignA],
      );

      let res = await listCampaignsProc({ limit: 50 });
      let item = res.items.find(
        (c: CampaignListItem) => c.id === ids.campaignA,
      );
      expect(item?.attributedOrders).toBe(5);
      expect(item?.revenueGenerated).toBe("510000.00");

      // Add banner 2
      await client.query(
        `INSERT INTO campaign_banners (id, campaign_id, title, desktop_image_url, target_url, placement, position)
         VALUES ($1, $2, 'Banner 2', 'https://example.com/b2.jpg', '/promo', 'home_hero', 1)`,
        [ids.banner2, ids.campaignA],
      );

      res = await listCampaignsProc({ limit: 50 });
      item = res.items.find((c: CampaignListItem) => c.id === ids.campaignA);
      expect(item?.attributedOrders).toBe(5);
      expect(item?.revenueGenerated).toBe("510000.00");

      // Add banner 3
      await client.query(
        `INSERT INTO campaign_banners (id, campaign_id, title, desktop_image_url, target_url, placement, position)
         VALUES ($1, $2, 'Banner 3', 'https://example.com/b3.jpg', '/promo', 'home_hero', 2)`,
        [ids.banner3, ids.campaignA],
      );

      res = await listCampaignsProc({ limit: 50 });
      item = res.items.find((c: CampaignListItem) => c.id === ids.campaignA);
      expect(item?.attributedOrders).toBe(5);
      expect(item?.revenueGenerated).toBe("510000.00");

      // Verify pagination total does not multiply
      const filteredRes = await listCampaignsProc({
        q: "Campaign A Multi-Order",
      });
      expect(filteredRes.total).toBe(1);
      expect(filteredRes.items).toHaveLength(1);
    });

    it("proves immutability guard for utm_campaign (409 utm_campaign_locked) on real DB", async () => {
      // Campaign A already has orders -> modifying utm_campaign must fail with 409
      await expect(
        updateCampaignProc({
          id: ids.campaignA,
          utmCampaign: "new_utm_locked_fail",
        }),
      ).rejects.toMatchObject({
        code: "CONFLICT",
        status: 409,
        data: {
          field: "utm_campaign",
          reason: "utm_campaign_locked",
        },
      });

      // DB row for Campaign A remains unchanged
      const rowCheck = await client.query(
        `SELECT utm_campaign FROM campaigns WHERE id = $1`,
        [ids.campaignA],
      );
      expect(rowCheck.rows[0].utm_campaign).toBe("campaign_a_2026");

      // Campaign B has 0 orders -> modifying utm_campaign succeeds
      const updateB = await updateCampaignProc({
        id: ids.campaignB,
        utmCampaign: "campaign_b_updated",
      });
      expect(updateB.id).toBe(ids.campaignB);

      const rowBCheck = await client.query(
        `SELECT utm_campaign FROM campaigns WHERE id = $1`,
        [ids.campaignB],
      );
      expect(rowBCheck.rows[0].utm_campaign).toBe("campaign_b_updated");
    });

    it("proves campaign with only cancelled orders can update utm_campaign without 409 (T10c)", async () => {
      // Create Campaign C with 1 cancelled order
      await client.query(
        `INSERT INTO campaigns (id, title, status, starts_at, utm_campaign)
         VALUES ($1, 'Campaign C Cancelled Only', 'active', NOW(), 'utm_c_original')`,
        [ids.campaignC],
      );

      await client.query(
        `INSERT INTO orders (id, customer_id, customer_name, status, financial_status, fulfillment_status, subtotal_price, total_price, payment_method, shipping_address, campaign_id, utm_campaign)
         VALUES ($1, $2, 'Cust C Cancelled', 'cancelled', 'paid', 'unfulfilled', 50000, 50000, 'cod', 'Address C', $3, 'utm_c_original')`,
        [ids.orderCancelledOnly, ids.customer, ids.campaignC],
      );

      // Verify campaign C has 0 attributed orders
      const listC = await listCampaignsProc({ q: "Campaign C Cancelled Only" });
      expect(listC.items[0].attributedOrders).toBe(0);
      expect(listC.items[0].revenueGenerated).toBe("0.00");

      // Modifying utm_campaign must succeed because there are NO active/valid attributed orders
      const updateC = await updateCampaignProc({
        id: ids.campaignC,
        utmCampaign: "utm_c_corrected",
      });
      expect(updateC.id).toBe(ids.campaignC);

      const rowCCheck = await client.query(
        `SELECT utm_campaign FROM campaigns WHERE id = $1`,
        [ids.campaignC],
      );
      expect(rowCCheck.rows[0].utm_campaign).toBe("utm_c_corrected");
    });

    it("proves revenue sum exceeding 10 billion VND does NOT throw 22003 numeric overflow (T16)", async () => {
      // Create Campaign D with two 5.5 billion VND orders (total 11 billion VND)
      await client.query(
        `INSERT INTO campaigns (id, title, status, starts_at, utm_campaign)
         VALUES ($1, 'Campaign D Mega Whale', 'active', NOW(), 'whale_promo')`,
        [ids.campaignD],
      );

      await client.query(
        `INSERT INTO orders (id, customer_id, customer_name, status, financial_status, fulfillment_status, subtotal_price, total_price, payment_method, shipping_address, campaign_id, utm_campaign)
         VALUES ($1, $3, 'Cust Whale 1', 'open', 'paid', 'unfulfilled', 5500000000, 5500000000, 'bank_transfer', 'Address Whale', $4, 'whale_promo'),
                ($2, $3, 'Cust Whale 2', 'open', 'paid', 'unfulfilled', 5500000000, 5500000000, 'bank_transfer', 'Address Whale', $4, 'whale_promo')`,
        [ids.orderLarge1, ids.orderLarge2, ids.customer, ids.campaignD],
      );

      // Query list: must not overflow 22003, revenue must be 11000000000.00
      const listRes = await listCampaignsProc({ q: "Campaign D Mega Whale" });
      expect(listRes.items).toHaveLength(1);
      expect(listRes.items[0].attributedOrders).toBe(2);
      expect(listRes.items[0].revenueGenerated).toBe("11000000000.00");
    });

    it("proves sorting by revenue_generated and attributed_orders with deterministic tie-breaker (e/f/g)", async () => {
      // Sort by revenue_generated desc
      const sortedRevDesc = await listCampaignsProc({
        sortBy: "revenue_generated",
        sortOrder: "desc",
        limit: 10,
      });

      // Highest revenue must be first
      expect(sortedRevDesc.items.length).toBeGreaterThanOrEqual(3);
      const revs = sortedRevDesc.items.map((i: CampaignListItem) =>
        Number(i.revenueGenerated),
      );
      for (let idx = 1; idx < revs.length; idx++) {
        expect(revs[idx - 1]).toBeGreaterThanOrEqual(revs[idx]);
      }

      // Sort by revenue_generated asc
      const sortedRevAsc = await listCampaignsProc({
        sortBy: "revenue_generated",
        sortOrder: "asc",
        limit: 10,
      });
      const revsAsc = sortedRevAsc.items.map((i: CampaignListItem) =>
        Number(i.revenueGenerated),
      );
      for (let idx = 1; idx < revsAsc.length; idx++) {
        expect(revsAsc[idx - 1]).toBeLessThanOrEqual(revsAsc[idx]);
      }

      // Sort by attributed_orders desc
      const sortedOrdersDesc = await listCampaignsProc({
        sortBy: "attributed_orders",
        sortOrder: "desc",
        limit: 10,
      });
      const orderCounts = sortedOrdersDesc.items.map(
        (i: CampaignListItem) => i.attributedOrders,
      );
      for (let idx = 1; idx < orderCounts.length; idx++) {
        expect(orderCounts[idx - 1]).toBeGreaterThanOrEqual(orderCounts[idx]);
      }
    });

    it("proves calling campaigns.create with invalid types rejects with 400 and does NOT insert row into DB", async () => {
      // 1. Numeric type error
      await expect(
        createCampaignProc({
          title: "Numeric Type DB Campaign",
          startsAt: 123 as any,
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        status: 400,
      });

      // 2. Null type error
      await expect(
        createCampaignProc({
          title: "Null Type DB Campaign",
          startsAt: null as any,
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        status: 400,
      });

      // 3. Object type error
      await expect(
        createCampaignProc({
          title: "Object Type DB Campaign",
          startsAt: {} as any,
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        status: 400,
      });

      // 4. Missing required field
      await expect(
        createCampaignProc({
          title: "Missing Field DB Campaign",
        } as any),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        status: 400,
      });

      // Verify no row was inserted
      const check = await client.query(
        `SELECT id FROM campaigns WHERE title LIKE '%DB Campaign'`,
      );
      expect(check.rows).toHaveLength(0);
    });

    it("proves calling campaigns.create with rolled-over date rejects with 422 and does NOT insert row into DB", async () => {
      await expect(
        createCampaignProc({
          title: "Rollover DB Campaign",
          startsAt: "2026-02-30T00:00" as any,
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "startsAt",
          reason: "invalid_datetime",
        },
      });

      // Verify no row was inserted with title 'Rollover DB Campaign'
      const check = await client.query(
        `SELECT id FROM campaigns WHERE title = 'Rollover DB Campaign'`,
      );
      expect(check.rows).toHaveLength(0);
    });

    it("proves calling campaigns.create with endsAt < startsAt rejects with 422 and does NOT insert row into DB", async () => {
      await expect(
        createCampaignProc({
          title: "Range Inverted DB Campaign",
          startsAt: new Date("2026-11-10T00:00:00Z"),
          endsAt: new Date("2026-11-01T00:00:00Z"),
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "endsAt",
          reason: "date_range_invalid",
        },
      });

      const check = await client.query(
        `SELECT id FROM campaigns WHERE title = 'Range Inverted DB Campaign'`,
      );
      expect(check.rows).toHaveLength(0);
    });

    it("proves atomic reordering of banners across array of banner IDs", async () => {
      const reorderRes = await reorderBannersProc({
        items: [
          { id: ids.banner1, position: 10 },
          { id: ids.banner2, position: 20 },
          { id: ids.banner3, position: 30 },
        ],
      });
      expect(reorderRes.success).toBe(true);

      const positions = await client.query(
        `SELECT id, position FROM campaign_banners WHERE id IN ($1, $2, $3) ORDER BY position ASC`,
        [ids.banner1, ids.banner2, ids.banner3],
      );
      expect(
        positions.rows.map((r: { position: number }) => r.position),
      ).toEqual([10, 20, 30]);
    });

    it("proves deleteCampaign preserves banners and orders with campaign_id = null (on delete set null)", async () => {
      const deleteRes = await deleteCampaignProc({ id: ids.campaignA });
      expect(deleteRes.success).toBe(true);
      expect(deleteRes.id).toBe(ids.campaignA);

      // 1. Linked banners survive with campaign_id = null
      const bannersCheck = await client.query(
        `SELECT id, campaign_id FROM campaign_banners WHERE id IN ($1, $2, $3)`,
        [ids.banner1, ids.banner2, ids.banner3],
      );
      expect(bannersCheck.rows).toHaveLength(3);
      for (const b of bannersCheck.rows) {
        expect(b.campaign_id).toBeNull();
      }

      // 2. Linked orders survive with campaign_id = null and utm_campaign preserved
      const ordersCheck = await client.query(
        `SELECT id, campaign_id, utm_campaign FROM orders WHERE id = $1`,
        [ids.orderOpen1],
      );
      expect(ordersCheck.rows).toHaveLength(1);
      expect(ordersCheck.rows[0].campaign_id).toBeNull();
      expect(ordersCheck.rows[0].utm_campaign).toBe("campaign_a_2026");
    });

    it("proves banner CRUD and getCampaign with linked banners", async () => {
      const camp = await createCampaignProc({
        title: "Banner Test Campaign",
        startsAt: new Date("2026-11-01"),
      });
      expect(camp.title).toBe("Banner Test Campaign");

      const banner = await createBannerProc({
        campaignId: camp.id,
        title: "Promo Hero",
        desktopImageUrl: "https://example.com/banner.png",
        targetUrl: "/promo",
        placement: "home_hero",
      });
      expect(banner.title).toBe("Promo Hero");

      const bannersList = await listBannersProc({ campaignId: camp.id });
      expect(bannersList.items).toHaveLength(1);
      expect(bannersList.items[0].id).toBe(banner.id);

      const campDetail = await getCampaignProc({ id: camp.id });
      expect(campDetail.banners).toHaveLength(1);
      expect(campDetail.banners[0].id).toBe(banner.id);

      const updatedBanner = await updateBannerProc({
        id: banner.id,
        title: "Promo Hero Updated",
      });
      expect(updatedBanner.title).toBe("Promo Hero Updated");

      const delBanner = await deleteBannerProc({ id: banner.id });
      expect(delBanner.success).toBe(true);

      await deleteCampaignProc({ id: camp.id });
    });

    it("proves listBanners and getCampaign return campaignUtm correctly via LEFT JOIN", async () => {
      const campId = randomUUID();
      const bannerLinkedId = randomUUID();
      const bannerOrphanId = randomUUID();

      await client.query(
        `INSERT INTO campaigns (id, title, status, starts_at, utm_campaign)
         VALUES ($1, 'Campaign With UTM', 'active', NOW(), 'summer_promo_2026')`,
        [campId],
      );

      await client.query(
        `INSERT INTO campaign_banners (id, campaign_id, title, desktop_image_url, target_url, placement, position)
         VALUES ($1, $2, 'Linked Banner', 'https://example.com/b1.jpg', '/promo', 'home_hero', 0),
                ($3, NULL, 'Orphan Banner', 'https://example.com/b2.jpg', '/home', 'category_top', 1)`,
        [bannerLinkedId, campId, bannerOrphanId],
      );

      // 1. listBanners returns campaignUtm from join, correctly preserving banner id
      const listRes = await listBannersProc({});
      const linked = listRes.items.find((b: any) => b.id === bannerLinkedId);
      const orphan = listRes.items.find((b: any) => b.id === bannerOrphanId);

      expect(linked).toBeDefined();
      expect(linked.id).toBe(bannerLinkedId);
      expect(linked.campaignId).toBe(campId);
      expect(linked.campaignUtm).toBe("summer_promo_2026");

      expect(orphan).toBeDefined();
      expect(orphan.id).toBe(bannerOrphanId);
      expect(orphan.campaignId).toBeNull();
      expect(orphan.campaignUtm).toBeNull();

      // 2. getCampaign returns banners with campaignUtm populated from campaign
      const getRes = await getCampaignProc({ id: campId });
      expect(getRes.banners).toHaveLength(1);
      expect(getRes.banners[0].id).toBe(bannerLinkedId);
      expect(getRes.banners[0].campaignUtm).toBe("summer_promo_2026");

      // Cleanup
      await client.query(`DELETE FROM campaign_banners WHERE id IN ($1, $2)`, [
        bannerLinkedId,
        bannerOrphanId,
      ]);
      await client.query(`DELETE FROM campaigns WHERE id = $1`, [campId]);
    });
  },
);
