-- Minimal dataset for e2e/real-data.spec.ts.
--
-- Prerequisite: migrations 0000..0005 applied, and one staff user created via
-- `POST /api/auth/sign-up/email` (better-auth owns the password hash):
--   email qc-review@filixer.test / password QcReview-2026!
--
-- Then:
--   psql "$DATABASE_URL" -f e2e/fixtures/seed-real-data.sql
--
-- The ids are fixed so the spec can deep-link into the smart collection.

-- `stores` has a primary key and nothing else: no unique constraint on `name`
-- (two stores may legitimately share a display name later), so `ON CONFLICT DO
-- NOTHING` can never fire and a second run of this seed would insert a second
-- store - and then a second staff row for it, because the `staff_members` join
-- below matches every store with that name. Guard it explicitly, the same way
-- `collection_rules` is guarded further down.
INSERT INTO stores (name, currency, locale, timezone)
SELECT 'Filixer Test Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh'
WHERE NOT EXISTS (SELECT 1 FROM stores WHERE name = 'Filixer Test Store');

INSERT INTO staff_members (user_id, store_id, role, status)
SELECT u.id, s.id, 'owner', 'active'
FROM "user" u, stores s
WHERE u.email = 'qc-review@filixer.test'
  AND s.name = 'Filixer Test Store'
ON CONFLICT DO NOTHING;

INSERT INTO products (id, title, slug, status, tags, vendor) VALUES
 ('50000000-0000-4000-a000-000000000501','Áo thun Cotton','ao-thun-cotton','active','{cotton,sale}','Filixer'),
 ('50000000-0000-4000-a000-000000000502','Quần Jean Slim','quan-jean-slim','active','{denim}','Filixer'),
 ('50000000-0000-4000-a000-000000000503','Áo khoác Gió','ao-khoac-gio','active','{outerwear}','Filixer'),
 ('50000000-0000-4000-a000-000000000504','Mũ Beanie','mu-beanie','active','{accessory}','Filixer')
ON CONFLICT (id) DO NOTHING;

INSERT INTO product_variants (product_id, title, sku, price) VALUES
 ('50000000-0000-4000-a000-000000000501','S','AT-001-S',550000),
 ('50000000-0000-4000-a000-000000000501','M','AT-001-M',620000),
 ('50000000-0000-4000-a000-000000000502','30','QJ-002-30',720000),
 ('50000000-0000-4000-a000-000000000503','L','AK-101-L',890000),
 ('50000000-0000-4000-a000-000000000504','Free','MB-103-F',180000)
ON CONFLICT DO NOTHING;

INSERT INTO collections (id, title, slug, description, type, rules_match_policy, is_published) VALUES
 ('50000000-0000-4000-a000-000000000601','Hàng mới về','hang-moi-ve','Sản phẩm mới trong 30 ngày, giá từ 500.000đ.','smart','all',true),
 ('50000000-0000-4000-a000-000000000602','Bộ sưu tập Thu Đông','bo-suu-tap-thu-dong','Tuyển chọn thủ công cho mùa Thu Đông.','manual','all',true)
ON CONFLICT (id) DO NOTHING;

-- `collection_rules` has no unique constraint, so `ON CONFLICT DO NOTHING`
-- cannot protect this row: re-running the seed would add a duplicate rule and
-- the editor would render the same condition twice. Guard it explicitly so the
-- fixture stays idempotent.
INSERT INTO collection_rules (collection_id, "column", relation, condition)
SELECT '50000000-0000-4000-a000-000000000601','price','greater_than','500000'
WHERE NOT EXISTS (
  SELECT 1 FROM collection_rules
  WHERE collection_id = '50000000-0000-4000-a000-000000000601'
);

INSERT INTO collection_products (collection_id, product_id, position) VALUES
 ('50000000-0000-4000-a000-000000000602','50000000-0000-4000-a000-000000000502',0),
 ('50000000-0000-4000-a000-000000000602','50000000-0000-4000-a000-000000000503',1),
 ('50000000-0000-4000-a000-000000000602','50000000-0000-4000-a000-000000000504',2)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- Phase 4 (inventory). Two locations and four stock rows so e2e/inventory.spec.ts
-- can assert a fixed grid: two variants x two locations, one of them low.
--
-- `locations` has no unique constraint on `name` for the same reason `stores`
-- does not, so the guard is explicit again. `inventory_levels` DOES have
-- `unique(variant_id, location_id)`, so there `ON CONFLICT DO NOTHING` is
-- correct — but it must still be idempotent, because the seed is run twice in
-- CI to prove exactly that.
-- ---------------------------------------------------------------------------
INSERT INTO locations (name, city, country, is_active, is_fulfillment_origin)
SELECT 'Kho HCM', 'HCM', 'VN', true, true
WHERE NOT EXISTS (SELECT 1 FROM locations WHERE name = 'Kho HCM');

INSERT INTO locations (name, city, country, is_active, is_fulfillment_origin)
SELECT 'Kho Hà Nội', 'Hà Nội', 'VN', true, true
WHERE NOT EXISTS (SELECT 1 FROM locations WHERE name = 'Kho Hà Nội');

INSERT INTO inventory_levels (variant_id, location_id, quantity)
SELECT v.id, l.id, seeded.quantity
FROM (VALUES ('AT-001-S', 'Kho HCM', 62), ('AT-001-S', 'Kho Hà Nội', 3),
             ('AT-001-M', 'Kho HCM', 16), ('AT-001-M', 'Kho Hà Nội', 54))
     AS seeded(sku, location_name, quantity)
