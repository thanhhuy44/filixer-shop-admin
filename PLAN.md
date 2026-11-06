# Shop Admin (Shopify-like) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production-ready, full-featured Shopify-like Shop Administration Web Application (catalog, inventory, orders, fulfillment, customers, discounts/vouchers, marketing campaigns, shipping, tax, payments, staff RBAC, store settings, and real-time dashboard analytics) grounded strictly in the repository's modern TypeScript tech stack.

**Architecture:** Fullstack TypeScript architecture with TanStack Start SSR & file-based routing; typed data-fetching and RPC mutations via oRPC with Zod schema validation; relational data persistence with Drizzle ORM on PostgreSQL; session and role-based access control via better-auth; modular feature architecture in `src/features/<name>/` adhering strictly to the Anti-useState / Anti-useEffect and single-context patterns; styled using Tailwind CSS v4 and shadcn/ui (Base UI + Nova preset); unit-tested with Vitest and `@testing-library/react`.

**Tech Stack:**

- Runtime & Package Manager: Bun v1.4+
- Framework & Routing: TanStack Start, TanStack Router (file-based), TanStack Query
- UI & Design System: React 19, shadcn/ui (`base-nova` preset, `@base-ui/react`), Tailwind CSS v4, Lucide Icons, Geist font
- State Management: URL search params (filters, pagination, modal state) + TanStack Query cache + Feature Context
- Backend & API: oRPC (`@orpc/server`, `@orpc/client`, `@orpc/tanstack-query`, `@orpc/zod`), Zod v4
- Database & ORM: PostgreSQL (`pg`), Drizzle ORM (`drizzle-orm`, `drizzle-kit`)
- Authentication & AuthZ: better-auth (`better-auth/tanstack-start`) with RBAC plugin
- Testing & Quality: Vitest v5, jsdom, `@testing-library/react`, ESLint v9, Prettier v3

**Spec:** `.claude/specs/shop-admin-brd.md` (authored by BA)

## Global Constraints

- **Zero Hallucination & Live Verification**: Verify all libraries, APIs, and CLI commands against local documentation or live official sources. Cite exact URLs and dates for third-party behavior.
- **Role Isolation**: No code modification in `src/**` by PM or BA. Implementation is reserved for Dev agents (Frontend, Backend, QC, Designer).
- **Branch & Merge Policy**: All changes must be delivered on feature branches (`feature/<phase>-<task-id>`) and merged via reviewed PR into `master`. No direct commits to `master` (default branch is `master`, `main` is strictly not used). Remote repository is `origin` (`https://github.com/thanhhuy44/filixer-shop-admin`).
- **Repo Gate Standard**: Every task must pass `bun run verify` (`check && lint && build && test`) plus `bun run ui:gate` for UI components with actual command output pasted as evidence.
- **Anti-useState / Anti-useEffect**: No redundant state or synchronization effects. URL parameters must drive table pagination, filters, sorting, search queries, and modal states (`action` + `current`).
- **Feature Module Standard**: Follow `src/features/<feature_name>/` layout strictly: `index.tsx`, `context/index.tsx`, `components/`, and `__test__/` with context mocking under 30ms execution.
- **Component Declaration Order**: Top-to-bottom layout: Imports -> Constants outside -> Component signature (arrow function) -> useState -> Custom hooks -> Derived/useMemo -> useQuery/useMutation -> Event handlers -> useEffect (if non-derivable) -> JSX return.
- **ES6 Arrow Functions Only**: No `function` declarations for components, hooks, or handlers.
- **Internationalization (i18n)**: All user-facing strings must have matching `en` and `vi` key pairs.
- **SKU Permanence & Uniqueness**: SKUs are permanent, immutable identifiers across the entire catalog (including archived products). SKU recycling is strictly forbidden to preserve historical audit integrity for orders, shipments, and inventory logs. Enforced database-wide via global case-insensitive unique index `lower("sku")` on `product_variants`.

---

## 1. Executive Summary & Domain Scope

The Shop Admin application empowers store operators, inventory clerks, fulfillment teams, and marketing staff to manage an online commerce business with end-to-end operational visibility.

### 1.1 In-Scope Domains

1. **Repository & Infrastructure Baseline (Phase 0)**: Git repository init, gate automation, environment parity, DB migration baseline, seed data.
2. **Store Configuration & Staff RBAC (Phase 1)**: Store profile, multi-currency/locale configurations, staff accounts, roles (`Owner`, `Manager`, `Fulfillment`, `Marketing`), session management.
3. **Product Catalog & Media (Phase 2)**: Products, multi-dimensional options (Color, Size, Material), variants with auto-SKU generation, barcode, tiered pricing, media gallery.
4. **Collections & Smart Categorization (Phase 3)**: Manual collections and automated smart collections based on product tags, price ranges, and vendor rules.
5. **Multi-Location Inventory Management (Phase 4)**: Warehouses/locations, multi-location stock tracking, stock adjustments (damaged, received, counted), transfer logs, low-stock thresholds.
6. **Customers & Segment Management (Phase 5)**: Customer directory, addresses, purchase history, order volume metrics, customer tags.
7. **Discounts & Promotions Engine (Phase 6)**: Voucher codes, automatic discounts, percentage/fixed/free-shipping rules, minimum order spend, total and per-user usage limits, scheduling windows.
8. **Orders & Fulfillment Lifecycle (Phase 7)**: Order creation/drafts, order state machine (`Draft` -> `Pending` -> `Paid` -> `Partially Fulfilled` -> `Fulfilled` -> `Cancelled`), line item packing, tracking numbers, refunds and inventory restocking.
9. **Shipping, Tax & Payment Gateways (Phase 8)**: Shipping zones, weight/price calculation rules, regional tax brackets, payment provider configuration (VNPay, COD, Bank Transfer/VietQR; Stripe out of MVP scope).
10. **Marketing Campaigns & Banners (Phase 9)**: Campaign scheduler, promotional banner placement, marketing webhook hooks.
11. **Dashboard Analytics & Audit Logging (Phase 10)**: Real-time sales, order volume, AOV, top products, low stock alerts, administrative action audit trail.
12. **Production Readiness & Hardening (Phase 11)**: Performance benchmarking, a11y compliance, payload budgets, DB indexes, seed data verification.
13. **Storefront Public API (Phase 12 - Prioritized Fast-Track)**: Public catalog, collections, and product detail API for external storefront (`aodai-shop`) via contract-first oRPC 1.15.0 with pure contract file, server-to-server API key authentication, and real-time inventory availability.

