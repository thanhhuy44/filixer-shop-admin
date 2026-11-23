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
  let updateRateProc: (input: any) => Promise<any>;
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
    updateRateProc = createProcedureClient(shippingModule.updateShippingRate, {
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
    expect(feeRes800k.fee).toBe(0);
    expect(feeRes800k.rateId).toBe(freeRate.id);

    // 5. Calculate fee for 200k order: only matches flat rate
    const feeRes200k = await calculateShippingProc({
      country: "VN",
      subtotal: 200000,
      weightKg: 1.0,
    });
    expect(feeRes200k.rates.length).toBe(1);
    expect(feeRes200k.fee).toBe(30000);
    expect(feeRes200k.rateId).toBe(flatRate.id);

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

  it("answers 400 VALIDATION_FAILED (not 500) when the merged rate contradicts itself", async () => {
    const zoneRes = await sql!.query(
      `insert into shipping_zones (name, countries) values ('Validation Zone', ARRAY['VN']) returning id`,
    );
    const zoneId = zoneRes.rows[0].id;

    // Branch 1 — a stored price_based rate switched to `flat` keeps its stored
    // threshold, so the request body alone looks valid (the schema `refine`
    // passes: type flat with no thresholds in the payload) and only the handler
    // sees the contradiction with the existing row.
    const tieredRate = await createRateProc({
      zoneId,
      name: "Tiered",
      type: "price_based",
      price: 15000,
      minValue: 1000,
      maxValue: 5000,
    });

    await expect(
      updateRateProc({ id: tieredRate.id, type: "flat" }),
    ).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
      status: 400,
      message: "Flat shipping rate cannot have min or max thresholds",
    });

    // Branch 2 — only `maxValue` is sent, so the schema cannot compare the pair;
    // the handler compares it with the stored `minValue` (1000) and rejects.
    await expect(
      updateRateProc({ id: tieredRate.id, maxValue: 500 }),
    ).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
      status: 400,
      message:
        "Maximum threshold must be greater than or equal to minimum threshold",
    });

    // Both throws happen before the UPDATE: the row is byte-for-byte unchanged.
    const after = await sql!.query(
      `select type, min_value, max_value from shipping_rates where id = $1`,
      [tieredRate.id],
    );
    expect(after.rows[0].type).toBe("price_based");
    expect(Number(after.rows[0].min_value)).toBe(1000);
    expect(Number(after.rows[0].max_value)).toBe(5000);

    await sql!.query(`delete from shipping_zones where id = $1`, [zoneId]);
  });

  it("enforces database check constraints on shipping rates (rejects invalid intervals with 23514)", async () => {
    const zoneRes = await sql!.query(
      `insert into shipping_zones (name, countries) values ('Constraint Zone', ARRAY['VN']) returning id`,
    );
    const zoneId = zoneRes.rows[0].id;

    // 1. Inverted threshold min=1000 max=500 -> must throw 23514
    await expect(
      sql!.query(
        `insert into shipping_rates (zone_id, name, type, price, min_value, max_value)
         values ($1, 'Inverted', 'price_based', 10000, 1000, 500)`,
        [zoneId],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    // 2. Negative threshold min=-100 -> must throw 23514
    await expect(
      sql!.query(
        `insert into shipping_rates (zone_id, name, type, price, min_value, max_value)
         values ($1, 'Negative Min', 'price_based', 10000, -100, 500)`,
        [zoneId],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    // 3. min=0 max=0 is valid (max >= min) -> must succeed
    const validRes = await sql!.query(
      `insert into shipping_rates (zone_id, name, type, price, min_value, max_value)
       values ($1, 'Zero Point', 'price_based', 10000, 0, 0)
       returning id`,
      [zoneId],
    );
    expect(validRes.rows.length).toBe(1);

    await sql!.query(`delete from shipping_zones where id = $1`, [zoneId]);
  });

  it("strictly drops unapproved keys and active server secret values via payment procedures", async () => {
    const paymentsModule = await import("@/orpc/router/payments.ts");
    const updateMethodProc = createProcedureClient(
      paymentsModule.updatePaymentMethod,
      {
        context: {
          user: {
            id: ids.user,
            email: `logistics-${ids.user}@filixer.test`,
            name: "Logistics Staff Tester",
          },
        },
      },
    );
    const getConfigProc = createProcedureClient(
      paymentsModule.getPaymentConfig,
      {
        context: {
          user: {
            id: ids.user,
            email: `logistics-${ids.user}@filixer.test`,
            name: "Logistics Staff Tester",
          },
        },
      },
    );

    const testSecret = "QcTestSecretValue-2026!";
    process.env.VNPAY_HASH_SECRET = testSecret;

    // 1. Post unapproved key 'vnpayHashSecret' to vnpay provider -> must be stripped
    await updateMethodProc({
      provider: "vnpay",
      settingsJson: {
        tmnCode: "DEMOV210",
        isSandbox: true,
        vnpayHashSecret: "qc-should-not-survive",
      },
    });

    const vnpayConfig = await getConfigProc({ provider: "vnpay" });
    expect(vnpayConfig.settingsJson.tmnCode).toBe("DEMOV210");
    expect(vnpayConfig.settingsJson.vnpayHashSecret).toBeUndefined();

    // Verify DB directly
    const vnpayDb = await sql!.query(
      `select settings_json from payment_methods where provider = 'vnpay'`,
    );
    expect(vnpayDb.rows[0].settings_json.vnpayHashSecret).toBeUndefined();

    // 2. Post exact active server secret value into an allowed field (instructions in cod) -> must be stripped!
    await updateMethodProc({
      provider: "cod",
      settingsJson: {
        instructions: testSecret,
      },
    });

    const codConfig = await getConfigProc({ provider: "cod" });
    expect(codConfig.settingsJson.instructions).toBeUndefined();

    const codDb = await sql!.query(
      `select settings_json from payment_methods where provider = 'cod'`,
    );
    expect(codDb.rows[0].settings_json.instructions).toBeUndefined();

    // 3. Post nested object containing active secret: bankName = { note: testSecret }
    await updateMethodProc({
      provider: "bank_transfer",
      settingsJson: {
        bankName: { note: testSecret },
        accountNumber: "0123456789",
      },
    });

    const bankConfig = await getConfigProc({ provider: "bank_transfer" });
    expect(bankConfig.settingsJson.bankName).toBeUndefined();
    expect(bankConfig.settingsJson.accountNumber).toBe("0123456789");

    const bankDb = await sql!.query(
      `select settings_json from payment_methods where provider = 'bank_transfer'`,
    );
    expect(bankDb.rows[0].settings_json.bankName).toBeUndefined();
    expect(bankDb.rows[0].settings_json.accountNumber).toBe("0123456789");

    delete process.env.VNPAY_HASH_SECRET;
  });
});
