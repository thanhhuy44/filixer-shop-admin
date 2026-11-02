# Shop Admin Business Requirements Document (BRD)

## Executive Summary

This Business Requirements Document (BRD) formalizes the end-to-end specifications for **Shop Admin**, a comprehensive, modern e-commerce administration web application modeled after Shopify. Built on the repository's stack—**TanStack Start/Router/Query, React 19, shadcn/ui (`base-nova`, Base UI), Tailwind CSS v4, oRPC with Zod, Drizzle ORM + PostgreSQL, and better-auth**—Shop Admin empowers merchants, warehouse supervisors, fulfillment specialists, and marketing personnel to manage multi-location inventory, complex product matrix variations, orders, fulfillment lifecycle, discount promotions, customer intelligence, marketing campaigns, and store settings with real-time operational metrics and comprehensive auditability.

---

## Business Objectives / Background

1. **Unified Merchant Operations**: Replace fragmented spreadsheets and siloed tools with a single, highly performant administrative web portal for catalog, inventory, order processing, and promotions.
2. **Operational Accuracy & Inventory Integrity**: Ensure multi-location stock consistency with atomic inventory reservations, preventing stockouts and over-selling.
3. **Flexible Discount & Growth Engine**: Provide rule-based promotional capabilities (percentage, fixed amount, free shipping, minimum cart thresholds, per-customer limits) to accelerate conversion and customer retention.
4. **Fulfillment Transparency**: Track orders across standard fulfillment milestones (`Draft` -> `Pending` -> `Paid` -> `Partially Fulfilled` -> `Fulfilled` -> `Cancelled`) with carrier tracking and partial split-shipments.
5. **Security, Governance & Audit Trail**: Provide granular Role-Based Access Control (RBAC) across merchant personas and record immutable audit logs for sensitive modifications (pricing, stock adjustments, refunds, and permission changes).

---

## Scope

### In Scope

1. **Store Profile & Settings**: Base currency (e.g., VND, USD), primary locale (`vi`, `en`), timezone, weight/dimension units, store contact metadata.
2. **Staff Accounts & RBAC**: Personas with granular permissions (`Owner`, `Manager`, `Fulfillment`, `Marketing`), session handling via `better-auth`.
3. **Product Catalog & Variant Matrix**: Multi-option generation (e.g., Color x Size x Material), auto/manual SKU generation, barcode (EAN/UPC), tiered pricing, cost of goods sold (COGS), multi-asset media gallery with alt-text.
4. **Collections & Smart Categorization**: Manual curated collections and automated smart collections (rule-based matching on product tags, vendor, price range).
5. **Multi-Location Inventory**: Multiple warehouses/stores, stock levels (available, committed, reserved, damaged), stock adjustments with reason codes, transfer logs, low-stock threshold triggers.
6. **Customer Directory & Segments**: Customer profiles, multiple shipping/billing addresses, lifetime spent, total orders, last order date, tag-based segmentation.
7. **Discounts & Promotions Engine**: Coupon code vouchers and automatic promotions, percentage vs. fixed amount, free shipping, minimum order spend / quantity, usage caps (overall and per-customer), scheduling time windows.
8. **Orders & Fulfillment Lifecycle**: Order creation/drafting, tax and shipping calculation, line item packing, multi-location fulfillment, tracking number association, cancellation, return & refund restocking flows.
9. **Shipping, Tax & Payments Config**: Shipping zones with weight/rate brackets, regional tax rates, and payment methods (COD, Bank Transfer/VietQR, VNPay). Stripe is out of scope for the MVP.
10. **Marketing Campaigns & Banners**: Promotional banner management, banner schedule, campaign performance tracking.
11. **Dashboard Analytics & Audit Logs**: Real-time sales, order count, AOV, low stock alerts, top-selling items, administrative action audit trail.

### Out of Scope (MVP)

1. **Public Storefront / Customer-Facing App**: This project is exclusively the administration control plane (`/admin`). The customer storefront consumes catalog and order APIs separately.
2. **Multi-Tenant SaaS Isolation**: The initial core release targets a single merchant organization with multi-store/multi-location capability rather than a public multi-tenant SaaS platform where external strangers register new shops autonomously.
3. **Custom Liquid / Visual Theme Code Editor**: Shopify-like visual theme code modification is excluded; theme configurations are limited to promotional banner assets.
4. **Native Mobile App (iOS/Android)**: Responsive web application only (desktop & mobile viewport down to 390px).
5. **Third-Party App Store Ecosystem / Webhook Marketplace**: Custom 3rd-party developer app marketplace is deferred to future enterprise releases.

---

## Stakeholders & Personas

| Stakeholder / Persona                  | Role & Responsibilities                  | Key Interests                                                                    | Influence |
| -------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------- | --------- |
| **Shop Owner**                         | Business proprietor; executive authority | Profitability, revenue reports, store branding, payment gateways, staff access   | High      |
| **Store Manager**                      | Day-to-day operations lead               | Product catalog, pricing overrides, customer support, disputes, sales promotions | High      |
| **Inventory / Fulfillment Specialist** | Warehouse & logistics operator           | Stock intake, counts, physical transfers, packing orders, tracking numbers       | Medium    |
| **Marketing Coordinator**              | Growth & merchandising specialist        | Voucher codes, flash sales, promotional campaigns, banner placements             | Medium    |
| **System Administrator / DevOps**      | Technical infrastructure & security      | High availability, audit compliance, DB backups, payload budgets, zero data loss | High      |

---

## Domain Model & Entity Integrity Rules

### 1. Catalog & Products

- `products`: `id` (UUID), `title` (text, not null), `slug` (text, unique), `description` (text), `vendor` (text), `product_type` (text), `status` (`draft`, `active`, `archived`), `created_at`, `updated_at`.
- `product_options`: `id` (UUID), `product_id` (FK -> products.id, CASCADE), `name` (text, e.g. "Size", "Color"), `position` (int).
- `product_option_values`: `id` (UUID), `option_id` (FK -> product_options.id, CASCADE), `value` (text).
- `product_variants`: `id` (UUID), `product_id` (FK -> products.id, CASCADE), `title` (text, e.g. "Red / XL"), `sku` (text, unique), `barcode` (text), `price` (numeric(12,2), not null), `compare_at_price` (numeric(12,2)), `cost_price` (numeric(12,2)), `weight` (numeric(8,2)), `created_at`.
- `product_media`: `id` (UUID), `product_id` (FK -> products.id, CASCADE), `variant_id` (FK -> product_variants.id, SET NULL), `url` (text, not null), `alt_text` (text), `position` (int), `media_type` (`image`, `video`). Storage is backed by AWS S3 (or S3-compatible R2/MinIO) via client-side direct PUT using presigned URLs. Client-side compression is applied before upload; background worker image resizing is deferred to Phase 2+.
- **Integrity Rule**: A product in `active` status MUST have at least one variant with a price >= 0. SKU must be strictly unique across the entire catalog, including variants of archived products; no two coexisting variants can share a SKU (case-insensitive). Editing a variant's SKU is fully permitted (e.g. correcting a typo), which releases the old SKU value. A single product is capped at a maximum of **100 variants** to maintain performance and avoid unbounded Cartesian explosions.

### 2. Collections & Categorization

- `collections`: `id` (UUID), `title` (text), `slug` (text, unique), `description` (text), `type` (`manual`, `smart`), `rules_match_policy` (`all`, `any`), `image_url` (text), `is_published` (boolean).
- `collection_rules`: `id` (UUID), `collection_id` (FK -> collections.id, CASCADE), `column` (`tag`, `price`, `vendor`, `title`), `relation` (`equals`, `contains`, `greater_than`, `less_than`), `condition` (text).
- `collection_products`: `collection_id` (FK -> collections.id, CASCADE), `product_id` (FK -> products.id, CASCADE), `position` (int). Primary key `(collection_id, product_id)`.

### 3. Inventory & Locations

- `locations`: `id` (UUID), `name` (text, not null), `address_line1` (text), `city` (text), `country` (text), `is_active` (boolean), `is_fulfillment_origin` (boolean).
- `inventory_levels`: `id` (UUID), `variant_id` (FK -> product_variants.id, CASCADE), `location_id` (FK -> locations.id, RESTRICT), `available` (int, default 0), `committed` (int, default 0), `reserved` (int, default 0), `updated_at`. Unique constraint `(variant_id, location_id)`.
- `inventory_adjustments`: `id` (UUID), `variant_id` (FK), `location_id` (FK), `staff_id` (FK -> staff_members.id), `quantity_delta` (int, not 0), `reason` (`received`, `damaged`, `inventory_count`, `fulfillment`, `return`), `notes` (text), `created_at`.
- **Integrity Rule**: `available` quantity cannot be decremented below 0 unless the variant has `allow_overselling = true`.

### 4. Customers & Addresses

- `customers`: `id` (UUID), `first_name` (text), `last_name` (text), `email` (text, unique), `phone` (text), `tags` (text[]), `notes` (text), `total_spent` (numeric(12,2), default 0), `orders_count` (int, default 0), `created_at`.
- `customer_addresses`: `id` (UUID), `customer_id` (FK -> customers.id, CASCADE), `address_line1` (text), `address_line2` (text), `city` (text), `postal_code` (text), `country` (text), `phone` (text), `is_default` (boolean).

