import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.QC_TEST_DATABASE_URL;

describe.skipIf(!TEST_URL)("shipping & tax (real PostgreSQL)", () => {
  const ids = {
    store: randomUUID(),
    user: randomUUID(),
    staff: randomUUID(),
  };

  let sql: Client | undefined;
  let createZoneProc: (input: any) => Promise<any>;
  let listZonesProc: (input: any) => Promise<any>;
  let createRateProc: (input: any) => Promise<any>;
  let calculateShippingProc: (input: any) => Promise<any>;
  let deleteZoneProc: (input: any) => Promise<any>;
  let createTaxProc: (input: any) => Promise<any>;
  let calculateTaxProc: (input: any) => Promise<any>;
  let deleteTaxProc: (input: any) => Promise<any>;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_URL;

    const client = new Client({ connectionString: TEST_URL });
    await client.connect();
    sql = client;

    await client.query(
      `insert into stores (id, name, currency, locale, timezone)
       values ($1, 'Logistics Test Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')
       on conflict do nothing`,
      [ids.store],
    );
    await client.query(
      `insert into "user" (id, email, name, email_verified)
       values ($1, $2, 'Logistics Staff Tester', false)
       on conflict do nothing`,
      [ids.user, `logistics-${ids.user}@filixer.test`],
    );
    await client.query(
      `insert into staff_members (id, user_id, store_id, role, status)
       values ($1, $2, $3, 'owner', 'active')
       on conflict do nothing`,
      [ids.staff, ids.user, ids.store],
    );

    const context = {
      user: {
        id: ids.user,
        email: `logistics-${ids.user}@filixer.test`,
        name: "Logistics Staff Tester",
      },
    };

    const shippingModule = await import("@/orpc/router/shipping.ts");
    const taxModule = await import("@/orpc/router/tax.ts");

    createZoneProc = createProcedureClient(shippingModule.createShippingZone, {
      context,
    });
    listZonesProc = createProcedureClient(shippingModule.listShippingZones, {
      context,
    });
    createRateProc = createProcedureClient(shippingModule.createShippingRate, {
      context,
    });
    calculateShippingProc = createProcedureClient(
      shippingModule.calculateShippingFee,
      { context },
    );
    deleteZoneProc = createProcedureClient(shippingModule.deleteShippingZone, {
      context,
    });

    createTaxProc = createProcedureClient(taxModule.createTaxRate, {
      context,
    });
    calculateTaxProc = createProcedureClient(taxModule.calculateTax, {
      context,
    });
    deleteTaxProc = createProcedureClient(taxModule.deleteTaxRate, {
      context,
    });
  });

  afterAll(async () => {
    if (sql) {
      await sql.query(`delete from staff_members where id = $1`, [ids.staff]);
      await sql.query(`delete from "user" where id = $1`, [ids.user]);
      await sql.query(`delete from stores where id = $1`, [ids.store]);
      await sql.end();
    }
  });

  it("creates shipping zone, adds tiered rates, calculates fee, and cascade deletes", async () => {
    // 1. Create Zone for Vietnam
    const zone = await createZoneProc({
      name: `Vietnam Zone ${randomUUID().slice(0, 6)}`,
      countries: ["VN"],
    });

    expect(zone.id).toBeDefined();
    expect(zone.countries).toEqual(["VN"]);

    const allZones = await listZonesProc({});
    expect(allZones.some((z: any) => z.id === zone.id)).toBe(true);

    // 2. Add flat rate
    const flatRate = await createRateProc({
      zoneId: zone.id,
      name: "Standard Flat 30k",
      type: "flat",
      price: 30000,
      minValue: null,
      maxValue: null,
    });
    expect(flatRate.price).toBe(30000);

    // 3. Add price-based free shipping rate for orders >= 500k
    const freeRate = await createRateProc({
      zoneId: zone.id,
      name: "Free Shipping >= 500k",
      type: "price_based",
      price: 0,
      minValue: 500000,
      maxValue: null,
    });
    expect(freeRate.price).toBe(0);

    // 4. Calculate fee for 800k order: matches both flat and free rate
    const feeRes800k = await calculateShippingProc({
      country: "VN",
      subtotal: 800000,
      weightKg: 1.0,
    });
    expect(feeRes800k.rates.length).toBe(2);
    expect(feeRes800k.rates.some((r: any) => r.price === 0)).toBe(true);
    expect(feeRes800k.rates.some((r: any) => r.price === 30000)).toBe(true);

    // 5. Calculate fee for 200k order: only matches flat rate
    const feeRes200k = await calculateShippingProc({
      country: "VN",
      subtotal: 200000,
      weightKg: 1.0,
    });
    expect(feeRes200k.rates.length).toBe(1);
    expect(feeRes200k.rates[0].price).toBe(30000);

    // 6. Delete zone (verifying cascade delete on rates)
    const delRes = await deleteZoneProc({ id: zone.id });
    expect(delRes.success).toBe(true);

    const checkRates = await sql!.query(
      `select count(*)::int as cnt from shipping_rates where zone_id = $1`,
      [zone.id],
    );
    expect(checkRates.rows[0].cnt).toBe(0);
  });

  it("creates tax rate, calculates inclusive VAT, and deletes rate", async () => {
    // 1. Create 10% tax-inclusive rate
    const tax = await createTaxProc({
      name: `VAT 10% Test ${randomUUID().slice(0, 6)}`,
      rate: 0.1,
      country: "VN",
      province: null,
      isInclusive: true,
      isActive: true,
    });
    expect(tax.rate).toBe(0.1);
    expect(tax.isInclusive).toBe(true);

    // 2. Calculate tax for 110,000 VND: 110000 - 110000 / 1.1 = 10,000 VND
    const calc = await calculateTaxProc({
      country: "VN",
      taxableAmount: 110000,
    });
    expect(calc.totalTax).toBe(10000);
    expect(calc.appliedRates.length).toBeGreaterThanOrEqual(1);

    // 3. Delete tax rate
    const del = await deleteTaxProc({ id: tax.id });
    expect(del.success).toBe(true);
  });
});
