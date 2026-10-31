-- Fixture for e2e/menu-actions.spec.ts.
--
-- Prerequisite: migrations applied and a user created through
-- `POST /api/auth/sign-up/email` with probe-menu@filixer.test.
--
--   psql "$DATABASE_URL" -f e2e/fixtures/seed-menu-actions.sql
--
-- The product starts `active` so the spec can prove the row menu's Archive
-- action wrote `archived`; the id is fixed so the spec can read the row back.

INSERT INTO stores (name, currency, locale, timezone)
SELECT 'Probe Menu Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh'
WHERE NOT EXISTS (SELECT 1 FROM stores WHERE name = 'Probe Menu Store');

INSERT INTO staff_members (user_id, store_id, role, status)
SELECT u.id, s.id, 'owner', 'active'
FROM "user" u, stores s
WHERE u.email = 'probe-menu@filixer.test'
  AND s.name = 'Probe Menu Store'
  AND NOT EXISTS (SELECT 1 FROM staff_members sm WHERE sm.user_id = u.id);

INSERT INTO products (id, title, slug, status, tags, vendor)
VALUES ('50000000-0000-4000-a000-000000000701', 'Probe Archive Tee',
        'probe-archive-tee', 'active', '{probe}', 'Probe')
ON CONFLICT (id) DO NOTHING;

INSERT INTO product_variants (product_id, title, sku, price)
SELECT '50000000-0000-4000-a000-000000000701', 'Default', 'PROBE-ARCH-1', 1000
WHERE NOT EXISTS (SELECT 1 FROM product_variants WHERE sku = 'PROBE-ARCH-1');