### 5. Discounts & Promotions

- `discounts`: `id` (UUID), `code` (text, unique), `title` (text), `type` (`percentage`, `fixed_amount`, `free_shipping`), `value` (numeric(10,2)), `min_requirement_type` (`none`, `min_spend`, `min_quantity`), `min_requirement_value` (numeric(12,2)), `applies_to` (`all`, `specific_collections`, `specific_products`), `usage_limit_total` (int, nullable), `usage_limit_per_customer` (int, default 1), `used_count` (int, default 0), `starts_at` (timestamptz, not null), `ends_at` (timestamptz, nullable), `is_active` (boolean).
- `discount_targets`: `discount_id` (FK -> discounts.id, CASCADE), `target_type` (`product`, `collection`), `target_id` (UUID).
- `discount_redemptions`: `id` (UUID), `discount_id` (FK -> discounts.id), `order_id` (FK -> orders.id), `customer_id` (FK -> customers.id), `discount_amount` (numeric(12,2)), `created_at`.
- **Integrity Rule**: Discount codes are uppercase alphanumeric. If `used_count >= usage_limit_total`, redemption attempts MUST be rejected with error `VOUCHER_EXHAUSTED`.

### 6. Orders & Fulfillment Lifecycle

- `orders`: `id` (UUID), `order_number` (text, unique, e.g., `#1001`), `customer_id` (FK -> customers.id, RESTRICT), `status` (`open`, `archived`, `cancelled`, default `'open'`), `financial_status` (`pending`, `paid`, `partially_refunded`, `refunded`, default `'pending'`), `fulfillment_status` (`unfulfilled`, `partially_fulfilled`, `fulfilled`, default `'unfulfilled'`), `currency` (varchar(3), default `'VND'`), `subtotal_price` (numeric(12,2)), `total_discounts` (numeric(12,2), default 0), `total_tax` (numeric(12,2), default 0), `total_shipping` (numeric(12,2), default 0), `total_price` (numeric(12,2)), `payment_method` (`cod`, `bank_transfer`, `vnpay`), `notes` (text), `created_at` (timestamptz, default now()), `updated_at` (timestamptz, default now()).
- `order_items`: `id` (UUID), `order_id` (FK -> orders.id, CASCADE), `variant_id` (FK -> product_variants.id, RESTRICT), `title` (text, not null), `variant_title` (text), `sku` (text, not null), `quantity` (int, min 1), `fulfilled_quantity` (int, default 0), `unit_price` (numeric(12,2), not null), `total_discount` (numeric(12,2), default 0), `created_at` (timestamptz, default now()).
- `order_fulfillments`: `id` (UUID), `order_id` (FK -> orders.id, CASCADE), `location_id` (FK -> locations.id, RESTRICT), `tracking_company` (text, not null), `tracking_number` (text, not null), `status` (`success`, `cancelled`, default `'success'`), `created_at` (timestamptz, default now()). In MVP, carrier name and tracking number are entered manually by fulfillment staff; direct carrier API webhooks (GHN, GHTK, ViettelPost) are deferred to subsequent releases.
- `order_fulfillment_items`: `id` (UUID), `fulfillment_id` (FK -> order_fulfillments.id, CASCADE), `order_item_id` (FK -> order_items.id, RESTRICT), `quantity` (int, min 1), `created_at` (timestamptz, default now()).
- `order_refunds`: `id` (UUID), `order_id` (FK -> orders.id, CASCADE), `staff_id` (FK -> user.id, SET NULL), `amount` (numeric(12,2), not null), `reason` (text), `restocked` (boolean, default false), `created_at` (timestamptz, default now()).
- **Integrity Rule 1 (Fulfillment)**: `fulfilled_quantity` on an order item cannot exceed `quantity`. When `fulfilled_quantity == quantity` across all line items, `orders.fulfillment_status` transitions automatically to `fulfilled`. If at least one item is fulfilled and remaining unfulfilled items exist, `fulfillment_status` is `partially_fulfilled`.
- **Integrity Rule 2 (Refund Cap)**: The cumulative sum of `order_refunds.amount` for an order cannot exceed `orders.total_price`. When cumulative refund equals `total_price`, `orders.financial_status` transitions automatically to `refunded`. If greater than 0 but less than `total_price`, status transitions to `partially_refunded`.
- **Integrity Rule 3 (Cancellation Guard & Mandatory Refund)**: An order can only be cancelled when `fulfillment_status == 'unfulfilled'`. If `financial_status` is `paid` or `partially_refunded`, cancellation requires full refund of the remaining balance in the same database transaction (`refundRemaining: true`), transitioning `financial_status -> 'refunded'` and `status -> 'cancelled'`. Attempting to cancel a paid/partially paid order without `refundRemaining: true` is strictly rejected with `INVALID_STATE_TRANSITION`.

### 7. Stores & Staff RBAC

- `stores`: `id` (UUID), `name` (text, not null), `contact_email` (text), `currency` (varchar(3), default 'VND'), `locale` (varchar(5), default 'vi-VN'), `timezone` (text, default 'Asia/Ho_Chi_Minh'), `weight_unit` (`kg`, `g`, `lb`, default 'kg'), `dimension_unit` (`cm`, `m`, `in`, default 'cm'), `created_at` (timestamptz, default now()), `updated_at` (timestamptz, default now()).
- `staff_members`: `id` (UUID), `user_id` (text, not null, FK -> better-auth `user.id`, CASCADE), `store_id` (UUID, not null, FK -> stores.id, CASCADE), `role` (`owner`, `manager`, `fulfillment`, `marketing`), `status` (`active`, `invited`, `suspended`, default 'active'), `created_at` (timestamptz, default now()), `updated_at` (timestamptz, default now()). Unique constraint `(user_id, store_id)`.

### 8. Shipping Zones & Rates Engine

- `shipping_zones`: `id` (UUID PK), `name` (text, not null), `countries` (text[], default `['VN']`), `created_at` (timestamptz, default now()), `updated_at` (timestamptz, default now()).
- `shipping_rates`: `id` (UUID PK), `zone_id` (FK -> shipping_zones.id, CASCADE), `name` (text, not null), `type` (`flat`, `price_based`, `weight_based`), `price` (numeric(12,2), not null), `min_value` (numeric(12,2), nullable), `max_value` (numeric(12,2), nullable), `created_at` (timestamptz, default now()), `updated_at` (timestamptz, default now()).
- **Integrity Rule 1 (Shipping Rate Constraints)**:
  - `price >= 0`.
  - When `type == 'flat'`: `min_value` and `max_value` must be `NULL`.
  - When `type == 'price_based'`: `min_value` (in VND) >= 0; if `max_value != NULL`, `max_value >= min_value`. Evaluated against order subtotal (`subtotal_price - total_discounts`).
  - When `type == 'weight_based'`: `min_value` (in kg) >= 0; if `max_value != NULL`, `max_value >= min_value`. Evaluated against total order weight.

### 9. Regional Taxes & Brackets

- `tax_rates`: `id` (UUID PK), `name` (text, not null, e.g. "VAT 8%", "VAT 10%"), `rate` (numeric(5,4), not null, e.g. `0.0800` for 8%; `0 <= rate <= 1.0000`), `country` (varchar(2), not null, default 'VN'), `province` (text, nullable; null = nationwide), `is_compound` (boolean, default false), `is_inclusive` (boolean, default false), `is_active` (boolean, default true), `created_at` (timestamptz, default now()), `updated_at` (timestamptz, default now()).
- **Integrity Rule 1 (Tax Computation)**: When `is_inclusive == true`, list prices already contain the tax amount (`tax = price - price / (1 + rate)`). When `is_inclusive == false`, tax is added on top of taxable subtotal (`tax = price * rate`).

### 10. Payment Providers & Gateway Webhooks (VNPay)

- `payment_methods`: `id` (UUID PK), `provider` (`cod`, `bank_transfer`, `vnpay`, unique), `title` (text, not null), `description` (text, nullable), `is_enabled` (boolean, not null, default false), `settings_json` (jsonb, not null, default `'{}'`), `created_at` (timestamptz, default now()), `updated_at` (timestamptz, default now()).
- **Integrity Rule 1 (Strict Secret Isolation)**: `payment_methods.settings_json` contains public configuration only (e.g. Bank Account details, VietQR template parameters, VNPay TMN Code, instructions for buyers). Sensitive gateway secrets (specifically `VNPAY_HASH_SECRET`) MUST NEVER be stored in the database or serialized to client queries; they reside strictly in `serverEnv` (`process.env`).
- **Integrity Rule 2 (VNPay IPN Verification & Constant-Time Comparison)**:
  - Incoming IPN signatures MUST be verified by sorting parameters alphabetically, excluding `vnp_SecureHash` and `vnp_SecureHashType`, calculating HMAC-SHA512 with `VNPAY_HASH_SECRET`, and comparing with `crypto.timingSafeEqual` to eliminate timing attack vectors.
  - Verification requires matching payment amount: `Number(vnp_Amount) === Math.round(Number(order.total_price) * 100)`. Mismatches reject with `RspCode: "04"`.
  - IPN processing MUST be idempotent: duplicate calls for an order already marked `paid` return `RspCode: "02"` without duplicate state mutations.

