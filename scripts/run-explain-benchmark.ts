import { Client } from "pg";

const client = new Client({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://postgres:postgres@localhost:5432/shop_admin",
});

await client.connect();

console.log("=== EXPLAIN (ANALYZE, BUFFERS) BENCHMARK REPORT (TASK-11.1) ===");

// 1. Fetch realistic IDs from the seed data
const custRes = await client.query("SELECT id FROM customers LIMIT 1;");
const customerId = custRes.rows[0]?.id;

const orderRes = await client.query("SELECT id FROM orders LIMIT 1;");
const orderId = orderRes.rows[0]?.id;

const locRes = await client.query("SELECT id FROM locations LIMIT 1;");
const locationId = locRes.rows[0]?.id;

const varRes = await client.query("SELECT id FROM product_variants LIMIT 1;");
const variantId = varRes.rows[0]?.id;

const discRes = await client.query("SELECT id FROM discounts LIMIT 1;");
const discountId = discRes.rows[0]?.id;

console.log(
  `Using sample parameters: customer=${customerId}, order=${orderId}, location=${locationId}, variant=${variantId}`,
);

// Helper to run EXPLAIN (ANALYZE, BUFFERS)
const runExplain = async (title: string, sql: string, params: any[] = []) => {
  console.log(`\n------------------------------------------------------------`);
  console.log(`QUERY: ${title}`);
  console.log(`SQL: ${sql.trim()}`);
  if (params.length > 0) console.log(`PARAMS: ${JSON.stringify(params)}`);
  console.log(`PLAN:`);
  const res = await client.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`, params);
  console.log(res.rows.map((r) => r["QUERY PLAN"]).join("\n"));
};

console.log(`\n============================================================`);
console.log(`PART 1: SEED-SIZE DATA (50 products, 100 orders, 3 warehouses)`);
console.log(`============================================================`);

await runExplain(
  "1. Orders list (status + fulfillment, created_at desc, limit 20)",
  `SELECT * FROM orders
   WHERE status = 'open' AND fulfillment_status = 'unfulfilled'
   ORDER BY created_at DESC NULLS LAST
   LIMIT 20;`,
);

await runExplain(
  "2. Orders by customer_id",
  `SELECT * FROM orders
   WHERE customer_id = $1
   ORDER BY created_at DESC NULLS LAST;`,
  [customerId],
);

await runExplain(
  "3. Order items by order_id (sum of quantity)",
  `SELECT coalesce(sum(quantity)::int, 0)
   FROM order_items
   WHERE order_id = $1;`,
  [orderId],
);

await runExplain(
  "4. Products list (status='active', updated_at desc, limit 20)",
  `SELECT * FROM products
   WHERE status = 'active'
   ORDER BY updated_at DESC NULLS LAST
   LIMIT 20;`,
);

await runExplain(
  "5. Inventory levels by location (updated_at desc, limit 20)",
  `SELECT * FROM inventory_levels
   WHERE location_id = $1
   ORDER BY updated_at DESC NULLS LAST
   LIMIT 20;`,
  [locationId],
);

await runExplain(
  "6. Inventory adjustments by variant (created_at desc, limit 20)",
  `SELECT * FROM inventory_adjustments
   WHERE variant_id = $1
   ORDER BY created_at DESC NULLS LAST
   LIMIT 20;`,
  [variantId],
);

await runExplain(
  "7. Audit logs (occurred_at desc, limit 50)",
  `SELECT * FROM audit_logs
   ORDER BY occurred_at DESC NULLS LAST
   LIMIT 50;`,
);

if (discountId) {
  await runExplain(
    "8. Discount usage records by discount_id",
    `SELECT * FROM discount_usage_records
     WHERE discount_id = $1
     ORDER BY created_at DESC NULLS LAST;`,
    [discountId],
  );
}

console.log(`\n============================================================`);
console.log(`PART 2: HIGH-VOLUME DATA SCALE (≥50k rows in orders & products)`);
console.log(`============================================================`);

console.log(
  "Generating 50,000 synthetic test orders and 20,000 synthetic products in temporary test table or isolated transaction...",
);

await client.query("BEGIN;");

// Generate 50k orders into orders table inside transaction
await client.query(
  `
  INSERT INTO orders (
    id, order_number, customer_id, customer_name, customer_phone, customer_email,
    status, financial_status, fulfillment_status, currency, subtotal_price,
    total_discounts, total_tax, total_shipping, total_price, payment_method,
    shipping_address, created_at
  )
  SELECT
    gen_random_uuid(),
    'SYNTH-' || g,
    $1,
    'Synthetic Customer ' || g,
    '0900000000',
    'synth' || g || '@example.com',
    (CASE WHEN g % 3 = 0 THEN 'open'::order_status WHEN g % 3 = 1 THEN 'archived'::order_status ELSE 'cancelled'::order_status END),
    (CASE WHEN g % 2 = 0 THEN 'paid'::order_financial_status ELSE 'pending'::order_financial_status END),
    (CASE WHEN g % 2 = 0 THEN 'unfulfilled'::order_fulfillment_status ELSE 'fulfilled'::order_fulfillment_status END),
    'VND',
    500000.00,
    0.00,
    0.00,
    30000.00,
    530000.00,
    'cod',
    '123 Synthetic St',
    now() - (g || ' minutes')::interval
  FROM generate_series(1, 50000) AS g;
`,
  [customerId],
);

// Generate 20k synthetic products into products table inside transaction
await client.query(`
  INSERT INTO products (
    id, title, slug, description, vendor, product_type, tags, status, created_at, updated_at
  )
  SELECT
    gen_random_uuid(),
    'Synthetic Áo Dài ' || g,
    'synth-product-' || g,
    'Synthetic description ' || g,
    'Synthetic Vendor',
    'Áo Dài',
    array['synthetic', 'demo'],
    (CASE WHEN g % 2 = 0 THEN 'active'::product_status ELSE 'draft'::product_status END),
    now() - (g || ' minutes')::interval,
    now() - (g || ' minutes')::interval
  FROM generate_series(1, 20000) AS g;
`);

// Analyze tables so planner has accurate statistics for the 50k dataset
await client.query("ANALYZE orders;");
await client.query("ANALYZE products;");

console.log(
  "Analyzing query plans under high volume (50k orders, 20k products):",
);

await runExplain(
  "[High-Volume] 1. Orders list (status + fulfillment, created_at desc, limit 20)",
  `SELECT * FROM orders
   WHERE status = 'open' AND fulfillment_status = 'unfulfilled'
   ORDER BY created_at DESC NULLS LAST
   LIMIT 20;`,
);

await runExplain(
  "[High-Volume] 2. Orders count with same filters",
  `SELECT count(*) FROM orders
   WHERE status = 'open' AND fulfillment_status = 'unfulfilled';`,
);

await runExplain(
  "[High-Volume] 3. Orders by customer_id (created_at desc, limit 20)",
  `SELECT * FROM orders
   WHERE customer_id = $1
   ORDER BY created_at DESC NULLS LAST
   LIMIT 20;`,
  [customerId],
);

await runExplain(
  "[High-Volume] 4. Products list (status='active', updated_at desc, limit 20)",
  `SELECT * FROM products
   WHERE status = 'active'
   ORDER BY updated_at DESC NULLS LAST
   LIMIT 20;`,
);

// Rollback synthetic data so database remains clean
await client.query("ROLLBACK;");
console.log(
  "\nRolled back 50,000 synthetic rows. Database restored to pristine demo parity state.",
);

await client.end();
console.log("\n=== BENCHMARK COMPLETE ===");