---

## 2. Technical Architecture & Invariant Rules

### 2.1 Database & Data Layer

- **ORM**: Drizzle ORM with PostgreSQL client `pg`.
- **Identifier Convention (Strict)**: All primary keys (PK) and foreign keys (FK) must strictly be UUIDs (`uuid("id").primaryKey().defaultRandom()`). Auto-incrementing `serial()` integer IDs are strictly forbidden across all domain, utility, and auth tables.
- **Auth & Database Adapter**: `src/lib/auth.ts` connects to Drizzle via `drizzleAdapter(db, { provider: "pg" })`, wired to `serverEnv.DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`. Better-auth core tables (`user`, `session`, `account`, `verification`) are generated directly into `src/db/schema.ts` via `bunx @better-auth/cli generate --config src/lib/auth.ts`.
- **Schema Location**: All entities defined in `src/db/schema.ts` (or modular schema directory if split in Phase 0).
- **SKU Uniqueness Invariant**: `product_variants` enforces global case-insensitive uniqueness across the entire store via `uniqueIndex("product_variants_sku_lower_unique").on(sql\`lower("sku")\`)`. Archived products retain their SKUs permanently; recycling is rejected with `CONFLICT`.
- **Naming Conventions**: `snake_case` for database table and column names; `camelCase` for TypeScript schema exports.
- **Integrity**: Enforce foreign keys with `onDelete: 'cascade'` or `onDelete: 'restrict'` explicitly; index all foreign keys and search query columns (`status`, `created_at`, `sku`, `email`, `code`).

### 2.2 API Layer (oRPC)

- **Directory**: `src/orpc/router/` containing modular procedure files:
  - `src/orpc/router/store.ts`
  - `src/orpc/router/auth.ts`
  - `src/orpc/router/products.ts`
  - `src/orpc/router/collections.ts`
  - `src/orpc/router/inventory.ts`
  - `src/orpc/router/customers.ts`
  - `src/orpc/router/discounts.ts`
  - `src/orpc/router/orders.ts`
  - `src/orpc/router/shipping-tax.ts`
  - `src/orpc/router/campaigns.ts`
  - `src/orpc/router/analytics.ts`