### 11. Marketing Campaigns & Banners

- `campaigns`: `id` (UUID), `title` (text), `status` (`scheduled`, `active`, `ended`), `starts_at` (timestamptz), `ends_at` (timestamptz), `utm_source` (text), `utm_campaign` (text), `budget` (numeric(12,2)).
- `banners`: `id` (UUID), `campaign_id` (FK -> campaigns.id, SET NULL), `title` (text), `image_url` (text), `link_url` (text), `placement` (`home_hero`, `category_top`, `cart_drawer`), `is_active` (boolean), `starts_at` (timestamptz), `ends_at` (timestamptz).

### 12. Governance & Audit Logging

- `audit_logs`: `id` (UUID), `actor_id` (FK -> users.id), `actor_email` (text), `action` (text, e.g. `product.update_price`, `inventory.adjust`, `order.refund`), `entity_type` (text), `entity_id` (text), `old_values` (jsonb), `new_values` (jsonb), `ip_address` (text), `created_at` (timestamptz, default now()).

---

## Functional Requirements (MoSCoW)

| ID             | Requirement                               | Priority | Owner              | Acceptance Criterion                                                                                                                                                                                                                                                                                            | Traceability |
| -------------- | ----------------------------------------- | -------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| **REQ-CAT-01** | Multi-variant matrix generation           | Must     | Backend / Frontend | When options (e.g. Size: S, M; Color: Red, Blue) are defined, 4 variant rows are auto-generated with unique SKU proposals.                                                                                                                                                                                      | OBJ-1        |
| **REQ-CAT-02** | SKU uniqueness & barcode check            | Must     | Backend            | Given duplicate SKU during insert/update, system returns `CONFLICT` error code.                                                                                                                                                                                                                                 | OBJ-2        |
| **REQ-CAT-03** | Product media gallery & reordering        | Should   | Frontend / Backend | User can upload multiple images, reorder via drag-and-drop, and assign specific image to a variant.                                                                                                                                                                                                             | OBJ-1        |
| **REQ-COL-01** | Smart collection automatic tagging        | Should   | Backend            | Given product tag matching smart collection rule (e.g., `tag equals summer`), product automatically appears in collection query without manual assignment.                                                                                                                                                      | OBJ-1        |
| **REQ-INV-01** | Multi-location stock allocation           | Must     | Backend            | Stock is tracked per `(variant_id, location_id)`. Updating stock records an immutable record in `inventory_adjustments`.                                                                                                                                                                                        | OBJ-2        |
| **REQ-INV-02** | Low stock threshold alert                 | Should   | Frontend / Backend | When `available <= low_stock_threshold`, item is tagged with warning badge and surfaced in dashboard alerts.                                                                                                                                                                                                    | OBJ-2        |
| **REQ-ORD-01** | Order creation & validation state machine | Must     | Backend            | Order moves through decoupled 3-axis transitions (`open`/`archived`/`cancelled`, `pending`/`paid`/`partially_refunded`/`refunded`, `unfulfilled`/`partially_fulfilled`/`fulfilled`). Cancelling a paid order mandates `refundRemaining: true`. Invalid transition throws structured `INVALID_STATE_TRANSITION`. | OBJ-4        |
| **REQ-ORD-02** | Split & partial fulfillment               | Must     | Backend / Frontend | Order items can be fulfilled across different warehouses with individual tracking numbers.                                                                                                                                                                                                                      | OBJ-4        |
| **REQ-ORD-03** | Refund & restocking flow                  | Must     | Backend / Frontend | Issuing refund allows restocking items back to origin location or writing off as damaged.                                                                                                                                                                                                                       | OBJ-2, OBJ-4 |
| **REQ-DIS-01** | Voucher validation & redemption cap       | Must     | Backend            | Voucher code with `usage_limit_total = 100` rejects 101st redemption attempt with `VOUCHER_EXHAUSTED`.                                                                                                                                                                                                          | OBJ-3        |
| **REQ-DIS-02** | Minimum spend & cart qualification        | Must     | Backend            | Cart with subtotal < `min_requirement_value` rejects voucher with `MIN_SPEND_NOT_MET`.                                                                                                                                                                                                                          | OBJ-3        |
| **REQ-CUS-01** | Customer profile & order history          | Must     | Frontend / Backend | Detail card shows customer's lifetime value (LTV), order frequency, and default shipping address.                                                                                                                                                                                                               | OBJ-1        |
| **REQ-STG-01** | Staff RBAC & permission guards            | Must     | Backend            | User with `Fulfillment` role attempting to edit product prices or invite staff receives `FORBIDDEN` error.                                                                                                                                                                                                      | OBJ-5        |
| **REQ-AUD-01** | Immutable audit trail                     | Must     | Backend            | All price changes, inventory adjustments, and refunds automatically append an entry to `audit_logs`.                                                                                                                                                                                                            | OBJ-5        |
| **REQ-MKT-01** | Banner scheduling                         | Could    | Frontend / Backend | Banner becomes active only when `now() >= starts_at && now() <= ends_at`.                                                                                                                                                                                                                                       | OBJ-3        |
| **REQ-ANL-01** | Real-time metric aggregation              | Should   | Backend / Frontend | Dashboard calculates gross sales, total orders, and average order value (AOV) over selectable date ranges (Today, 7D, 30D, Custom).                                                                                                                                                                             | OBJ-1        |
| **REQ-SHP-01** | Shipping zones & multi-tiered rates       | Must     | Backend / Frontend | Store owner/manager configures shipping zones and tiered rates (Flat rate, Price-based, Weight-based). Negative prices/thresholds or inverted intervals (`min > max`) are rejected with `VALIDATION_FAILED`.                                                                                                    | OBJ-1        |
| **REQ-TAX-01** | Regional tax rates & inclusive/exclusive  | Must     | Backend / Frontend | Tax rates configured per country/province with support for compound rates and tax-inclusive catalog pricing. Rate strictly bounded `0 <= rate <= 1.0000`.                                                                                                                                                       | OBJ-1        |
| **REQ-PAY-01** | Payment methods toggle & secret isolation | Must     | Backend / Frontend | Store enables/disables payment methods (`cod`, `bank_transfer`, `vnpay`) and edits public configurations. Server secrets (`VNPAY_HASH_SECRET`) are never saved in DB or returned in API responses.                                                                                                              | OBJ-5        |
| **REQ-PAY-02** | VNPay IPN verification & settlement       | Must     | Backend            | VNPay IPN webhook verifies HMAC-SHA512 using `crypto.timingSafeEqual`, validates amount matching `order.total_price * 100`, transitions order to `paid` idempotently, and returns standard response codes (`00`, `02`, `04`, `97`).                                                                             | OBJ-4, OBJ-5 |

---

## Non-Functional Requirements (MoSCoW)

| ID              | Requirement                      | Priority | Owner               | Acceptance Criterion                                                                                                                | Traceability |
| --------------- | -------------------------------- | -------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| **NFR-PERF-01** | Catalog query latency (p95)      | Must     | Backend             | List query for 10,000 products with pagination (20 items/page) executes with p95 < 150ms on PostgreSQL.                             | OBJ-1        |
| **NFR-PERF-02** | Frontend bundle & payload budget | Must     | Frontend            | First-load JS bundle < 250KB compressed; subsequent route transitions fetch < 40KB JSON payload.                                    | OBJ-1        |
| **NFR-A11Y-01** | Accessibility compliance         | Should   | Frontend / Designer | All form controls, interactive modals, and tables comply with WCAG 2.1 AA (contrast >= 4.5:1, keyboard navigable, aria attributes). | OBJ-1        |
| **NFR-SEC-01**  | Authentication & CSRF safety     | Must     | Backend             | All mutations require valid `better-auth` session token via HTTP-only cookie with SameSite protection.                              | OBJ-5        |
| **NFR-DATA-01** | Audit trail immutability         | Must     | Backend             | `audit_logs` table has no UPDATE or DELETE procedures exposed in the application layer.                                             | OBJ-5        |
| **NFR-RES-01**  | Mobile responsive viewport       | Should   | Frontend / Designer | Layout and tables adapt gracefully to mobile screens down to 390px viewport without horizontal layout breakage.                     | OBJ-1        |

---

## User Stories & Measurable Acceptance Criteria

### Domain 1: Product Catalog & Variants

#### Story US-CAT-01: Create Product with Variant Matrix

> **As a** Store Manager,  
> **I want to** specify option dimensions (e.g. Size, Color) and auto-generate variant combinations with price and SKU,  
> **So that** I can rapidly list multi-option merchandise without manual data-entry errors.

