-- ====================================================================
-- TASK-11.1: Query Plan Audit Benchmark Suite (EXPLAIN ANALYZE BUFFERS)
-- ====================================================================

-- 1. Orders list (filter status + fulfillment_status, sort created_at desc, limit 20)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM orders
WHERE status = 'open' AND fulfillment_status = 'unfulfilled'
ORDER BY created_at DESC NULLS LAST
LIMIT 20;

-- 2. Orders count with composite filter
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM orders
WHERE status = 'open' AND fulfillment_status = 'unfulfilled';

-- 3. Orders by customer_id
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM orders
WHERE customer_id = '737993cc-2f68-4065-8fda-3b0222d1d140'
ORDER BY created_at DESC NULLS LAST
LIMIT 20;

-- 4. Order items by order_id (correlated subquery item count aggregate)
EXPLAIN (ANALYZE, BUFFERS)
SELECT coalesce(sum(quantity)::int, 0)
FROM order_items
WHERE order_id = '34470f50-853d-4425-bfdd-1c0f9f58696d';

-- 5. Products list (status='active', sort updated_at desc, limit 20)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM products
WHERE status = 'active'
ORDER BY updated_at DESC NULLS LAST
LIMIT 20;

-- 6. Inventory levels by location (sort updated_at desc, limit 20)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM inventory_levels
WHERE location_id = 'c372a83a-6c96-4e94-8792-83064ec7b2ac'
ORDER BY updated_at DESC NULLS LAST
LIMIT 20;

-- 7. Inventory adjustments by variant (sort created_at desc, limit 20)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM inventory_adjustments
WHERE variant_id = 'f14d0967-2bb6-4f47-835c-19177d50620d'
ORDER BY created_at DESC NULLS LAST
LIMIT 20;

-- 8. Audit logs paginated (sort occurred_at desc, limit 50)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM audit_logs
ORDER BY occurred_at DESC NULLS LAST
LIMIT 50;

-- 9. Discount usage records by discount_id (sort created_at desc)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM discount_usage_records
WHERE discount_id = '8c77f7de-4a20-42c6-8176-98721cd28b60'
ORDER BY created_at DESC NULLS LAST;