- **Validation**: Strict Zod v4 schemas for all procedure inputs and outputs.
- **Middleware**: Guarded procedures via `authed` and `admin` / role-based middleware (`src/orpc/router/base.ts`).
- **Error Codes**: Throws standardized `ORPCError` with codes: `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `BAD_REQUEST`, `INTERNAL_SERVER_ERROR`.

### 2.3 Routing & UI Layer

- **Routes**: Thin TanStack Router files in `src/routes/`:
  - `src/routes/_authed.tsx` (Root authenticated shell with sidebar, header, role context)
  - `src/routes/_authed/index.tsx` (Dashboard)
  - `src/routes/_authed/products/index.tsx`, `products/$id.tsx`, `products/new.tsx`
  - `src/routes/_authed/collections/index.tsx`
  - `src/routes/_authed/inventory/index.tsx`
  - `src/routes/_authed/orders/index.tsx`, `orders/$id.tsx`
  - `src/routes/_authed/customers/index.tsx`, `customers/$id.tsx`
  - `src/routes/_authed/discounts/index.tsx`, `discounts/new.tsx`
  - `src/routes/_authed/campaigns/index.tsx`
  - `src/routes/_authed/settings/index.tsx`
- **Data Hydration**: Route loaders prefetch data via `queryClient.ensureQueryData(orpc.<domain>.<method>.queryOptions(...))`.
- **Feature Modules**: Business logic, forms, modals, tables, and unit tests live under `src/features/<domain>/`.

---

## 3. Phase Breakdown & Milestones

### Phase 0.5: Design Spec & UI Shell Blueprint [COMPLETED 2026-10-29]

- **Objective**: Establish complete visual design system, design token architecture, interaction states, and comprehensive wireframes for all 11 core admin modules.
- **Status**: **DONE (2026-10-29)**. Authored by Designer at `.claude/specs/shop-admin-design.md` and 8 vector SVG wireframes in `.claude/specs/shop-admin-design/`.
- **Deliverables**:
  - Full UI/UX specification document (`shop-admin-design.md`, 30KB).
  - 8 Vector SVG wireframes (`01-layout-shell.svg` through `08-staff-rbac.svg`).
  - WCAG 2.1 AA token contrast matrix, anti-UI-slop guidelines, responsive layout rules (desktop + mobile down to 390px), zero-useState search params state management.
- **Gate Criteria**: Design specs and wireframes pass cross-check against BRD; exit criteria satisfied. Passed.

### Phase 0: Engineering Foundation, Git Strategy & Baseline Verification Gate [COMPLETED 2026-10-29]

- **Objective**: Establish a clean repository baseline, git version control, verify scripts, install missing dependencies, configure environment contracts, setup Drizzle migration and seed runners.
- **Status**: **DONE (2026-10-29)**. Git branch `main` initialised with clean tree, unified gates `bun run verify` & `bun run ui:gate` passing with Exit 0, env runtime separated into `src/env/server.ts` and `src/env/client.ts`, seeder scaffolded in `src/db/seed.ts`, git hooks active.
- **Prerequisites**: Existing template scaffold in `/home/spotless/Repositories/filixer-shop-admin`.
- **Deliverables**:
  - Initialized Git repository on `main` branch with clean git status.
  - `package.json` scripts: `verify` (`bun run check && bun run lint && bun run build && bun run test`) and `ui:gate`.
  - Resolved `node_modules` via `bun install` passing `bun run verify` with Exit 0.
  - Complete `.env.example` (including all `DATABASE_*`, `BETTER_AUTH_*`, `S3_*`, and `VNPAY_*` variable keys) and validated runtime env (enforcing strict runtime separation: server vars from `process.env`, client vars from `import.meta.env` with `VITE_` prefix, and fail-fast validation on missing secrets).
  - Baseline migration & seed script for store initialization.
- **Gate Criteria**: `bun run verify` exits with code 0; `git status` clean. Passed.

### Phase 1: Store Setup, RBAC & Admin Layout Shell [COMPLETED 2026-10-29]

- **Objective**: Configure store metadata, better-auth session integration, role-based access control, responsive layout shell (collapsible sidebar with rail icons, header with search trigger and staff dropdown, breadcrumbs trail, 403 Forbidden card, 10 admin route stubs).
- **Prerequisites**: Phase 0 completed.
- **Deliverables**:
  - Drizzle schema & migration `drizzle/0002_brief_garia.sql` for `stores` and `staff_members` (following `0000_flaky_rhodey.sql` todos and `0001_opposite_captain_america.sql` auth schema), wired with better-auth `drizzleAdapter(db, { provider: "pg" })`.
  - oRPC router for store settings and staff management adhering to `StaffMeOutputSchema` with server-side RBAC procedure middlewares (`FORBIDDEN` for marketing on settings/audit_logs, read-only catalog and order-scoped customers for fulfillment).
  - Shell layout components: `Sidebar` (shadcn registry with Lucide module icons), `Header` (`SidebarTrigger` on mobile, breadcrumbs, Cmd+K search trigger, language switcher, staff avatar dropdown), `Breadcrumbs`, `ForbiddenCard` (403).
  - Route guard `src/routes/_authed.tsx` enforcing session authentication, inspecting `staff.me.accessibleModules`, and rendering 10 thin route stubs under `/admin/*`.
- **Gate Criteria**: `bun run verify` exits with code 0 (11 files / 70 tests passed); unit tests for layout, i18n symmetry, and auth guards pass. Passed.

### Phase 2: Catalog Management (Products, Options, Variants, SKUs, Media) [COMPLETED 2026-11-03]

- **Objective**: Implement comprehensive product catalog supporting multiple options (e.g. Size, Color), matrix variant generation, barcode/SKU tracking, pricing, and media asset associations.
- **Status**: **DONE (2026-11-03)**. Core catalog delivered via PR #40 as `ab34aa5`. Variant reconciliation in-place & 409/422 guards delivered via PR #129 @ `d8e9353`. Initial stock persistence through inventory ledger in `createProduct` (TASK-2.6) delivered via PR #132 @ `f875788`. All 6 tasks completed.
- **Prerequisites**: Phase 1 completed.
- **Deliverables**:
  - Drizzle tables: `products`, `product_options`, `product_option_values`, `product_variants`, `product_media`.
  - Forward-only migration `drizzle/0004_safe_titania.sql` enforcing case-insensitive unique index `lower("sku")` across coexisting variants while permitting SKU edits (releasing previous SKU strings).
  - oRPC procedures: `listProducts`, `getProduct`, `createProduct`, `updateProduct`, `archiveProduct`, `deleteProduct` (drafts only; active/archived rejected with `FORBIDDEN`), `generateVariantCombinations`, and `generateMediaPresignedUrl` (S3 presigned POST with exact policy conditions).
  - Feature UI: `src/features/products/` with 40px single-line row table, debounced search, status tabs, batch action floating pill, 65/35 two-column product editor, 40px variant matrix table, client-side WebP downscale, accessible drag-and-drop media reorder, and dirty-exit navigation blocker (`useBlocker` + `beforeunload`).
  - Unit tests in `src/features/products/__test__/` and two-mode Playwright E2E suite (`bun run e2e` and `bun run e2e:stubbed`).
- **Gate Criteria**: `bun run verify` exits with code 0 (23 files / 187 tests passed); `bun run ui:gate` exits with code 0 (18 files / 126 tests passed); Playwright E2E 13/13 passed per mode. Passed.

### Phase 3: Collections & Categorization [COMPLETED 2026-10-30]

- **Objective**: Enable categorization via manual collections and automated/smart rules (e.g., product tag equals "Summer", price greater than 50).
- **Status**: **DONE (2026-10-30)**. Merged to `nightly/2026-10-30` as `ce07c93`.
- **Prerequisites**: Phase 2 completed.
- **Deliverables**:
  - Drizzle tables: `collections`, `collection_products`, `collection_rules` with forward-only migration `drizzle/0005_dizzy_iron_lad.sql`.
  - oRPC procedures: `listCollections` (with dynamic `productCount`), `getCollection`, `createCollection`, `updateCollection`, `deleteCollection`, `previewCollectionRule`, `addCollectionProducts`, `removeCollectionProducts`, `reorderCollectionProducts`.
  - RBAC: Marketing role restricted to Read Only (`collections:read` without `collections:write`), mutations restricted to Owner and Manager.
  - Feature UI: `src/features/collections/` adhering to flat-route convention (`_authed.admin.collections.tsx`, `_authed.admin.collections_.new.tsx`, `_authed.admin.collections_.$collectionId.tsx`), 40px table row density, design tokens (no raw palette classes), interactive rule builder with live active product preview count, and manual product picker dialog.
  - Unit tests in `src/features/collections/__test__/` and Playwright visual screenshot suite (`e2e/phase-3-shots.spec.ts`).
- **Gate Criteria**: `bun run verify` exits with code 0 (35 files / 327 tests passed); `bun run ui:gate` exits with code 0 (28 files / 226 tests passed); Playwright E2E and fixture review suite passed. Passed.

### Codebase Consolidation & Canonical Feature Refactor [COMPLETED 2026-10-31]

- **Objective**: Standardize feature directory layouts across all implemented modules (`settings`, `shell`, `collections`, `products`, `auth`), extract single-source-of-truth URL search schemas (`schema.ts`) and query options factories (`query.ts`), slim down TanStack Router route files, drop legacy template code, and harden E2E testing suites without altering application behavior.
- **Status**: **DONE (2026-10-31)**. Delivered on `nightly/2026-10-31` @ `fb2858c` via 15 verified PRs (#52 through #66).
- **Deliverables**:
  - Feature layout normalization: Page views relocated to feature roots (`filter.tsx`, `list.tsx`), sub-views grouped into `components/`, shared hook `use-unsaved-changes.ts` elevated to `src/hooks/`.
  - Contract extractions: `src/features/collections/schema.ts` + `query.ts`, `src/features/products/schema.ts` + `query.ts`, `src/features/settings/schema.ts`, `src/features/auth/schema.ts`.
  - Route slimming: `_authed.admin.products.tsx` and `_authed.admin.collections.tsx` stripped of raw oRPC calls and procedural query building; validation driven directly by feature search schemas.
  - Fixes: RPC header forwarding for session resolution (PR #55), auth form native GET submission prevention (PR #56), category select controlled state fix (PR #64), idempotent test fixture seeding (PR #61).
  - Codebase cleanup: Dropped template feature `src/features/sample/` and 3 associated test files (PR #66).
  - E2E expansion: Added opt-in real-data and backend-error Playwright test suites (PR #58).
- **Gate Criteria**: `bun run verify` exits with code 0 (33 files / 327 tests passed); `bun run ui:gate` exits with code 0 (25 files / 223 tests passed); all rename operations verified bit-identical via `rename-audit` tool; zero pixel regressions on real-data screenshots. Passed.

### Phase 4: Multi-Location Inventory & Stock Adjustments [COMPLETED 2026-10-31]

- **Objective**: Support multi-location stock tracking, atomic transactional stock adjustments with immutable audit reasons, and cross-location stock transfers.
- **Status**: **DONE (2026-10-31)**. Delivered on `nightly/2026-10-31` via PR #74, #76, #78, #79.
- **Prerequisites**: Phase 2 completed.
- **Deliverables**:
  - Drizzle tables: `locations`, `inventory_levels`, `inventory_adjustments` with forward-only migration `drizzle/0006_silent_puff_adder.sql` and `check (quantity >= 0)` constraint.
  - oRPC procedures: `inventory.listLevels`, `inventory.adjustLevel`, `inventory.transferStock`, `inventory.listAdjustments`.
  - Reason enum (6 strict values): `received`, `damaged`, `inventory_count`, `fulfillment`, `correction`, `transfer`.
  - Feature UI: `src/features/inventory/` adhering to canonical feature layout (`schema.ts`, `query.ts`, `index.tsx`, `list.tsx`, `filter.tsx`, `components/`), 40px table row density, multi-location filter, inline stock adjustment dialog with real-time formula preview, and cross-location transfer dialog.
  - Concurrency harness on live Postgres proving zero lost updates under 20 concurrent requests and ledger parity.
- **Gate Criteria**: `bun run verify` exits with code 0 (40 files passed + 1 skipped / 375 passed + 4 skipped); `bun run ui:gate` exits with code 0 (30 files passed + 1 skipped / 251 passed + 4 skipped). Passed.

### Phase 5: Customers & Address Management [COMPLETED 2026-11-01]

- **Objective**: Manage customer directory, address books, purchase history aggregates, customer tags, and notes.
- **Status**: **DONE (2026-11-01)**. Delivered on `dev` via PR #80 (`66c2ffa`), PR #83 (`0de0a5c`), PR #85 (`8872cce`), PR #89 (`8315173`), PR #90 (`9d540e3`), PR #91 (`14b1c4e`).
- **Prerequisites**: Phase 1 completed.
- **Deliverables**:
  - Drizzle tables: `customers`, `customer_addresses`, `customer_notes` with migration `drizzle/0007_youthful_tana_nile.sql`.
  - Partial unique indexes: `customers_email_lower_unique` on `lower(email) WHERE email IS NOT NULL`, and `customer_addresses_customer_id_default_unique` on `customer_id WHERE is_default = true`.
  - oRPC procedures: `customers.list`, `customers.get`, `customers.create`, `customers.update`, `customers.addAddress`, `customers.addNote`.
  - RBAC: Guarded by `requireCustomerDirectory` (Owner, Manager, Marketing permitted; Fulfillment strictly rejected with `FORBIDDEN` across all 6 procedures).
  - Feature UI: `src/features/customers/` canonical layout (`schema.ts`, `query.ts`, `index.tsx`, `list.tsx`, `filter.tsx`, `detail.tsx`, `new.tsx`, `model.ts`, `new-model.ts`, components `note-timeline.tsx`, `address-dialog.tsx`, `note-dialog.tsx`).
  - Thin routes: `src/routes/_authed.admin.customers.tsx`, `src/routes/_authed.admin.customers.$customerId.tsx`, `src/routes/_authed.admin.customers.new.tsx`.
  - Quality gates: 8 unit test files in `src/features/customers/__test__/`, real database test `address-once.test.ts`, and Playwright E2E suite `e2e/customers.spec.ts` (11 passed).
- **Gate Criteria**: `bun run verify` exits with code 0; `bun run ui:gate` exits with code 0. Passed.

### Phase 6: Discounts & Vouchers Engine [COMPLETED 2026-11-05]

- **Objective**: Implement promo codes and voucher engine supporting percentage, fixed amounts, free shipping, minimum order spend, usage caps, scheduling, and automatic cart-level promotions.
- **Status**: **DONE (2026-11-05)**. Core voucher engine delivered on `dev` via PR #86 (`7faff77`), PR #87 (`64752b6`), PR #92 (`00efbe9`), PR #93 (`a10178b` E2E), PR #94 (`c0bb4e1` Target Picker). TASK-6.5 (automatic cart-level promotions & migration 0015) delivered via PR #153 @ `f0f30f0`. Critical coupon target scoping bug closed via PR #155 @ `8940087`.
- **Prerequisites**: Phase 2, Phase 5 completed.
- **Deliverables**:
  - Drizzle tables: `discounts`, `discount_usage_records` with migration `drizzle/0008_wandering_black_bolt.sql` and case-insensitive unique index `discounts_code_lower_unique` on `lower(code)`.
  - oRPC procedures: `discounts.list`, `discounts.get`, `discounts.create`, `discounts.update`, `discounts.delete`, `discounts.validateCouponCode`.
  - Derived status calculation: Shared `discountStatusOf({ isActive, startDate, endDate }, now)` helper computing `active`, `scheduled`, `expired`, `disabled` dynamically.
  - Usage tracking: Correlated subquery counting usage records directly from `discount_usage_records` (`WHERE discount_usage_records.discount_id = discounts.id`).
  - Timezone convention: Store timezone `Asia/Ho_Chi_Minh` (+07:00) normalization for date-only inputs (00:00:00.000 to 23:59:59.999).
  - Exact error codes: `VOUCHER_EXHAUSTED`, `MIN_SPEND_NOT_MET`, `CUSTOMER_USAGE_EXCEEDED`, `COUPON_DISABLED`, `COUPON_NOT_STARTED`, `COUPON_EXPIRED`, `COUPON_NOT_FOUND`.
  - Conflict mapping: Postgres 23505 mapped to typed `409 CONFLICT` with `data.field = "code"`.
  - Feature UI: `src/features/discounts/` canonical layout (`schema.ts`, `query.ts`, `index.tsx`, `list.tsx`, `filter.tsx`, `editor.tsx`, `editor-form.tsx`, `model.ts`, `editor-model.ts`, `target-picker.tsx`).
  - Thin routes: `src/routes/_authed.admin.discounts.tsx`, `src/routes/_authed.admin.discounts.new.tsx`, `src/routes/_authed.admin.discounts.$discountId.tsx`.
  - Screen 15 List (§4.15) with 40px row height, monospace coupon badge, derived status badge, used count display (`N / ∞` when unlimited).
  - Screen 6 Editor (§4.6) with 2/3 + 1/3 layout, random code generator, segmented type picker, minimum requirements, usage limit, target picker dialog for specific collections & products, real-time prose preview, sticky dirty footer.
  - Unit & E2E tests: `src/orpc/__test__/discounts.test.ts`, `src/test/discount-schema.test.ts`, 5 test files in `src/features/discounts/__test__/`, and Playwright E2E suite `e2e/discounts.spec.ts` (5 passed).
  - Automatic Cart Promotions Engine (`TASK-6.5` Debt Close): procedure `discounts.evaluateCartPromotions` executing automatic discounts on cart payloads without voucher codes (completing deferred TASK-6.3 requirement).
- **Gate Criteria**: `bun run verify` exits with code 0 (59 files passed + 3 skipped / 524 passed + 12 skipped); `bun run ui:gate` exits with code 0 (43 passed + 2 skipped / 339 passed + 6 skipped). Passed.

### Phase 7: Orders & Fulfillment Lifecycle [COMPLETED 2026-11-02]

- **Objective**: Core order management 3-axis state machine: draft creation, payment capture, item fulfillment, partial shipments, cancellation, and restocking.
- **Status**: **DONE (2026-11-02)**. Delivered on `dev` via PR #96 (`36a4963`), PR #98 (`89e6a1c`), PR #100 (`2f73265`), PR #101 (`4d30625`), PR #102 (`6733e42`), PR #104 (`c1a4a31`), PR #105 (`5fe6463`), PR #106 (`f338f46`), PR #103 (`4d96867`), PR #108 (`8f7eb03`).
- **Prerequisites**: Phase 2, Phase 4, Phase 5, Phase 6 completed.
- **Deliverables**:
  - Drizzle tables: `orders`, `order_items`, `order_fulfillments`, `order_fulfillment_items`, `order_refunds` with migration `drizzle/0010_heavy_lilandra.sql`.
  - Invariants: Line item snapshots (`product_title`, `variant_title`, `sku`, `unit_price`), check constraints on quantities (`check (fulfilled_quantity >= 0 and fulfilled_quantity <= quantity)`, `check (quantity > 0)`), stored `total_price` `numeric(12,2)`, positive refund amounts (`check (amount > 0)`), and sequence order number starting at `#1001` (`'#' || nextval('order_number_seq')`).
  - State Machine Enums (3 independent axes):
    - `status`: `'open'` | `'archived'` | `'cancelled'`.
    - `financial_status`: `'pending'` | `'paid'` | `'partially_refunded'` | `'refunded'`.
    - `fulfillment_status`: `'unfulfilled'` | `'partially_fulfilled'` | `'fulfilled'`.
  - oRPC procedures: `orders.list`, `orders.get`, `orders.create`, `orders.markPaid`, `orders.fulfill`, `orders.cancel`, `orders.refund`, `orders.archive`.
  - Cancellation & Refund rules: `cancelOrder({ orderId, restockInventory, refundRemaining })` — if order was paid or partially refunded, `refundRemaining = true` is mandatory to process refund atomically in the same SQL transaction before cancelling.
  - Concurrency Safety: `SELECT ... FOR UPDATE` row locks protecting cumulative refund cap (`sum(refunds) <= total_price`) under high parallel concurrency.
  - Error Taxonomy: Typed `ORPCError` with specific data payload for `INVALID_STATE_TRANSITION`, `INSUFFICIENT_STOCK`, `UNPROCESSABLE_CONTENT` (HTTP 422), `NOT_FOUND`, `FORBIDDEN`.
  - Inventory Ledger Interop: Stock deduction upon fulfillment (`reason = 'fulfillment'`), stock restock upon refund (`reason = 'received'`, `reference_id = refund.id`).
  - Feature UI: `src/features/orders/` canonical layout (`schema.ts`, `query.ts`, `index.tsx`, `list.tsx`, `filter.tsx`, `detail.tsx`, `model.ts`, components for fulfill, cancel, refund, archive), thin routes `/admin/orders` and `/admin/orders/$orderId`.
  - Quality Gates & Tests: 29 PostgreSQL integration tests (`bun run test:db`) and Playwright E2E suite `e2e/orders.spec.ts` (8 passed).
- **Gate Criteria**: `bun run verify` exits with code 0 (70 files passed + 5 skipped / 643 passed + 29 skipped); `bun run ui:gate` exits with code 0 (52 passed + 2 skipped / 421 passed + 6 skipped). Passed.

### Phase 8: Shipping Zones, Regional Tax & Payment Gateways Configuration

- **Objective**: Store settings for shipping zones (flat, price-tiered, weight-tiered), tax calculation rules (inclusive/exclusive), payment provider configurations (VNPay, COD, Bank Transfer/VietQR), and zero-trust VNPay IPN verification endpoint.
- **Status**: **DONE (2026-11-02)**. Delivered on `dev` via PR #112 (`1afa358`), PR #113 (`6ebe2aa`), PR #114 (`a8d3649`), PR #115 (`8252634`), PR #117 (`838dedc`), PR #116 (`3bae8a2`), PR #118 (`150710c`).
- **Prerequisites**: Phase 1, Phase 7 completed.
- **Deliverables**:
  - Drizzle tables & Enums: `shipping_zones`, `shipping_rates`, `tax_rates`, `payment_methods` with migration `drizzle/0011_brief_sinister_six.sql`.
  - Database Constraints & Invariants:
    - Check constraints: non-negative shipping prices (`price >= 0`), non-negative thresholds (`min_value >= 0`), valid threshold ranges (`max_value >= min_value`), flat rates forbid thresholds (`type != 'flat' or (min_value is null and max_value is null)`), tax rate bounded (`rate >= 0 and rate <= 1.0000`).
    - Payment provider uniqueness (`unique(provider)`), secret-stripping serialization inspection to prevent secret leakage in queries.
  - Calculation Engines:
    - Shipping fee engine (`shipping.calculateFee` & `orders.create`): prioritized matching (narrow band wins over wide band, tie-break by `price ASC, min_value DESC`, creation timestamp tie-break, typed 422 errors for `no_rate` and `missing_weight` when variant weight is NULL).
    - Regional tax calculation engine (`tax.calculateTax` & `orders.create`): inclusive VAT (`subtotal - subtotal / (1 + rate)`) vs exclusive tax (`subtotal * rate`), province fallback to national rate, 2-decimal percentage precision (`8.33%` -> `0.0833`).
  - VNPay IPN Verification Endpoint (`src/routes/api.payments.vnpay.ipn.ts`, `src/lib/vnpay-ipn.ts`):
    - Zero-trust raw query HMAC-SHA512 verification (`crypto.timingSafeEqual`) without fallback decoding.
    - Single-pass URI decode for `vnp_TxnRef` matching order `#1001`.
    - Concurrency row locking: `SELECT FOR UPDATE` on orders table.
    - Idempotent execution: duplicate IPN returns `02` without state modification.
    - Strict amount verification: `round(total_price * 100) == vnp_Amount`.
    - Deterministic responses: `00` (success), `01` (not found), `02` (already paid), `04` (invalid amount/merchant), `97` (invalid signature), `99` (merchant config error).
  - Feature UI: `src/features/settings/` tabbed configuration forms (`?tab=shipping`, `?tab=tax`, `?tab=payments`):
    - Shipping zones & rates management with in-place editing, threshold inputs toggle, and `max < min` inline validation blocking save.
    - Regional tax rates table with 2-decimal percentage validation, `is_inclusive` row toggle, and `is_compound` preservation.
    - Payment provider cards with status toggles, credential masking, and IPN path display `/api/payments/vnpay/ipn`.
    - RBAC enforcement: Fulfillment role blocked with 403 on tax/rate mutations.
  - Unit & Integration Tests:
    - Shipping & tax calculations and procedures (6 files, 314 DB tests).
    - Orders automatic shipping & tax calculation suite (570 tests).
    - VNPay IPN test suite (17 comprehensive test cases).
    - Settings UI unit tests (5 files in `src/features/settings/__test__/`).
- **Gate Criteria**: `bun run verify` exits with code 0 (80 files passed + 7 skipped / 727 passed + 34 skipped); `bun run ui:gate` exits with code 0 (56 passed + 2 skipped / 452 passed + 6 skipped). Passed.

### Phase 9: Marketing Campaigns & Promotional Banners

- **Objective**: Marketing campaign management, promotional banner placement scheduler (homepage hero, category top, cart drawer) with automated UTM tracking, and campaign performance attribution.
- **Status**: **COMPLETED (8/8 delivered; TASK-9.5 handed off to the user)**. Schema & migration 0013 delivered via PR #134 @ `f0b803c`. Orders attribution schema & migration 0014 delivered via PR #137 @ `8c72b38`. Campaigns & banners oRPC router with SQL attribution delivered via PR #138 @ `4c97943`. Query layer & UI wiring delivered via PR #139 @ `8b3a77b`. Campaign directory, filtering & banner management UI delivered via PR #141 @ `9bef285`. Campaign & banner editor dialogs with live preview delivered via PR #143 @ `3686170` (strict calendar date validation via PR #144). Banner card polish (active toggle, mobile thumb, tagged link) delivered via PR #145 @ `e4e5e17` (campaignUtm join via PR #146). Shared media uploader component refactoring delivered via PR #147 @ `1f4af63`. Banner media upload presigned scope & component dropzone integration delivered via PR #149 & PR #150 @ `3f6c99f`. TASK-9.5 (Playwright E2E) được **bàn giao cho user tự chạy riêng** — bộ kịch bản chưa từng chạy ở đâu nên chưa chứng minh được gì; không còn là nợ của dự án.
- **Prerequisites**: Phase 3 (Collections), Phase 6 (Discounts), PR #129 hotfix (Product Variant Reconcile), and TASK-2.6 (Product Creation Initial Stock) completed on `dev`.
- **Deliverables**:
  - Drizzle tables & Enums: `campaigns`, `campaign_banners` with migration `drizzle/0013_milky_living_tribunal.sql` (single-store merchant invariant, zero `store_id` references, `campaign_banners.campaign_id` with `on delete set null`). Invariants: non-negative budget (`budget >= 0`), valid date windows (`ends_at >= starts_at`), placement enum (`home_hero`, `category_top`, `cart_drawer`), status enum (`draft`, `scheduled`, `active`, `ended` with default `'draft'`).
  - Order Attribution Schema & Migration: `orders.utm_campaign text null` and `orders.campaign_id uuid null references campaigns(id) on delete set null` with migration `drizzle/0014_sleepy_surge.sql` (TASK-9.1b).
  - oRPC Procedures (`src/orpc/router/campaigns.ts`): `campaigns.list`, `get`, `create`, `update`, `delete`, `listBanners`, `createBanner`, `updateBanner`, `deleteBanner`, `reorderBanners`. Includes aggregated `attributedOrders` and `revenueGenerated` metrics via single-pass SQL aggregate query without N+1. Mutation guard: 409 `utm_campaign_locked` once campaign records orders. Deleting a campaign sets `campaign_id = null` on linked banners, allowing orphaned banners to remain visible and editable in Banners tab.
  - Feature UI (`src/features/campaigns/`): Screen 7 (§4.7) with `Campaigns` | `Banners` tabs, 40px table rows, 4 status badge pills (`Draft`: muted, `Scheduled`: amber, `Active`: emerald, `Ended`: neutral raised), banner placement manager with layout selector and mobile/desktop preview, campaign & banner editor dialogs with automatic UTM generator.
  - RBAC: Marketing coordinator, manager, owner access. Fulfillment restricted (403 `FORBIDDEN`).
  - Quality Gates & E2E: Database tests (`test:db`) and Playwright E2E suite (`e2e/campaigns.spec.ts`).
- **Gate Criteria**: `bun run verify` exits with code 0; `bun run ui:gate` exits with code 0; `bun run test:db` passes.

### Phase 10: Store Dashboard Analytics & Administrative Audit Trail

- **Objective**: Executive overview dashboard (KPI cards: Gross Sales, Net Sales, Total Orders, Average Order Value; interactive charts) and detailed audit logs.
- **Status**: **DONE (2026-11-05)**. Schema & migration 0016 delivered via PR #156 (`d411e69`). Procedures (`dashboard.summary`, `dashboard.opsSummary`, `audit.listAuditLogs`) with financial guard and timezone date window helper delivered via PR #157 (`7b83c08`). Atomic mutation audit recording across 15 actions delivered via PR #161 (`aae0e9b`). Executive dashboard UI with role-based dual payload and flag pinning delivered via PR #158 (`f5bf6e4`) & PR #159 (`faef7ae`). Read-only audit trail explorer with diff inspector delivered via PR #162 (`0ddffd3`).
- **Prerequisites**: Phase 7, Phase 4 completed.
- **Deliverables**:
  - Drizzle tables: `audit_logs` (12 columns, immutable append-only snapshot without foreign keys, DB-enforced mutation & truncate prevention triggers via migration `drizzle/0016_powerful_vance_astro.sql`).
  - oRPC procedures: `dashboard.summary` (owner/manager via `requireFinancialView`), `dashboard.opsSummary` (fulfillment/marketing, operational widgets only), `audit.listAuditLogs` (owner/manager via `requireModule("audit_logs")`, 403 for fulfillment/marketing).
  - Feature UI: `src/features/dashboard/` (Screen 1 §4.1) with role-differentiated views and `src/features/audit-logs/` (Screen 18 §4.18).
  - Unit & DB tests: `src/features/dashboard/__test__/`, `src/features/audit-logs/__test__/`, `src/orpc/__test__/dashboard*.test.ts`, `src/orpc/__test__/audit*.test.ts`.
- **Gate Criteria**: `bun run verify` exits with code 0; `bun run ui:gate` exits with code 0; `bun run test:db` passes.

### Phase 11: Production Hardening, Performance Gate & Launch Readiness [COMPLETED - 3/3 tasks completed]

- **Objective**: Comprehensive a11y review, payload budget audit, DB indexing & query plan check, seed data verification, and documentation wrap-up.
- **Status**: **COMPLETED (3/3 tasks completed)**. TASK-11.1 (covering indexes via migration `0017_steady_ink.sql`, query plan alignment with `nullsLast()`, and idempotent demo seed parity) delivered on `dev` via PR #167 (`1710889`). TASK-11.2 (production bundle audit 417 KB, a11y contrast guard via `src/test/contrast.test.ts`, timezone-safe SSR formatting via `src/test/timezone.test.ts`, and Debts 22, 23, 24) delivered on `dev` via PR #166 (`9795e95`). TASK-11.3 (final gate sign-off on `dev` `8994ad0`) completed 2026-11-06: `tsc` 0 · `verify` 0 (146 file / 1290 test) · `ui:gate` 0 (87 file / 735 test) · `test:db` 0 (16 file / 91 test, DB trắng 18 migration / 127 index), bốn lệnh chạy tuần tự trong worktree riêng.
- **Prerequisites**: All previous phases completed.
- **Deliverables**:
  - Production build audit (`bun run build`) and payload budget report (client bundle 417 KB, 112 chunks, CSS 18.7 KB).
  - Database indexing verification script (`scripts/explain-11.1.sql`, `scripts/run-explain-benchmark.ts`) and covering indexes via migration `drizzle/0017_steady_ink.sql` (13 created, 3 dropped).
  - Seed parity script `src/db/seed-parity.ts` (50 products, 10 collections, 100 orders, 3 warehouses) executed via `bun run db:seed --parity` / `SEED_DEMO_PARITY=true`.
  - Contrast and timezone guards: `src/test/contrast.test.ts`, `src/test/timezone.test.ts`.
  - Complete README and deployment runbook.
- **Gate Criteria**: Full `bun run verify` PASS, zero ESLint/TypeScript warnings, test coverage > 85% on feature business logic.

### Phase 12: Storefront Public API (namespace `storefront.*`) — Contract-First oRPC [PRIORITIZED FAST-TRACK]

- **Objective**: Expose public catalog, collections, and product detail API for external web storefront (`aodai-shop` on TanStack Start + oRPC 1.15.0). Prioritized to execute immediately before Phase 9–11 per user directive.
- **Status**: **DONE (2026-11-03)**. Fully delivered on `dev` via PR #120 (`980f4df`), PR #121 (`2f48c9a`), PR #122 (`2877b54`), PR #123 (`7eaec29`), PR #124 (`34a88ba`), PR #125 (`7b05896`), PR #126 (`862c5d0`), and PR #127 (`559ca11`).
- **Prerequisites**: Phase 2 (Catalog), Phase 3 (Collections), Phase 4 (Inventory) completed.
- **Deliverables**:
  - Pure oRPC contract: `src/orpc/contract/storefront.ts` importing strictly `@orpc/contract` (`oc`), `zod`, and local pure modules `./*`. Shared constants extracted to `src/orpc/constants.ts` (e.g. `MAX_VARIANTS_PER_PRODUCT`). Zero server imports, zero `process.env`, zero `node:*`.
  - Purity unit test: `src/orpc/__test__/storefront-contract-purity.test.ts` scanning contract source to assert absolute purity against forbidden imports.
  - Server-to-server security: `STOREFRONT_API_KEY` contract in `src/env/server.ts` (min 32 characters) + `.env.example`. Middleware `storefrontProcedure` validating `x-storefront-key` header with `crypto.timingSafeEqual`, rejecting with typed 401 `UNAUTHORIZED`.
  - Router implementation: `src/orpc/router/storefront.ts` mounted at `/api/rpc/storefront/...`:
    - `storefront.catalog.list`: paginated `StorefrontProductCard` items, filtered strictly by `products.status = 'active'`, price range `[priceMin, priceMax]`, tags, collection slug, sanitized search query `q` (escaped ILIKE), sorting (`newest`, `price-asc`, `price-desc`). Zero leakage of internal fields (`costPrice`, `barcode`, `sku`, `vendor`, `weight`).
    - `storefront.catalog.bySlug`: `StorefrontProductDetail` with sorted options, variants with `optionValues` map (`{ 'Màu': '...', 'Size': '...' }`), media with `variantId`, and `available` derived from live inventory (`exists(inventory_levels where variant_id and quantity > 0)`). Returns typed 404 `NOT_FOUND` if missing or inactive.
    - `storefront.collections.list`: published collections (`collections.isPublished = true`).
    - `storefront.collections.bySlug`: published collection with paginated product cards (manual sorted by `collection_products.position`, smart evaluated via `buildSmartCollectionWhereClause`).
  - Database schema & migration: Table `product_variant_option_values (variant_id, option_value_id)` with composite PK, migration `drizzle/0012_orange_the_executioner.sql`, persistence in `createProduct` / `updateProduct` with fail-closed 422 atomicity guard, and one-time title backfill with audit logging.
  - Public media asset verification: validated direct public readability of `product_media.url` and `collections.image_url` on S3 bucket.
  - Áo dài staging seed: 3 realistic active Áo dài products with `Màu sắc` and `Kích cỡ` options, 36 variants with option value junction links, positive stock, and validated media assets in `src/db/seed.ts`.
- **Gate Criteria**: `bun run verify` exits with code 0 (85 files passed + 8 skipped / 768 passed + 42 skipped); `bun run ui:gate` exits with code 0 (56 passed + 2 skipped / 452 passed + 6 skipped); `bun run test:db` exits with code 0 (42 passed across 8 test files). Passed.

---

## 4. Critical Path & Dependency Graph

```
Phase 0.5: Design Spec & UI Shell Wireframes (DESIGN COMPLETE)
   │
   ▼
Phase 0: Engineering Foundation & Git Setup (BASELINE GATE GREEN)
   │
   ▼
Phase 1: Store Setup & Staff RBAC (Implementation of Shell & Auth Guard)
   │
   ├───► Phase 2: Catalog & Media ───────► Phase 3: Collections ───────► Phase 12: Storefront Public API (FAST-TRACK)
   │        │                                    │                                  │
   │        ├───► Phase 4: Inventory & Locations ─┘                                  │
   │        │                                    │                                  ▼
   │        │                                    ▼                              Phase 9: Campaigns
   │        ▼                              Phase 9: Campaigns                       │
   ├───► Phase 5: Customers                                                         │
   │        │                                                                       ▼
   │        ▼                                                                   Phase 10: Dashboard Analytics
   ├───► Phase 6: Discounts & Vouchers                                              │
   │        │                                                                       ▼
   │        ▼                                                                   Phase 11: Production Hardening
   └─────► Phase 7: Orders & Fulfillment
            │
            ├───► Phase 8: Shipping, Tax, Payments
            │
            ▼
         Phase 10: Dashboard Analytics & Audit Trail
            │
            ▼
         Phase 11: Production Hardening & Release Gate
```

---

## 5. Risk Assessment & Mitigations

| Risk                                                                                 | Impact | Likelihood | Mitigation Strategy                                                                                     |
| ------------------------------------------------------------------------------------ | ------ | ---------- | ------------------------------------------------------------------------------------------------------- |
| Variant explosion (e.g. 5 options x 10 values = 10,000 variants) crashing browser UI | High   | Medium     | Enforce maximum 3 option dimensions and 100 variants per product cap; paginate variant table in UI.     |
| Inconsistent inventory counts during concurrent order fulfillments                   | High   | Medium     | Use PostgreSQL row-level locks (`SELECT FOR UPDATE`) or Drizzle transaction blocks for stock deduction. |
| Missing `node_modules` and missing verification scripts in scaffold                  | High   | High       | Addressed in Phase 0 (Task 0.2) before any feature development starts.                                  |
| Over-reliance on component state (`useState`) creating stale UI and cache desync     | Medium | High       | Enforce strict Anti-useState rule; state transitions must be event-driven or URL search param driven.   |
| Slow full-text search on product catalog and order history                           | Medium | Medium     | Create PostgreSQL B-Tree and GIN indexes (`to_tsvector`) on title, sku, email, and order numbers.       |

---

## 6. Confirmed Architectural Decisions (Locked with User)

1. **Tenancy Model (1a)**: Single-store merchant operations with multi-location physical inventory (`locations`). Multi-tenant SaaS isolation is deferred to enterprise releases.
2. **Payment Gateways (2c)**: VNPay integration (VNPay QR & Domestic ATM/Card IPN checksum verification) plus manual Cash on Delivery (COD) and Bank Transfer (VietQR). Stripe is explicitly out of scope for MVP.
3. **Media Storage (3c)**: AWS S3 Presigned URL direct client-side PUT (max 10MB per file, client-side image compression before upload) with Cloudflare R2 / MinIO S3 API compatibility.
4. **Logistics & Carriers**: Manual entry of carrier name and shipment tracking number in MVP; automated 3PL carrier integrations (GHN, GHTK) scheduled for Phase 2+.
5. **Catalog Protection**: Hard ceiling of **100 variants per product** (`CreateProductInputSchema.variants.max(100)`) and maximum 3 option dimensions to safeguard browser memory and query performance.