- **Priority**: Must
- **Owner**: Store Manager
- **Traceability**: REQ-CAT-01, OBJ-1
- **Acceptance Criteria**:
  - **Given** a product title "Oversized Hoodie" with options `Color = [Black, White]` and `Size = [M, L]`,
  - **When** the manager clicks "Generate Variants",
  - **Then** exactly 4 variant rows appear in the grid: `Black / M`, `Black / L`, `White / M`, `White / L` with suggested SKUs `HOODIE-BLK-M`, `HOODIE-BLK-L`, etc.
  - **And** submitting with an empty price on any variant halts submission with validation error `PRICE_REQUIRED`.

#### Story US-CAT-02: Prevent Duplicate SKU Collisions

> **As an** Inventory Specialist,  
> **I want** the system to enforce unique SKUs across the store,  
> **So that** barcodes and warehouse scanner integrations never point to conflicting items.

- **Priority**: Must
- **Owner**: Inventory Specialist
- **Traceability**: REQ-CAT-02, OBJ-2
- **Acceptance Criteria**:
  - **Given** an existing variant with SKU `TSHIRT-RED-S`,
  - **When** staff attempts to save another variant with SKU `TSHIRT-RED-S` (case-insensitive),
  - **Then** the procedure fails with error code `CONFLICT` and message "SKU already exists".

---

### Domain 2: Inventory & Multi-Location Stock

#### Story US-INV-01: Adjust Stock at Warehouse Location

> **As an** Inventory Specialist,  
> **I want to** record stock count adjustments with a specific reason code,  
> **So that** stock discrepancies are reconciled and traceable to a specific operator.

- **Priority**: Must
- **Owner**: Inventory Specialist
- **Traceability**: REQ-INV-01, OBJ-2
- **Acceptance Criteria**:
  - **Given** Variant `V-101` has 15 units `available` at location "Warehouse District 1",
  - **When** staff submits adjustment with `quantity_delta = -3`, `reason = 'damaged'`, `notes = 'Water damage in aisle 4'`,
  - **Then** `available` is updated to 12 in `inventory_levels`,
  - **And** an entry is created in `inventory_adjustments` with staff ID, timestamp, and audit trail.

---

### Domain 3: Discounts & Vouchers

#### Story US-DIS-01: Apply Voucher with Exhaustion Limit

> **As a** Marketing Coordinator,  
> **I want to** create a voucher code with an absolute redemption limit and minimum cart spend,  
> **So that** promotional spend stays within budget.

- **Priority**: Must
- **Owner**: Marketing Coordinator
- **Traceability**: REQ-DIS-01, REQ-DIS-02, OBJ-3
- **Acceptance Criteria**:
  - **Given** voucher `SALE50` (50,000 VND off, min spend 200,000 VND, max uses: 100, used: 100),
  - **When** an order checkout applies `SALE50`,
  - **Then** the validation procedure rejects it with error code `VOUCHER_EXHAUSTED`.
  - **Given** voucher `SALE50` with used: 99 and cart subtotal 150,000 VND,
  - **When** applied,
  - **Then** the procedure rejects it with error code `MIN_SPEND_NOT_MET`.

---

### Domain 4: Orders & Multi-Location Fulfillment

#### Story US-ORD-01: Split Shipment Fulfillment

> **As a** Fulfillment Specialist,  
> **I want to** fulfill part of an order from Warehouse A and the remaining items from Warehouse B,  
> **So that** out-of-stock items in one location do not stall available shipments.

- **Priority**: Must
- **Owner**: Fulfillment Specialist
- **Traceability**: REQ-ORD-02, OBJ-4
- **Acceptance Criteria**:
  - **Given** Order `#1005` containing 2x "Item A" and 2x "Item B",
  - **When** staff fulfills 2x "Item A" from "Warehouse North" with tracking number `VN-POST-12345`,
  - **Then** order `fulfillment_status` transitions to `partially_fulfilled`,
  - **And** `fulfilled_quantity` for "Item A" becomes 2, while "Item B" remains 0.
  - **When** subsequent fulfillment completes 2x "Item B" from "Warehouse South",
  - **Then** order `fulfillment_status` transitions automatically to `fulfilled`.

#### Story US-ORD-02: Safe Order Cancellation with Mandatory Financial Settlement

> **As a** Store Manager,  
> **I want** order cancellation to automatically require full refund of paid customer funds,  
> **So that** orders are never left cancelled while customer money remains unrefunded.

- **Priority**: Must
- **Owner**: Store Manager
- **Traceability**: REQ-ORD-01, OBJ-4
- **Acceptance Criteria**:
  - **Given** an unfulfilled Order with `financial_status == 'paid'`,
  - **When** calling `cancelOrder` with `refundRemaining == false`,
  - **Then** oRPC throws `INVALID_STATE_TRANSITION` (`{ from: 'open', to: 'cancelled', reason: 'Unrefunded balance must be refunded upon cancellation' }`).
  - **When** calling `cancelOrder` with `refundRemaining == true`,
  - **Then** `order_refunds` records the remaining balance in the same database transaction,
  - **And** `financial_status` transitions to `'refunded'`, and `status` transitions to `'cancelled'`.

#### Story US-ORD-03: Partial Order Refund and Inventory Restocking

> **As a** Store Manager,  
> **I want** the flexibility to refund returned items and selectively restock them to an active warehouse,  
> **So that** ledger accounting and physical inventory counts stay synchronized.

- **Priority**: Must
- **Owner**: Store Manager
- **Traceability**: REQ-ORD-03, OBJ-2, OBJ-4
- **Acceptance Criteria**:
  - **Given** a paid Order with total 500,000 VND and 2 fulfilled shirts,
  - **When** staff issues a refund of 250,000 VND with `restockItems` containing 1 shirt to Warehouse North,
  - **Then** `order_refunds` logs the refund amount,
  - **And** `orders.financial_status` transitions to `'partially_refunded'`,
  - **And** Warehouse North `inventory_levels.quantity` increases by 1 with an `inventory_adjustments` entry (`reason = 'received'`, `reference_id = refund.id`).

---

### Domain 5: Security, RBAC & Store Settings

#### Story US-SEC-01: Enforce Role-Based Action Boundaries

> **As a** Shop Owner,  
> **I want** non-admin staff roles to be restricted from sensitive store settings and financial reports,  
> **So that** commercial confidentiality and operational integrity are preserved.

- **Priority**: Must
- **Owner**: Shop Owner
- **Traceability**: REQ-STG-01, OBJ-5
- **Acceptance Criteria**:
  - **Given** an authenticated user with role `Fulfillment`,
  - **When** sending a request to `updateStoreSettings` or `deleteStaffMember`,
  - **Then** oRPC throws `FORBIDDEN` (HTTP 403 equivalent) and logs the unauthorized attempt.

---

### Domain 6: Shipping, Taxes & Payment Gateways

#### Story US-SHP-01: Multi-tiered Shipping Zone & Rate Configuration

> **As a** Shop Owner or Store Manager,  
> **I want to** configure shipping zones with flat, price-tiered, or weight-tiered rates,  
> **So that** customer orders are assessed realistic shipping fees based on destination and package profile.

- **Priority**: Must
- **Owner**: Shop Owner
- **Traceability**: REQ-SHP-01, OBJ-1
- **Acceptance Criteria**:
  - **Given** an authenticated user with `owner` or `manager` role,
  - **When** creating a rate with `type = 'price_based'`, `min_value = 500,000`, `price = 0` (free shipping on orders over 500k),
  - **Then** the shipping rate is saved and correctly applied when evaluating orders above 500,000 VND.
  - **When** creating a rate with `min_value = 500,000` and `max_value = 200,000` (inverted),
  - **Then** the procedure rejects with `VALIDATION_FAILED`.

#### Story US-TAX-01: Regional Tax Rate Management

> **As a** Shop Owner,  
> **I want to** establish standard tax rates (e.g. VAT 8% or 10%) and choose whether product catalog prices are tax-inclusive,  
> **So that** fiscal and tax reporting standards are strictly respected.

- **Priority**: Must
- **Owner**: Shop Owner
- **Traceability**: REQ-TAX-01, OBJ-1
- **Acceptance Criteria**:
  - **Given** a tax rate of 8% with `is_inclusive = true`,
  - **When** an order contains a 108,000 VND item,
  - **Then** the calculated tax portion is exactly 8,000 VND (`108,000 - 108,000 / 1.08`).
  - **Given** a tax rate of 8% with `is_inclusive = false`,
  - **When** an order contains a 100,000 VND item,
  - **Then** the calculated tax added to the total is 8,000 VND.

#### Story US-PAY-01: Secure VNPay IPN Webhook Processing

> **As a** Store Operator,  
> **I want** online VNPay customer payments to be verified securely and settled automatically,  
> **So that** fulfillment can proceed without manual bank reconciliation.