JOIN product_variants v ON v.sku = seeded.sku
JOIN locations l ON l.name = seeded.location_name
ON CONFLICT (variant_id, location_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Phase 5 (customers). Three directory rows so e2e/customers.spec.ts can assert
-- shapes the screen has to handle: a four-tag customer (preview + "+2" badge), a
-- single-tag customer in another city, and a bare record with no email, no phone
-- and no address (the em dash columns).
--
-- `customers` has no unique constraint on `email` (it is a partial unique index
-- on `lower(email)`), so the guard is explicit; `customer_addresses` has a
-- partial unique on the default row per customer, which is why the default
-- address is inserted with a guard of its own.
-- ---------------------------------------------------------------------------
INSERT INTO customers (id, first_name, last_name, email, phone, tags)
SELECT seeded.id::uuid, seeded.first_name, seeded.last_name, seeded.email,
       seeded.phone, seeded.tags
FROM (VALUES
  ('70000000-0000-4000-a000-000000000701', 'An', 'Phạm',
   'an.pham@example.test', '0901234567',
   ARRAY['VIP','wholesale','HCM','loyal']::text[]),
  ('70000000-0000-4000-a000-000000000702', 'Bảo', 'Lê',
   'bao.le@example.test', '0902345678', ARRAY['retail']::text[]),
  ('70000000-0000-4000-a000-000000000703', 'Chi', 'Trần',
   NULL, NULL, ARRAY[]::text[])
) AS seeded(id, first_name, last_name, email, phone, tags)
WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.id = seeded.id::uuid);

INSERT INTO customer_addresses (id, customer_id, address_line1, city, is_default)
SELECT seeded.id::uuid, seeded.customer_id::uuid, seeded.address_line1,
       seeded.city, true
FROM (VALUES
  ('71000000-0000-4000-a000-000000000701', '70000000-0000-4000-a000-000000000701',
   '12 Nguyễn Huệ', 'HCM'),
  ('71000000-0000-4000-a000-000000000702', '70000000-0000-4000-a000-000000000702',
   '45 Hàng Bài', 'Hà Nội')
) AS seeded(id, customer_id, address_line1, city)
WHERE NOT EXISTS (SELECT 1 FROM customer_addresses a WHERE a.id = seeded.id::uuid);

-- Shipping: order creation refuses a destination with no rate ("no_rate"), so
-- the opt-in order specs need one zone + one flat rate to place their orders.
INSERT INTO shipping_zones (name, countries)
SELECT 'Việt Nam (QC fixture)', ARRAY['VN']::text[]
WHERE NOT EXISTS (
  SELECT 1 FROM shipping_zones WHERE name = 'Việt Nam (QC fixture)'
);

INSERT INTO shipping_rates (zone_id, name, type, price)
SELECT zone.id, 'Phí vận chuyển tiêu chuẩn', 'flat', 30000
FROM shipping_zones zone
WHERE zone.name = 'Việt Nam (QC fixture)'
  AND NOT EXISTS (
    SELECT 1 FROM shipping_rates rate WHERE rate.zone_id = zone.id
  );

-- ---------------------------------------------------------------------------
-- Detail screens need a row to render (`TASK-15.20`)
--
-- `/admin/orders/$id` and `/admin/discounts/$id` only build their real layout
-- once the row exists; without one they show an empty state, so a 390px sweep
-- can pass while the widest table of the order screen is never rendered at all.
-- One order with two items and one discount close that hole. Ids are fixed so a
-- spec can deep-link into them, and each insert is guarded on its id so applying
-- the fixture twice is a no-op.
-- ---------------------------------------------------------------------------
INSERT INTO orders (id, customer_id, customer_name, customer_phone,
                    customer_email, currency, subtotal_price, total_price,
                    payment_method, shipping_address, notes)
SELECT '72000000-0000-4000-a000-000000000701'::uuid,
       '70000000-0000-4000-a000-000000000701'::uuid,
       'An Phạm', '0901234567', 'an.pham@example.test', 'VND',
       1720000, 1720000, 'cod',
       '12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
       'Đơn mẫu của fixture: hai dòng hàng để trang chi tiết render bảng items.'
WHERE NOT EXISTS (
  SELECT 1 FROM orders WHERE id = '72000000-0000-4000-a000-000000000701'::uuid
);

INSERT INTO order_items (id, order_id, variant_id, product_title, variant_title,
                         sku, quantity, unit_price)
SELECT seeded.id::uuid, '72000000-0000-4000-a000-000000000701'::uuid,
       variants.id, 'Áo thun Cotton', seeded.variant_title, seeded.sku,
       seeded.quantity, seeded.unit_price
FROM (VALUES
  ('73000000-0000-4000-a000-000000000701', 'S', 'AT-001-S', 2, 550000::numeric),
  ('73000000-0000-4000-a000-000000000702', 'M', 'AT-001-M', 1, 620000::numeric)
) AS seeded(id, variant_title, sku, quantity, unit_price)
JOIN product_variants variants ON variants.sku = seeded.sku
WHERE NOT EXISTS (
  SELECT 1 FROM order_items WHERE id = seeded.id::uuid
);

INSERT INTO discounts (id, title, code, type, value, start_date, end_date,
                       is_active)
SELECT '74000000-0000-4000-a000-000000000701'::uuid, 'Giảm giá mùa hè',
       'SEED-SUMMER-10', 'percentage', 10,
       now() - interval '1 day', now() + interval '30 days', true
WHERE NOT EXISTS (
  SELECT 1 FROM discounts WHERE id = '74000000-0000-4000-a000-000000000701'::uuid
);