- **Priority**: Must
- **Owner**: Backend / Operator
- **Traceability**: REQ-PAY-01, REQ-PAY-02, OBJ-4, OBJ-5
- **Acceptance Criteria**:
  - **Given** an incoming VNPay IPN request with invalid checksum `vnp_SecureHash`,
  - **When** verified using constant-time comparison against HMAC-SHA512 of sorted query parameters,
  - **Then** the procedure returns `{ RspCode: "97", Message: "Invalid Checksum" }` without mutating the order.
  - **Given** an incoming IPN request where `vnp_Amount` does not equal `order.total_price * 100`,
  - **Then** the procedure returns `{ RspCode: "04", Message: "Invalid amount" }`.
  - **Given** a valid IPN request for an order that has already been marked `paid`,
  - **Then** the procedure returns `{ RspCode: "02", Message: "Order already confirmed" }` (idempotent).

---

## Technical Contracts: Procedures, Zod Schemas & Error Codes

### 1. Error Code Standards

All oRPC procedures throw standardized `ORPCError` instances using the following taxonomy:

| Error Code                 | HTTP Equivalent | Trigger Conditions                                                                                                                                |
| -------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UNAUTHORIZED`             | 401             | Missing or invalid authentication session cookie.                                                                                                 |
| `FORBIDDEN`                | 403             | Authenticated user lacks permission/role for the target entity or procedure.                                                                      |
| `NOT_FOUND`                | 404             | Target entity (product, order, customer, voucher) does not exist.                                                                                 |
| `CONFLICT`                 | 409             | Duplicate unique constraint violation (SKU, discount code, customer email).                                                                       |
| `VALIDATION_FAILED`        | 422             | Input payload fails Zod schema validation (e.g. negative price, invalid format).                                                                  |
| `INVALID_STATE_TRANSITION` | 400             | Order or fulfillment status transition is logically forbidden (returns structured `data: { from, to, reason }`).                                  |
| `INSUFFICIENT_STOCK`       | 400             | Inventory balance insufficient to fulfill or reserve items without overselling (returns structured `data: { locationId, available, requested }`). |
| `VOUCHER_EXHAUSTED`        | 400             | Discount code reached total maximum redemption limit.                                                                                             |
| `MIN_SPEND_NOT_MET`        | 400             | Order subtotal does not reach voucher minimum spend condition.                                                                                    |

### 2. Core oRPC Procedure Contracts (Zod Schemas)

#### Catalog: `createProduct`

```typescript
import { z } from "zod";

export const CreateProductInputSchema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  description: z.string().optional(),
  vendor: z.string().optional(),
  productType: z.string().optional(),
  status: z.enum(["draft", "active", "archived"]).default("draft"),
  options: z
    .array(
      z.object({
        name: z.string().min(1),
        position: z.number().int().min(0),
        values: z.array(z.string().min(1)).min(1),
      }),
    )
    .default([]),
  variants: z
    .array(
      z.object({
        title: z.string().min(1),
        sku: z.string().min(1, "SKU is required").max(100),
        barcode: z.string().max(100).optional(),
        price: z.number().min(0, "Price must be >= 0"),
        compareAtPrice: z.number().min(0).optional(),
        costPrice: z.number().min(0).optional(),
        weight: z.number().min(0).optional(),
        optionValues: z.record(z.string(), z.string()), // e.g. { "Size": "M", "Color": "Black" }
        initialStock: z
          .array(
            z.object({
              locationId: z.string().uuid(),
              available: z.number().int().min(0),
            }),
          )
          .optional(),
      }),
    )
    .min(1, "At least one variant is required")
    .max(100, "Maximum 100 variants per product"),
});

export const ProductOutputSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  status: z.enum(["draft", "active", "archived"]),
  createdAt: z.date(),
  updatedAt: z.date(),
});
```

#### Inventory: `adjustInventory`

```typescript
export const AdjustInventoryInputSchema = z.object({
  variantId: z.string().uuid(),
  locationId: z.string().uuid(),
  quantityDelta: z
    .number()
    .int()
    .refine((val) => val !== 0, "Delta cannot be 0"),
  reason: z.enum([
    "received",
    "damaged",
    "inventory_count",
    "fulfillment",
    "return",
  ]),
  notes: z.string().max(500).optional(),
});

export const AdjustInventoryOutputSchema = z.object({
  id: z.string().uuid(),
  variantId: z.string().uuid(),
  locationId: z.string().uuid(),
  previousAvailable: z.number().int(),
  newAvailable: z.number().int(),
  updatedAt: z.date(),
});
```

#### Discounts: `validateDiscount`

```typescript
export const ValidateDiscountInputSchema = z.object({
  code: z.string().min(1).trim().toUpperCase(),
  cartSubtotal: z.number().min(0),
  customerId: z.string().uuid().optional(),
  itemVariantIds: z.array(z.string().uuid()),
});

export const ValidateDiscountOutputSchema = z.object({
  discountId: z.string().uuid(),
  code: z.string(),
  type: z.enum(["percentage", "fixed_amount", "free_shipping"]),
  calculatedDiscountAmount: z.number().min(0),
  isValid: z.literal(true),
});
```

#### Orders: Lifecycle & Fulfillment Procedures

```typescript
export const OrderStatusSchema = z.enum(["open", "archived", "cancelled"]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const OrderFinancialStatusSchema = z.enum([
  "pending",
  "paid",
  "partially_refunded",
  "refunded",
]);
export type OrderFinancialStatus = z.infer<typeof OrderFinancialStatusSchema>;

export const OrderFulfillmentStatusSchema = z.enum([
  "unfulfilled",
  "partially_fulfilled",
  "fulfilled",
]);
export type OrderFulfillmentStatus = z.infer<
  typeof OrderFulfillmentStatusSchema
>;

export const OrderPaymentMethodSchema = z.enum([
  "cod",
  "bank_transfer",
  "vnpay",
]);
export type OrderPaymentMethod = z.infer<typeof OrderPaymentMethodSchema>;

export const CreateOrderInputSchema = z.object({
  customerId: z.string().uuid(),
  currency: z.string().length(3).default("VND"),
  paymentMethod: OrderPaymentMethodSchema,
  notes: z.string().optional(),
  discountCode: z.string().optional(),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.number().int().min(1),
        unitPrice: z.number().min(0),
      }),
    )
    .min(1, "Order must contain at least one item"),
  shippingFee: z.number().min(0).default(0),
  taxFee: z.number().min(0).default(0),
});

export const ListOrdersInputSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  status: OrderStatusSchema.optional(),
  financialStatus: OrderFinancialStatusSchema.optional(),
  fulfillmentStatus: OrderFulfillmentStatusSchema.optional(),
  q: z.string().optional(),
  dateRange: z
    .object({
      from: z.string().optional(),
      to: z.string().optional(),
    })
    .optional(),
});

export const MarkOrderPaidInputSchema = z.object({
  orderId: z.string().uuid(),
});

export const FulfillOrderInputSchema = z.object({
  orderId: z.string().uuid(),
  locationId: z.string().uuid(),
  trackingCompany: z.string().min(1, "Carrier name is required"),
  trackingNumber: z.string().min(1, "Tracking number is required"),
  notifyCustomer: z.boolean().default(true),
  items: z
    .array(
      z.object({
        orderItemId: z.string().uuid(),
        quantity: z.number().int().min(1),
      }),
    )
    .min(1, "At least one item must be fulfilled"),
});
// Canonical alias for backward compatibility
export const CreateFulfillmentInputSchema = FulfillOrderInputSchema;

export const FulfillmentOutputSchema = z.object({
  fulfillmentId: z.string().uuid(),
  orderId: z.string().uuid(),
  status: z.enum(["success", "cancelled"]),
  orderFulfillmentStatus: OrderFulfillmentStatusSchema,
});

export const CancelOrderInputSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().optional(),
  refundRemaining: z
    .boolean()
    .default(false)
    .describe(
      "Mandatory true when order has paid or partially_refunded financial status; releases unrefunded balance in the same transaction",
    ),
});

export const CancelOrderOutputSchema = z.object({
  orderId: z.string().uuid(),
  status: z.literal("cancelled"),
  financialStatus: z.enum(["pending", "refunded"]),
  refundAmount: z.number().optional(),
});

export const RefundOrderInputSchema = z.object({
  orderId: z.string().uuid(),
  amount: z.number().positive("Refund amount must be greater than 0"),
  reason: z.string().optional(),
  restockItems: z
    .array(
      z.object({
        orderItemId: z.string().uuid(),
        locationId: z.string().uuid(),
        quantity: z.number().int().min(1),
      }),
    )
    .optional(),
});

export const RefundOrderOutputSchema = z.object({
  refundId: z.string().uuid(),
  orderId: z.string().uuid(),
  amount: z.number(),
  financialStatus: z.enum(["partially_refunded", "refunded"]),
  restocked: z.boolean(),
});
```

### 3. Order State Machine & Transition Matrix

The order lifecycle is governed by three decoupled, orthogonal status dimensions with strict transaction boundaries:

| Action / Procedure        | Source State (`status`, `financial`, `fulfillment`)   | Target State (`status`, `financial`, `fulfillment`)         | Preconditions & Validation Guards                                                                                                                                                                           | Ledger & Inventory Side-Effects                                                                                                                                                                                        | Error Codes on Violation                                                                                       |
| ------------------------- | ----------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `createOrder`             | _(none)_                                              | `open`, `pending`, `unfulfilled`                            | Valid customer, valid variant IDs, items count >= 1.                                                                                                                                                        | _(No stock reserved in MVP; committed remains 0)_                                                                                                                                                                      | `NOT_FOUND`, `VALIDATION_FAILED`                                                                               |
| `markOrderPaid`           | `open`, `pending`, `*`                                | `open`, `paid`, _(unchanged)_                               | `status == 'open'` AND `financial_status == 'pending'`.                                                                                                                                                     | None (records audit log).                                                                                                                                                                                              | `INVALID_STATE_TRANSITION` (`{ from: 'pending', to: 'paid' }`)                                                 |
| `fulfillOrderItems`       | `open`, `*`, `unfulfilled` OR `partially_fulfilled`   | `open`, _(unchanged)_, `partially_fulfilled` OR `fulfilled` | `status == 'open'` AND `fulfillment_status != 'fulfilled'`. Each item `quantity <= (quantity - fulfilled_quantity)`. Target location must have sufficient stock: `inventory_levels.quantity >= fulfillQty`. | Atomically decrements `inventory_levels.quantity` at `locationId`. Appends `inventory_adjustments` with `reason = 'fulfillment'`, `reference_id = fulfillment.id`.                                                     | `INVALID_STATE_TRANSITION`, `INSUFFICIENT_STOCK` (`{ locationId, available, requested }`), `VALIDATION_FAILED` |
| `cancelOrder` _(Pending)_ | `open`, `pending`, `unfulfilled`                      | `cancelled`, `pending`, _(unchanged)_                       | `status == 'open'` AND `fulfillment_status == 'unfulfilled'`.                                                                                                                                               | None.                                                                                                                                                                                                                  | `INVALID_STATE_TRANSITION` (if fulfilled or partially fulfilled)                                               |
| `cancelOrder` _(Paid)_    | `open`, `paid` OR `partially_refunded`, `unfulfilled` | `cancelled`, `refunded`, _(unchanged)_                      | `status == 'open'` AND `fulfillment_status == 'unfulfilled'`. `refundRemaining == true` is **mandatory**.                                                                                                   | Creates `order_refunds` for the entire remaining unrefunded balance (`total_price - refunded_amount`). Transitions financial status to `refunded` in the same transaction.                                             | `INVALID_STATE_TRANSITION` (if `refundRemaining != true` or already fulfilled)                                 |
| `refundOrder`             | `open`, `paid` OR `partially_refunded`, `*`           | `open`, `partially_refunded` OR `refunded`, _(unchanged)_   | `amount > 0` AND `amount <= (total_price - refunded_amount)`. Cannot refund `pending` order.                                                                                                                | Creates `order_refunds`. If `restockItems` supplied: atomically increments `inventory_levels.quantity` at target `locationId`, appends `inventory_adjustments` with `reason = 'received'`, `reference_id = refund.id`. | `INVALID_STATE_TRANSITION`, `VALIDATION_FAILED` (`{ maxRefundable, requested }`)                               |
| `archiveOrder`            | `open`, `paid` OR `refunded`, `fulfilled`             | `archived`, _(unchanged)_, _(unchanged)_                    | Order must be completely fulfilled AND financially settled (`paid` or `refunded`).                                                                                                                          | None.                                                                                                                                                                                                                  | `INVALID_STATE_TRANSITION`                                                                                     |

#### Media & Storage: `generateMediaPresignedUrl` (S3 Upload)

```typescript
export const GeneratePresignedUrlInputSchema = z.object({
  filename: z.string().min(1, "Filename is required").max(255),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  sizeBytes: z
    .number()
    .int()
    .max(10 * 1024 * 1024, "Max image size is 10MB"),
});

export const GeneratePresignedUrlOutputSchema = z.object({
  uploadUrl: z.string().url(),
  fileUrl: z.string().url(),
  key: z.string(),
  expiresInSeconds: z.number().int().default(300),
});
```

#### Payments: `verifyVnpayIpn` (VNPay Gateway Webhook / IPN) & Configuration

```typescript
export const PaymentProviderSchema = z.enum(["cod", "bank_transfer", "vnpay"]);
export type PaymentProvider = z.infer<typeof PaymentProviderSchema>;

export const PaymentMethodOutputSchema = z.object({
  id: z.string().uuid(),
  provider: PaymentProviderSchema,
  title: z.string(),
  description: z.string().nullable(),
  isEnabled: z.boolean(),
  settingsJson: z.record(z.string(), z.unknown()), // Public tenant config only; NEVER exposes VNPAY_HASH_SECRET
  updatedAt: z.string(),
});

export const UpdatePaymentMethodInputSchema = z.object({
  provider: PaymentProviderSchema,
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  isEnabled: z.boolean().optional(),
  settingsJson: z.record(z.string(), z.unknown()).optional(),
});

export const CreateVnpayPaymentUrlInputSchema = z.object({
  orderId: z.string().uuid(),
  ipAddress: z.string().default("127.0.0.1"),
  bankCode: z.string().optional(),
  locale: z.enum(["vn", "en"]).default("vn"),
});

export const CreateVnpayPaymentUrlOutputSchema = z.object({
  paymentUrl: z.string().url(),
  orderId: z.string().uuid(),
  txnRef: z.string(),
});

export const VnpayIpnInputSchema = z.object({
  vnp_TmnCode: z.string().optional(),
  vnp_Amount: z.string().min(1),
  vnp_BankCode: z.string().optional(),
  vnp_BankTranNo: z.string().optional(),
  vnp_CardType: z.string().optional(),
  vnp_PayDate: z.string().optional(),
  vnp_OrderInfo: z.string().optional(),
  vnp_TransactionNo: z.string().optional(),
  vnp_ResponseCode: z.string().min(2).max(2),
  vnp_TransactionStatus: z.string().optional(),
  vnp_TxnRef: z.string().min(1),
  vnp_SecureHashType: z.string().optional(),
  vnp_SecureHash: z.string().min(1),
});

export const VnpayIpnOutputSchema = z.object({
  RspCode: z.enum(["00", "01", "02", "04", "97", "99"]),
  Message: z.string(),
});
```

#### Shipping: Zones & Calculation Procedures

```typescript
export const ShippingRateTypeSchema = z.enum([
  "flat",
  "price_based",
  "weight_based",
]);
export type ShippingRateType = z.infer<typeof ShippingRateTypeSchema>;

export const CreateShippingZoneInputSchema = z.object({
  name: z.string().min(1, "Zone name is required").max(100),
  countries: z
    .array(
      z
        .string()
        .length(2, "Country code must be 2 characters (ISO-3166 alpha-2)"),
    )
    .min(1, "At least one country is required"),
});

export const UpdateShippingZoneInputSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100).optional(),
  countries: z.array(z.string().length(2)).min(1).optional(),
});

export const ShippingZoneOutputSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  countries: z.array(z.string()),
  ratesCount: z.number().int().default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const CreateShippingRateInputSchema = z
  .object({
    zoneId: z.string().uuid(),
    name: z.string().min(1, "Rate name is required").max(100),
    type: ShippingRateTypeSchema,
    price: z.number().min(0, "Shipping fee must be non-negative"),
    minValue: z.number().min(0).nullable().optional(),
    maxValue: z.number().min(0).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.type === "flat") {
        return data.minValue == null && data.maxValue == null;
      }
      if (data.minValue != null && data.maxValue != null) {
        return data.maxValue >= data.minValue;
      }
      return true;
    },
    {
      message:
        "Flat rates cannot have thresholds; tiered rates require maxValue >= minValue",
      path: ["maxValue"],
    },
  );

export const UpdateShippingRateInputSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100).optional(),
  type: ShippingRateTypeSchema.optional(),
  price: z.number().min(0).optional(),
  minValue: z.number().min(0).nullable().optional(),
  maxValue: z.number().min(0).nullable().optional(),
});

export const ShippingRateOutputSchema = z.object({
  id: z.string().uuid(),
  zoneId: z.string().uuid(),
  name: z.string(),
  type: ShippingRateTypeSchema,
  price: z.number(),
  minValue: z.number().nullable(),
  maxValue: z.number().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const CalculateShippingFeeInputSchema = z.object({
  country: z.string().length(2).default("VN"),
  subtotal: z.number().min(0),
  weightKg: z.number().min(0).default(0),
});

export const CalculateShippingFeeOutputSchema = z.object({
  rates: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      type: ShippingRateTypeSchema,
      price: z.number(),
    }),
  ),
});
```

#### Taxes: Regional Rates & Calculation Procedures

```typescript
export const TaxRateOutputSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  rate: z.number().min(0).max(1),
  country: z.string().length(2),
  province: z.string().nullable(),
  isCompound: z.boolean(),
  isInclusive: z.boolean(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const CreateTaxRateInputSchema = z.object({
  name: z.string().min(1, "Tax rate name is required").max(100),
  rate: z
    .number()
    .min(0, "Rate must be non-negative")
    .max(1, "Rate cannot exceed 100%"),
  country: z.string().length(2).default("VN"),
  province: z.string().nullable().optional(),
  isCompound: z.boolean().default(false),
  isInclusive: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const UpdateTaxRateInputSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100).optional(),
  rate: z.number().min(0).max(1).optional(),
  country: z.string().length(2).optional(),
  province: z.string().nullable().optional(),
  isCompound: z.boolean().optional(),
  isInclusive: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const CalculateTaxInputSchema = z.object({
  country: z.string().length(2).default("VN"),
  province: z.string().optional(),
  taxableAmount: z.number().min(0),
});

export const CalculateTaxOutputSchema = z.object({
  totalTax: z.number(),
  appliedRates: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      rate: z.number(),
      amount: z.number(),
      isInclusive: z.boolean(),
    }),
  ),
});
```

### 4. VNPay IPN Reconciliation & Idempotency Specification

The VNPay IPN (Instant Payment Notification) endpoint operates under a zero-trust webhook model:

| Check / Condition              | VNPay RspCode            | Order State Effect           | Audit Log Action                     | Notes & Security Requirements                                                                           |
| ------------------------------ | ------------------------ | ---------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Checksum Mismatch              | `"97"`                   | None (Unchanged)             | `payment.vnpay_checksum_failed`      | Evaluated with `crypto.timingSafeEqual` over HMAC-SHA512. Rejects forged requests.                      |
| Order Not Found                | `"01"`                   | None (Unchanged)             | `payment.vnpay_order_not_found`      | Order with `order_number == vnp_TxnRef` or `id == vnp_TxnRef` not present in database.                  |
| Order Already Confirmed        | `"02"`                   | None (Idempotent)            | `payment.vnpay_idempotent_duplicate` | Order already marked `financial_status == 'paid'`. Prevents duplicate inventory or financial mutations. |
| Amount Mismatch                | `"04"`                   | None (Unchanged)             | `payment.vnpay_amount_mismatch`      | `Number(vnp_Amount) !== Math.round(Number(total_price) * 100)`. Prevents underpayment attacks.          |
| Gateway Processing Failure     | `"99"` _(or any non-00)_ | None (Pending)               | `payment.vnpay_gateway_failed`       | Customer cancelled or card payment failed at gateway. Order remains pending for retry.                  |
| Valid Signature & Amount Match | `"00"`                   | `financial_status -> 'paid'` | `payment.vnpay_success`              | Full settlement confirmed. Updates order within transaction and records payment reference.              |

#### Staff & Session: `staff.me` (Current Staff Profile, Store & Accessible Modules)

```typescript
export const StaffRoleSchema = z.enum([
  "owner",
  "manager",
  "fulfillment",
  "marketing",
]);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const StaffModuleSchema = z.enum([
  "dashboard",
  "orders",
  "products",
  "collections",
  "inventory",
  "customers",
  "discounts",
  "campaigns",
  "settings",
  "audit_logs",
]);
export type StaffModule = z.infer<typeof StaffModuleSchema>;

export const StaffMeOutputSchema = z.object({
  user: z.object({
    id: z.string(),
    email: z.string().email(),
    name: z.string(),
    image: z.string().nullable().optional(),
  }),
  staff: z.object({
    id: z.string().uuid(),
    storeId: z.string().uuid(),
    role: StaffRoleSchema,
    status: z.enum(["active", "invited", "suspended"]),
  }),
  store: z.object({
    id: z.string().uuid(),
    name: z.string(),
    currency: z.string().length(3), // 'VND' | 'USD'
    locale: z.string(), // 'vi-VN' | 'en-US'
    timezone: z.string(), // 'Asia/Ho_Chi_Minh'
  }),
  permissions: z.array(z.string()),
  accessibleModules: z.array(StaffModuleSchema),
});
```

### Role-to-Module Navigation & Permission Matrix

The sidebar layout shell dynamically renders navigation links and enforces route guards based on `staff.me.accessibleModules` and `staff.me.role`:

| Module ID     | Route Path           |  Owner   |   Manager   |         Fulfillment         |  Marketing  | Primary Capabilities                                               |
| ------------- | -------------------- | :------: | :---------: | :-------------------------: | :---------: | ------------------------------------------------------------------ |
| `dashboard`   | `/admin`             | **Yes**  |   **Yes**   |           **Yes**           |   **Yes**   | Sales analytics, operations metrics, or marketing telemetry        |
| `orders`      | `/admin/orders`      | **Yes**  |   **Yes**   |           **Yes**           |  _Hidden_   | Fulfillment team can view line items and perform split-shipments   |
| `products`    | `/admin/products`    | **Yes**  |   **Yes**   |         _Read Only_         | _Read Only_ | Owner/Manager edit catalog; Fulfillment & Marketing have view-only |
| `collections` | `/admin/collections` | **Yes**  |   **Yes**   |          _Hidden_           | _Read Only_ | Product categorization and smart collection tag rules              |
| `inventory`   | `/admin/inventory`   | **Yes**  |   **Yes**   |           **Yes**           |  _Hidden_   | Stock counts, adjustments by location with mandatory reason code   |
| `customers`   | `/admin/customers`   | **Yes**  |   **Yes**   | _Hidden (order scope only)_ |   **Yes**   | Owner/Manager/Marketing access profiles & segments                 |
| `discounts`   | `/admin/discounts`   | **Yes**  |   **Yes**   |          _Hidden_           |   **Yes**   | Voucher codes, percentage/fixed amounts, usage limits              |
| `campaigns`   | `/admin/campaigns`   | **Yes**  |   **Yes**   |          _Hidden_           |   **Yes**   | Promotional banners, active time window scheduling                 |
| `settings`    | `/admin/settings`    | **Full** | **Partial** |          _Hidden_           |  _Hidden_   | Owner accesses all tabs; Manager accesses General/Locations        |
| `audit_logs`  | `/admin/audit-logs`  | **Yes**  | _Read Only_ |          _Hidden_           |  _Hidden_   | Immutable administrative audit log inspection                      |

> **Enforcement Contract**: Navigation visibility (rendering sidebar links) is driven client-side by `staff.me.accessibleModules`. Granular capability limits in the table above (e.g. `Read Only` for catalog or `Hidden (order scope only)` for customer records) are security contracts enforced server-side via `staff.me` session validation and oRPC procedure middlewares, preventing unauthorized API mutations regardless of UI state.

#### Granular Settings Sub-Tab Permissions:

- `General`: Owner (RW), Manager (RW).
- `Locations`: Owner (RW), Manager (RW), Fulfillment (R).
- `Shipping & Delivery`: Owner (RW), Manager (R).
- `Payments & Taxes`: Owner (RW), Manager (R).
- `Staff & Permissions (RBAC)`: Owner (RW - invite, update role, suspend), Manager (R - list only).

---

### Environment Variables Contract

The implementation requires the following environment variables to be declared in `.env.example` and validated via `@t3-oss/env-core` in `src/env.ts`:

| Variable               | Scope  | Purpose                                     | Example                                              |
| ---------------------- | ------ | ------------------------------------------- | ---------------------------------------------------- |
| `DATABASE_URL`         | Server | PostgreSQL connection string                | `postgresql://postgres:postgres@localhost:5432/mydb` |
| `BETTER_AUTH_SECRET`   | Server | Secret for signing auth tokens & sessions   | `better-auth-secret-32-chars-long`                   |
| `BETTER_AUTH_URL`      | Server | Canonical base URL for auth redirects       | `http://localhost:3000`                              |
| `S3_BUCKET`            | Server | S3 bucket name for product images           | `filixer-shop-admin-media`                           |
| `S3_REGION`            | Server | AWS region                                  | `ap-southeast-1`                                     |
| `S3_ACCESS_KEY_ID`     | Server | S3 API Access Key ID                        | `AKIAIOSFODNN7EXAMPLE`                               |
| `S3_SECRET_ACCESS_KEY` | Server | S3 API Secret Access Key                    | `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY`           |
| `S3_ENDPOINT`          | Server | Optional endpoint for MinIO / Cloudflare R2 | `https://s3.ap-southeast-1.amazonaws.com`            |
| `VNPAY_TMN_CODE`       | Server | VNPay Merchant Terminal Code                | `VNPAYMN1`                                           |
| `VNPAY_HASH_SECRET`    | Server | VNPay SHA512 Hash Secret                    | `VNPAYHASHSECRETKEY`                                 |
| `VNPAY_URL`            | Server | VNPay payment gateway redirect URL          | `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html` |
| `VITE_APP_TITLE`       | Client | UI Browser title                            | `Shop Admin`                                         |

---

## Internationalization (i18n) Key Matrix (`en` & `vi`)

All user-facing text strings are managed through a structured dot-notation dictionary schema (`src/i18n/locales/en.json` and `src/i18n/locales/vi.json`). Every key in `en` must have an exact 1:1 match in `vi`, enforced by automated test assertion `src/test/i18n.test.ts`.

### 1. Key Taxonomy Rules

- `nav.<module>`: Main sidebar module names.
- `nav.sub_<section>`: Sub-navigation tabs (e.g. inside `/settings`).
- `role.<role_name>`: Staff roles displayed in UI and badges.
- `action.<verb>`: Buttons, trigger labels, and interactive actions.
- `status.<state>`: Lifecycle statuses for products, orders, inventory, and staff.
- `error.<code_lowercase>`: Standard user-facing error messages corresponding to oRPC error codes.
- `table.<column>`: Data table column headers.

### 2. Core Dictionary Matrix

| Key                          | English (`en`)                    | Vietnamese (`vi`)                   |
| ---------------------------- | --------------------------------- | ----------------------------------- |
| `nav.dashboard`              | Dashboard                         | Bảng điều khiển                     |
| `nav.orders`                 | Orders                            | Đơn hàng                            |
| `nav.products`               | Products                          | Sản phẩm                            |
| `nav.collections`            | Collections                       | Danh mục sản phẩm                   |
| `nav.inventory`              | Inventory                         | Tồn kho                             |
| `nav.customers`              | Customers                         | Khách hàng                          |
| `nav.discounts`              | Discounts                         | Khuyến mãi & voucher                |
| `nav.campaigns`              | Campaigns                         | Chiến dịch & banner                 |
| `nav.settings`               | Settings                          | Cài đặt                             |
| `nav.audit_logs`             | Audit Logs                        | Nhật ký hệ thống                    |
| `nav.sub_general`            | General                           | Cài đặt chung                       |
| `nav.sub_locations`          | Locations & Warehouses            | Kho hàng & Chi nhánh                |
| `nav.sub_shipping`           | Shipping & Delivery               | Vận chuyển & Giao nhận              |
| `nav.sub_payments`           | Payments & Taxes                  | Thanh toán & Thuế                   |
| `nav.sub_staff`              | Staff & Permissions (RBAC)        | Nhân sự & Phân quyền                |
| `role.owner`                 | Store Owner                       | Chủ cửa hàng                        |
| `role.manager`               | Store Manager                     | Quản lý cửa hàng                    |
| `role.fulfillment`           | Fulfillment Specialist            | Nhân viên kho vận                   |
| `role.marketing`             | Marketing Specialist              | Chuyên viên tiếp thị                |
| `action.save`                | Save changes                      | Lưu thay đổi                        |
| `action.cancel`              | Cancel                            | Hủy                                 |
| `action.delete`              | Delete                            | Xóa                                 |
| `action.create_product`      | Add product                       | Thêm sản phẩm                       |
| `action.fulfill`             | Fulfill items                     | Giao hàng                           |
| `action.refund`              | Refund order                      | Hoàn tiền                           |
| `action.adjust_stock`        | Adjust inventory                  | Điều chỉnh tồn kho                  |
| `action.invite_staff`        | Invite staff member               | Mời nhân sự                         |
| `status.active`              | Active                            | Đang hoạt động                      |
| `status.draft`               | Draft                             | Bản nháp                            |
| `status.archived`            | Archived                          | Đã lưu trữ                          |
| `status.paid`                | Paid                              | Đã thanh toán                       |
| `status.pending`             | Pending                           | Chờ xử lý                           |
| `status.fulfilled`           | Fulfilled                         | Đã giao hàng                        |
| `status.partially_fulfilled` | Partially Fulfilled               | Đã giao một phần                    |
| `status.cancelled`           | Cancelled                         | Đã hủy                              |
| `status.suspended`           | Suspended                         | Đang tạm khóa                       |
| `table.sku`                  | SKU                               | Mã SKU                              |
| `table.price`                | Price                             | Giá bán                             |
| `table.available`            | Available Stock                   | Tồn kho khả dụng                    |
| `table.total`                | Total                             | Tổng tiền                           |
| `table.created_at`           | Created Date                      | Ngày tạo                            |
| `table.actions`              | Actions                           | Thao tác                            |
| `error.unauthorized`         | Authentication required           | Yêu cầu đăng nhập                   |
| `error.forbidden`            | Access denied for this action     | Không có quyền thực hiện            |
| `error.conflict_sku`         | SKU already exists in catalog     | Mã SKU đã tồn tại trong hệ thống    |
| `error.voucher_exhausted`    | Voucher usage limit reached       | Mã giảm giá đã hết lượt sử dụng     |
| `error.min_spend_not_met`    | Order does not meet minimum spend | Chưa đạt giá trị đơn hàng tối thiểu |
| `error.insufficient_stock`   | Insufficient stock at location    | Không đủ tồn kho tại địa điểm này   |
| `error.invalid_state`        | Invalid status transition         | Chuyển trạng thái không hợp lệ      |
| `error.validation_failed`    | Invalid form data                 | Dữ liệu nhập không hợp lệ           |

---

## MVP Release Slices

```
+-----------------------------------------------------------------------------------+
| MVP Slice (Phase 0 - 7): Core Commerce Engine                                     |
|  - Phase 0: Repo baseline, scripts, verify gate, seed scaffold                     |
|  - Phase 1: Store profile, staff RBAC (better-auth), layout shell                 |
|  - Phase 2: Product catalog, options & variants, unique SKU validation            |
|  - Phase 3: Collections (manual & tag-based)                                      |
|  - Phase 4: Multi-location inventory tracking & reason-based adjustments          |
|  - Phase 5: Customer directory & address book                                     |
|  - Phase 6: Discounts (coupons, percentage, fixed, usage caps, min spend)         |
|  - Phase 7: Order lifecycle & multi-warehouse fulfillment splitting               |
+-----------------------------------------------------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
| Phase 2 Extension (Phase 8 - 11): Growth & Operational Polish                    |
|  - Phase 8: Shipping zones & Payment methods (COD, Bank Transfer/VietQR, VNPay)    |
|  - Phase 9: Marketing campaigns, promotional banners & schedules                  |
|  - Phase 10: Store dashboard analytics (AOV, gross sales, audit log viewer)       |
|  - Phase 11: Performance hardening, payload budget, a11y & launch gate           |
+-----------------------------------------------------------------------------------+
```

---

## Technical Verification & Source Attribution

All architectural conventions and constraints in this document have been verified against official documentation and the local workspace environment:

1. **better-auth Organization & RBAC Plugin**:
   - Source: [Better Auth Organization Plugin](https://better-auth.com/docs/plugins/organization) (Verified: October 2026).
   - Confirms server `auth.api.createOrganization` and client `organizationClient()` hook integration for member roles and teams.
2. **TanStack Start & Router Architecture**:
   - Source: Local TanStack CLI `v0.72.0` (`tanstack --version`) and project `package.json`.
   - Confirms file-based routing with `_authed.tsx` layout guards and `validateSearch` for URL-driven state.
3. **Tailwind CSS v4 & shadcn/ui**:
   - Source: Project `package.json` (`tailwindcss ^4.1.18`, `shadcn ^4.23.0`, `@base-ui/react ^1.9.0`) and `src/styles.css`.
   - Confirms CSS `@theme inline` tokens, Base UI primitives, and `base-nova` preset.
4. **oRPC Architecture**:
   - Source: Project `package.json` (`@orpc/server ^1.13.6`, `@orpc/client ^1.13.6`) and `src/orpc/procedure.ts`.
   - Confirms `ORPCError` standard codes and procedure middleware composition.
5. **Drizzle ORM & PostgreSQL**:
   - Source: `drizzle-orm ^0.45.1`, `drizzle-kit ^0.31.9`, and `drizzle.config.ts`.
   - Confirms schema definitions in `src/db/schema.ts` and migrations via Drizzle Kit.

---

## Confirmed Architectural Decisions & Scope Finalization

### Confirmed Architectural Decisions (Approved by User & Chief)

1. **Tenancy Model (Decision 1a)**: Single-store merchant architecture with multi-location physical warehouse management (`locations`). No autonomous multi-tenant registration.
2. **Payment Gateway Integration (Decision 2c)**: VNPay integration (VNPay QR & domestic ATM card IPN verification) alongside manual COD and Bank Transfer (VietQR).
3. **Media Storage Backend (Decision 3c)**: AWS S3 Presigned URL direct PUT upload from client (S3 API compatible with Cloudflare R2 / MinIO).
4. **Product Variant Limit**: Capped at a maximum of 100 variants per product to prevent Cartesian product explosions and ensure snappy UI rendering.
5. **Shipping Logistics**: MVP supports manual entry of carrier name and tracking codes; automated 3PL carrier webhooks (GHN, GHTK, ViettelPost) are planned for Phase 2+.
6. **Media Optimization**: Client-side image compression prior to S3 upload; asynchronous worker resizing pipeline deferred to Phase 2+.
7. **Environment Configuration**: Explicit `S3_*` and `VNPAY_*` variable contracts documented and enforced via `src/env.ts`.

### Open Follow-ups for Future Phases (Non-blocking for MVP Phase 0–7)

1. **Automated 3PL Carrier APIs**: GHN/GHTK shipping rate lookup and automated label generation (Phase 2+).
2. **Asynchronous Image Resizing Pipeline**: Background serverless/worker thumbnail generation (Phase 2+).
3. **Multi-Store SaaS Switcher**: Multi-merchant tenancy dashboard if external shop onboarding is introduced in enterprise tier.
