# Shop Admin Task Breakdown & Delivery Control

> **Repository & Branch Strategy**:
>
> - **Remote**: `origin` -> `https://github.com/thanhhuy44/filixer-shop-admin` (private)
> - **Default Branch**: `master` (production / release branch; currently at `a465283`)
> - **Integration Branch**: `dev` (active integration branch; currently at `1710889`)
> - **Current Working Baseline**: `dev` @ `1710889` (tree `c40d466`; PR #52 through PR #167 merged into dev; `bun run verify` passing 128 files / 1164 tests [+15 files / +85 tests skipped]; `bun run ui:gate` passing 85 files / 717 tests [+2 files / +6 tests skipped]; `bun run test:db` 91 passed across 16 test files on live Postgres; baseline đo tại `1710889`; `master` currently at `a465283`)
> - **Branch Flow**: Feature / Chore branch (`feature/<phase>-<task-id>` or `chore/<name>` or `fix/<name>`) -> PR targeting `dev` integration branch. Only Chief merges PRs into `dev`. Master receives release PRs (`dev` -> `master`) opened by Chief for user self-testing and approval.
> - **Pre-push Gate**: `bun run verify` is enforced by git hook before pushing.
>
> **Execution Directive**: Every task follows the Task Contract: **One task = One deliverable + One gate**. Never mark a task as completed without running the gate and reporting the verifiable output. All code changes must be developed on a branch and merged into `master` via PR.
> **Traceability & Contracts**: Requirements, Acceptance Criteria, Zod input/output schemas, and Error Codes (`UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `VALIDATION_FAILED`, `UNPROCESSABLE_CONTENT`, `INVALID_STATE_TRANSITION`, `INSUFFICIENT_STOCK`, `VOUCHER_EXHAUSTED`, `MIN_SPEND_NOT_MET`) are cross-referenced directly from the Business Requirements Document at `.claude/specs/shop-admin-brd.md`.

## Summary Overview

| Phase         | Description                                               | Tasks Count | Owners Involved                         | Status                                                                                                                                   |
| ------------- | --------------------------------------------------------- | ----------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 0.5** | UI/UX Design System & Vector Wireframe Blueprint          | 2           | Designer                                | `[x] completed (2026-10-29)`                                                                                                             |
| **Phase 0**   | Engineering Foundation, Git Strategy & Baseline Gate      | 7           | Backend, DevOps, QC                     | `[x] completed (2026-10-29)`                                                                                                             |
| **Phase 1**   | Store Setup, Staff RBAC & Layout Shell                    | 6           | Backend, Frontend, Designer             | `[x] completed (2026-10-29)`                                                                                                             |
| **Phase 2**   | Catalog Management (Products, Options, Variants, Media)   | 6           | Backend, Frontend, Designer, QC         | `[x] completed (2026-11-03) (6/6 completed)`                                                                                             |
| **Phase 3**   | Collections & Smart Categorization                        | 3           | Backend, Frontend, QC, Designer         | `[x] completed (2026-10-30)`                                                                                                             |
| **Phase 4**   | Multi-Location Inventory & Stock Adjustments              | 4           | Backend, Frontend, QC                   | `[x] completed (2026-10-31)`                                                                                                             |
| **Phase 5**   | Customers & Address Book Management                       | 3           | Backend, Frontend, QC                   | `[x] completed (2026-11-01)`                                                                                                             |
| **Phase 6**   | Discounts & Vouchers Engine                               | 5           | Backend, Frontend, QC, Designer         | `[x] completed (2026-11-05) (5/5 completed)`                                                                                             |
| **Phase 7**   | Orders & Fulfillment State Machine                        | 5           | Backend, Frontend, QC, BA               | `[x] completed (2026-11-02)`                                                                                                             |
| **Phase 8**   | Shipping Zones, Regional Tax & Payment Gateways           | 3           | Backend, Frontend, QC                   | `[x] completed (2026-11-02)`                                                                                                             |
| **Phase 9**   | Marketing Campaigns & Promotional Banners                 | 9           | Backend, Frontend, Designer, QC         | `[x] completed (8/8 delivered; TASK-9.5 handed to the user)`                                                                             |
| **Phase 10**  | Store Dashboard Analytics & Administrative Audit Trail    | 5           | Backend, Frontend, QC                   | `[x] completed (2026-11-05) (5/5 completed)`                                                                                             |
| **Phase 11**  | Production Hardening, Performance Gate & Launch Readiness | 3           | QC, Frontend, Backend                   | `[x] completed (2026-11-06) (3/3 completed)`                                                                                             |
| **Phase 12**  | Storefront Public API (Contract-First oRPC 1.15.0)        | 7           | Backend, QC, DevOps                     | `[x] completed (2026-11-03)`                                                                                                             |
| **Phase 13**  | Shared Image Select & Product Gallery Rework              | 5           | Backend, Frontend, Designer, QC, DevOps | `[x] completed (5/5; release #188 merged 2026-11-23)`                                                                                    |
| **Phase 14**  | Full SSR Data Loading (route loader prefetch)             | 1           | Frontend, QC                            | `[x] completed (2026-11-12) (1/1 completed)`                                                                                             |
| **Phase 15**  | Quality Hardening, Edge-Case Safety & Bug Backlog         | 18          | Backend, Frontend, QC, BA               | `[x] completed (2026-11-16) (18/18; TASK-15.18 header fix)`                                                                              |
| **Phase 16**  | Production Readiness, Migration & Launch Verification     | 5           | DevOps, Chief, User                     | `[~] in progress (4/5; 16.1 [x] 2026-11-26; 16.2 partial: deploy + core smoke done — storefront leg now unblocked, waits on 16.2 close)` |
| **Phase 17**  | Classic Swagger UI for the Storefront API                 | 1           | Backend, QC                             | `[x] completed (2026-11-25) (1/1; band 15, release #258)`                                                                                |

---

## Phase 0.5: UI/UX Design System & Vector Wireframe Blueprint [COMPLETED 2026-10-29]

### [x] TASK-0.5.1: UI/UX Design System Specification & Token Architecture

- **Owner**: Designer
- **Size**: M
- **Dependencies**: None
- **Files**:
  - Create: `.claude/specs/shop-admin-design.md`
- **Description**: Author comprehensive UI/UX design specification covering 10 required architectural sections: aesthetic direction (Instrument Dark / Neutral high-density admin), design tokens (Tailwind v4 theme variables, contrast ratios >= 4.5:1), responsive layout shell, data table density guidelines, modal/drawer ergonomics, form controls, state design (loading, empty, error), anti-UI-slop rules, i18n copy matrix, and design constraints.
- **Acceptance Criteria**:
  - Deliverable exists at `.claude/specs/shop-admin-design.md` (~30KB).
  - Contrasts verified against WCAG 2.1 AA (foreground 17.74:1, accent 5.17:1, border-strong 3.01:1).
  - 100% URL-driven search param state management specified for all data tables and modals.
- **Gate**: Inspection of `.claude/specs/shop-admin-design.md` (Criteria satisfied, Exit 0).
- **Verification Evidence (2026-10-29)**:
  - Document authored at `.claude/specs/shop-admin-design.md` (30.4KB, 10 sections complete).

### [x] TASK-0.5.2: Vector Wireframe Blueprint Suite (8 SVG Layouts)

- **Owner**: Designer
- **Size**: M
- **Dependencies**: TASK-0.5.1
- **Files**:
  - Create: `.claude/specs/shop-admin-design/01-layout-shell.svg`
  - Create: `.claude/specs/shop-admin-design/02-dashboard.svg`
  - Create: `.claude/specs/shop-admin-design/03-product-list.svg`
  - Create: `.claude/specs/shop-admin-design/04-product-editor.svg`
  - Create: `.claude/specs/shop-admin-design/05-inventory-adjust.svg`
  - Create: `.claude/specs/shop-admin-design/06-order-detail-fulfillment.svg`
  - Create: `.claude/specs/shop-admin-design/07-discount-editor.svg`
  - Create: `.claude/specs/shop-admin-design/08-staff-rbac.svg`
- **Description**: Produce 8 high-fidelity SVG wireframe diagrams visualizing all primary administration views: Layout shell, Dashboard KPIs, Product data table, 2-column Product editor with variant matrix, Multi-location inventory drawer, Order detail with split-shipment fulfillment, Discount prose preview, and Staff RBAC permission matrix.
- **Acceptance Criteria**:
  - All 8 SVG files render valid vector XML graphics matching domain constraints in `.claude/specs/shop-admin-design/`.
- **Gate**: Inspection of SVG files in `.claude/specs/shop-admin-design/` (All 8 files present and well-formed).
- **Verification Evidence (2026-10-29)**:
  - 8 SVG files created (5KB - 8.9KB each), perfectly aligned with BRD domain models.

---

## Phase 0: Engineering Foundation, Git Strategy & Baseline Gate [COMPLETED 2026-10-29]

> **Phase 0 Caveat Notes**:
>
> 1. Offline dependency cache mismatch: Due to outbound proxy 403 on registry.npmjs.org, two packages were restored from local offline cache with different versions: `shadcn` 4.20.1 (lock pin 4.23.0) and `cn` 0.2.6 (package.json ^0.5.0). `bun.lock` remains unmodified; run `bun install --frozen-lockfile` once online registry access is granted.
> 2. Database migration & seeder: Database is PostgreSQL managed on Coolify (database `shop_admin` in `postgresql-database` instance); migrations execute via `bun run db:migrate` and seed via `bun run db:seed`.

### [x] TASK-0.1: Git Initialization, Branch Policy & Repository Hygiene

- **Owner**: DevOps / Backend
- **Size**: S
- **Dependencies**: None
- **Files**:
  - Modify: `.gitignore`
  - Create: `.github/PULL_REQUEST_TEMPLATE.md`
- **Description**: Initialize git repository, configure default `master` branch (renamed from `main` to adhere to repository policy), ensure `.gitignore` excludes `node_modules`, `.env.local`, `.output`, `dist/`, and create PR template enforcing verification evidence before merging.
- **Acceptance Criteria**:
  - Given the repository root, running `git status` shows branch `master` with clean working tree.
  - No secrets, build artifacts, or local config files are tracked.
- **Gate**: `git status && git branch --show-current` (Outputs: `master`, clean tree).
- **Verification Evidence (2026-10-29)**:
  - Branch: `master` @ `98fac1a` pushed to `origin/master`, clean working tree.
  - Commits: `3d266bd` (chore(phase-0): silence ignored-file warnings in pre-commit hook), `db09711` (chore(phase-0): baseline gate, env split and git bootstrap).

### [x] TASK-0.2: Package Manifest Scripts & Baseline Dependencies Resolution

- **Owner**: Backend
- **Size**: S
- **Dependencies**: TASK-0.1
- **Files**:
  - Modify: `package.json`
- **Description**: Add unified `verify` script (`"verify": "bun run check && bun run lint && bun run build && bun run test"`) and `ui:gate` (`"ui:gate": "bun run test src/features/"`). Run `bun install` to generate valid `node_modules` and deterministic lockfile.
- **Acceptance Criteria**:
  - Given a fresh clone or workspace, running `bun run verify` executes prettier check, eslint, vite build, and vitest run.
  - The script exits with exit code 0 on the baseline codebase.
- **Gate**: `bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - `bun run verify`: Prettier all match, ESLint no problems, Vite build client (341ms) + ssr (209ms) passed, Vitest 4 files 7 passed (smoke test + sample feature tests). Exit 0.
  - `bun run ui:gate`: Vitest 3 feature test files passed (6 passed). Exit 0.

### [x] TASK-0.3: Environment Schema Parity, Runtime Separation & Fail-Fast Validation

- **Owner**: Backend
- **Size**: S
- **Dependencies**: TASK-0.2
- **Files**:
  - Modify: `.env.example`
  - Create: `src/env/server.ts`, `src/env/client.ts`
  - Test: `src/test/smoke.test.ts`
- **Description**: Reconcile `.env.example` with runtime schemas. Strictly separate server runtime from client runtime:
  - Server variables read strictly from `process.env` (prevents secret leakage into client bundle).
  - Client variables require `VITE_` prefix and read from `import.meta.env`.
  - Validate core database & auth keys: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `PORT`.
  - Validate S3 storage keys: `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT`.
  - Validate VNPay gateway keys: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`.
- **Acceptance Criteria**:
  - Enforces fail-fast behavior: booting without required server secrets throws descriptive Zod validation error immediately (`assertStorageEnv()`, `assertVnpayEnv()`).
  - No server secrets (`S3_SECRET_ACCESS_KEY`, `VNPAY_HASH_SECRET`, `BETTER_AUTH_SECRET`) are accessible under client `import.meta.env` or bundled in client builds.
  - `.env.example` contains documented placeholders for all 8 S3 and VNPay variables alongside DB and Auth.
- **Gate**: `bun run test src/test/smoke.test.ts && bun run check` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - `src/env/server.ts` and `src/env/client.ts` active. `assertStorageEnv()` and `assertVnpayEnv()` implemented.
  - `.env.example` contains all 8 `S3_*` and `VNPAY_*` entries. Prettier check and tests pass (Exit 0).

### [x] TASK-0.4: Database Baseline Schema, Migration Runner & Seed Scaffold

- **Owner**: Backend
- **Size**: M
- **Dependencies**: TASK-0.3
- **Files**:
  - Modify: `package.json`, `drizzle.config.ts`
  - Create: `src/db/seed.ts`
- **Description**: Configure `bun run db:seed` script in `package.json`. Implement idempotent database seeder in `src/db/seed.ts` initializing default store metadata, super-admin account, and base permission set.
- **Acceptance Criteria**:
  - Running `bun run db:generate` produces migration files.
  - Running `bun run db:seed` populates database with initial seed record without throwing errors when re-run.
- **Gate**: `bun run check && bun run lint` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - `src/db/seed.ts` created with idempotent default store and super-admin seeder. Script `"db:seed": "tsx src/db/seed.ts"` added to `package.json`. Prettier and ESLint clean.

### [x] TASK-0.5: Local Pre-Commit / Pre-Push Verification Harness

- **Owner**: DevOps / QC
- **Size**: S
- **Dependencies**: TASK-0.2
- **Files**:
  - Create: `.githooks/pre-commit`, `.githooks/pre-push`
- **Description**: Create standalone git hooks in `.githooks/` configured via `core.hooksPath = .githooks` that wrap `bun run verify`, check for unstaged secret leaks, and verify TypeScript strict conformance.
- **Acceptance Criteria**:
  - Executing pre-commit / pre-push runs gate stages sequentially and exits 0 only when all succeed.
- **Gate**: `git commit` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - Git repository config `core.hooksPath = .githooks` active; verified across commit `3d266bd`. Gate passed with zero warnings.

### [x] TASK-0.6: Environment Split Wiring, Baseline Migration & Doc Parity

- **Owner**: Chief / Backend
- **Size**: S
- **Dependencies**: TASK-0.3
- **Files**:
  - Modify: `src/db/index.ts`, `src/routes/__root.tsx`, `CLAUDE.md`
  - Create: `drizzle/0000_flaky_rhodey.sql` (baseline migration, regenerated in TASK-1.0A)
- **Description**: Wire `serverEnv.DATABASE_URL` in `src/db/index.ts` and `clientEnv.VITE_APP_TITLE` in `src/routes/__root.tsx` to eliminate dead code and establish live fail-fast contracts. Update `CLAUDE.md` env paths (`src/env/{server,client}.ts`) and add `verify`/`ui:gate` to Commands. Generate baseline SQL migration in `drizzle/` for deployment migration via `bun run db:migrate`.
- **Acceptance Criteria**:
  - `grep -rn "@/env" src` yields real consumers in `src/db/index.ts` and `src/routes/__root.tsx`.
  - `drizzle/` directory exists with initial SQL migration and journal.
  - `CLAUDE.md` references match reality.
- **Gate**: `bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - Commit `7ed9262` merged into `master` via `fd11bf1`. Verified `bun run verify` exits 0 (7 tests passed).

### [x] TASK-0.7: Housekeeping — Ignore Worktrees & Build Artifacts

- **Owner**: QC
- **Size**: S
- **Dependencies**: None
- **Files**:
  - Modify: `.gitignore`, `.prettierignore`
- **Description**: Add `.wt/` and `dist/` to `.gitignore` and `.prettierignore` so parallel git worktrees and build outputs do not break `bun run check`. Commit to `chore/ignore-worktrees` and merge into `master` via PR.
- **Acceptance Criteria**:
  - `.wt/` and `dist/` excluded in `.prettierignore`.
  - `.wt/` excluded in `.gitignore`.
  - Clean `bun run check` with active worktrees.
- **Gate**: `bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - Branch `chore/ignore-worktrees` (+6/-1 across `.gitignore` and `.prettierignore`) merged into `master` via PR #1 as squash commit `98fac1a`.
  - Verification gate `bun run verify` on clean `master` @ `98fac1a`: Exit 0 (Prettier check clean, ESLint clean, Vite client+ssr build clean, Vitest 4 files / 7 tests passed). `bun run ui:gate`: Exit 0 (3 files / 6 tests passed).

---

## Phase 1: Store Setup, Staff RBAC & Layout Shell

### [x] TASK-1.0A: Schema Identifier Normalization to UUID

- **Owner**: Backend
- **Size**: S
- **Dependencies**: Phase 0
- **Files**:
  - Modify: `src/db/schema.ts`, `drizzle/0000_flaky_rhodey.sql`
- **Description**: Enforce architectural rule: all table IDs must strictly be UUIDs (`uuid().primaryKey().defaultRandom()`). Refactor existing template table (`todos.id`) from `serial()` to `uuid`, and generate updated migration.
- **Acceptance Criteria**:
  - Zero occurrences of `serial()` in `src/db/schema.ts`.
  - All PK and FK fields strictly typed as `uuid`.
  - `bun run db:generate` produces valid migration.
- **Gate**: `bun run db:generate && bun run verify && bunx tsc --noEmit` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - Branch `feat/schema-uuid-ids` merged into `master` via PR #12 as `60037a1`.
  - `todos.id` converted to `uuid("id").default(sql\`gen_random_uuid()\`).primaryKey()`.
  - Baseline migration regenerated as `drizzle/0000_flaky_rhodey.sql`.
  - Verification: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 8 files / 41 tests passed).

### [x] TASK-1.0B: Better-Auth Drizzle Adapter & Core Schema Wiring

- **Owner**: Backend
- **Size**: S
- **Dependencies**: TASK-1.0A
- **Files**:
  - Modify: `src/lib/auth.ts`, `src/db/schema.ts`
  - Create: `drizzle/0001_opposite_captain_america.sql`
- **Description**: Wire better-auth to Drizzle ORM using `drizzleAdapter(db, { provider: "pg" })` in `src/lib/auth.ts`, sourcing `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` from `serverEnv` (fail-fast validation). Generate core better-auth tables (`user`, `session`, `account`, `verification`) via `bunx @better-auth/cli generate --config src/lib/auth.ts` into `src/db/schema.ts`.
- **Acceptance Criteria**:
  - `src/lib/auth.ts` imports `db` from `@/db/index.ts` and configures `drizzleAdapter`.
  - Auth tables (`user`, `session`, `account`, `verification`) generated with UUID primary keys and `defaultNow()` on `updatedAt`.
  - `bunx tsc --noEmit` clean with zero errors.
- **Gate**: `bun run verify && bunx tsc --noEmit` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - Branch `feat/better-auth-drizzle` merged into `master` via PR #13 as `3c70048`.
  - Auth schema generated in `src/db/schema.ts`: `user`, `session`, `account`, `verification` with 100% UUID PK/FK and `defaultNow()` across all 4 `updated_at` columns.
  - Migration generated as `drizzle/0001_opposite_captain_america.sql` (0000 remained 100% byte-identical).
  - Verification: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 8 files / 41 tests passed).

### [x] TASK-1.1: Store Settings & Staff RBAC Database Schemas

- **Owner**: Backend
- **Size**: M
- **Dependencies**: TASK-1.0B
- **Files**:
  - Modify: `src/db/schema.ts`
  - Create: `drizzle/0002_brief_garia.sql`
- **Description**: Define tables exactly matching BRD §Domain Model:
  - `stores`: `(id UUID PK defaultRandom(), name text, contact_email text, currency varchar(3) default 'VND', locale varchar(5) default 'vi-VN', timezone text default 'Asia/Ho_Chi_Minh', weight_unit varchar(10) default 'kg', dimension_unit varchar(10) default 'cm', created_at defaultNow(), updated_at defaultNow())`.
  - `staff_members`: `(id UUID PK defaultRandom(), user_id UUID FK -> user.id onDelete cascade, store_id UUID FK -> stores.id onDelete cascade, role staffRoleEnum, status staffStatusEnum default 'active', created_at defaultNow(), updated_at defaultNow())`. Unique constraint on `(user_id, store_id)` and btree indexes.
  - Relations for `stores`, `staff_members`, and `user`.
- **Acceptance Criteria**:
  - Roles enum: `owner`, `manager`, `fulfillment`, `marketing`. Status enum: `active`, `invited`, `suspended`.
  - `user_id` links directly to better-auth `user.id`.
  - Generates `drizzle/0002_*.sql` without modifying or overwriting existing migrations (`0000` and `0001` byte-identical).
- **Gate**: `bun run db:generate && bun run verify && bunx tsc --noEmit` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - PR #16 merged into `nightly/2026-10-29` as `6970d4b`.
  - Migration generated as `drizzle/0002_brief_garia.sql` (blob SHAs for `0000_flaky_rhodey.sql` and `0001_opposite_captain_america.sql` byte-identical).
  - Verification: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 8 files / 41 tests passed), `bun run ui:gate` (Exit 0, 6 files / 36 tests passed).

### [x] TASK-1.2: Store Settings & Staff Management oRPC Procedures

- **Owner**: Backend
- **Size**: M
- **Dependencies**: TASK-1.1
- **Files**:
  - Create: `src/orpc/rbac.ts`, `src/orpc/router/staff.ts`, `src/orpc/__test__/rbac.test.ts`, `src/orpc/__test__/staff.test.ts`
  - Modify: `src/orpc/router/index.ts`, `src/orpc/procedure.ts`, `src/test/setup.ts`
- **Description**: Implement procedures strictly adhering to BRD `StaffMeOutputSchema`: `staff.me`, `getStoreSettings`, `updateStoreSettings`, `listStaff`, `inviteStaffMember`, `updateStaffRole`, `removeStaffMember`. Implement RBAC procedure middleware verifying caller permissions across the 4 roles at server layer:
  - `staff.me` returns authenticated profile with store info and `accessibleModules` array (10 enum items) driving frontend navigation.
  - Enforce server-side security contracts: `marketing` is strictly blocked from `settings` and `audit_logs` (`FORBIDDEN`); `fulfillment` has read-only access to catalog (`products.update/create/delete` returns `FORBIDDEN`) and customer access scoped only to orders (`customers.list/detail` returns `FORBIDDEN`); non-owner cannot update store financial/currency settings or invite manager roles (`FORBIDDEN`).
  - Canonical dependency-free RBAC model in `src/orpc/rbac.ts` (0 imports, client-safe) defining `ROLE_MODULES` with 10/10/4/6 mapping assert tests.
  - Inputs validated strictly via Zod schemas.
- **Acceptance Criteria**:
  - `staff.me` returns authenticated profile with store info and `accessibleModules` array matching the BRD Role-to-Module Navigation Matrix.
  - Unauthorized procedure calls reject with standardized error `FORBIDDEN` regardless of client UI state.
  - Inputs validated strictly via Zod schemas.
- **Gate**: `bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - PR #21 merged into `nightly/2026-10-29` as `bf879e7`.
  - Canonical `src/orpc/rbac.ts` implemented with zero dependencies, defining `StaffRole`, `ModuleId`, `ROLE_MODULES` (owner 10, manager 10, fulfillment 4, marketing 6) with exact literal assertions in `src/orpc/__test__/rbac.test.ts`.
  - Procedure middleware in `src/orpc/procedure.ts` enforces `ORPCError("FORBIDDEN")` for unauthorized role mutations (lines 92, 112, 122, 135).
  - PR #22 merged as `f734717`, removing `dotenv` from `src/test/setup.ts` and pinning deterministic test environment.
  - Verification: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 11 files / 70 tests passed).

### [x] TASK-1.3: Admin Layout Navigation Shell & i18n Dictionary

- **Owner**: Frontend
- **Size**: M
- **Dependencies**: TASK-1.1
- **Files**:
  - Create: `src/features/shell/nav.ts`, `src/components/layout/sidebar.tsx`, `src/components/layout/header.tsx`, `src/components/layout/breadcrumbs.tsx`, `src/features/shell/components/forbidden-card.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
  - Create: 10 route stubs in `src/routes/_authed/` (`index.tsx`, `orders.tsx`, `products.tsx`, `collections.tsx`, `inventory.tsx`, `customers.tsx`, `discounts.tsx`, `campaigns.tsx`, `settings.tsx`, `audit-logs.tsx`)
  - Modify: `src/routes/_authed.tsx`, `src/components/ui/sidebar.tsx`, `package.json`, `bun.lock`, `tsconfig.json`
  - Test: `src/features/shell/__test__/nav.test.ts`, `src/features/shell/__test__/header.test.tsx`, `src/test/i18n.test.ts`
- **Description**: Complete responsive admin shell with `/admin/*` routing prefix across all 10 core modules:
  - **Sidebar Rail & Registry Polish**: Add 1 Lucide icon per module to ensure collapsed 64px icon rail renders properly without clipped text pills. Add targeted `/* eslint-disable no-shadow -- vendor */` comment in `src/components/ui/sidebar.tsx:98` to clean upstream warnings.
  - **Header (`header.tsx`)**:
    - Left: Mobile hamburger menu button (`<768px`, triggers Sheet drawer) + dynamic Breadcrumbs trail.
    - Center/Right: Quick Search / `Cmd+K` trigger ("Tìm nhanh sản phẩm, đơn hàng..."), language toggle pill (`VI` / `EN`), Theme toggle (light/dark), Staff avatar dropdown.
    - Staff Dropdown: Name, email, semantic role badge (`Owner`: Slate/Violet, `Manager`: Blue, `Fulfillment`: Amber, `Marketing`: Emerald), and "Đăng xuất" action with muted destructive styling.
  - **Route Guard (`_authed.tsx`) & 403 Forbidden View**:
    - `beforeLoad` inspects `staff.me.accessibleModules`. If user role lacks access to target route (e.g. `fulfillment` navigating to `/admin/settings`), redirect or render centered `ForbiddenCard` (Shield/Lock icon, "Không có quyền truy cập", explanation of restricted role, and CTA button "Quay về Bảng điều khiển" linking to `/admin`).
  - **10 Route Stubs**: Thin route stubs with standard header title, breadcrumbs trail, and empty state placeholder ("Module đang hoàn thiện - Phase X") to prevent 404s or broken navigation.
  - **Active State Highlighting**: Use TanStack Router `<Link>` and `matchRoute` for active nav state styling.
- **Acceptance Criteria**:
  - 10 modules adhere to BRD Role-to-Module Navigation Matrix.
  - Header renders responsive hamburger, breadcrumbs, search trigger, language pill, and staff dropdown.
  - Accessing forbidden route displays 403 Forbidden card without console errors or crash.
  - 10 thin route stubs render cleanly with zero 404s.
  - Symmetrical `en`/`vi` key match verified via test.
- **Gate**: `bun run test src/features/shell && bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - Part 1 merged via PR #2 (`a6e96f7`) and PR #5 (`004b5a4`).
  - Part 2 merged into `nightly/2026-10-29` via PR #17 as `364c62a`.
  - Added Lucide icons per module for 64px rail, `header.tsx` with Cmd+K and staff dropdown, `_authed.tsx` guard with `ForbiddenCard`, 10 route stubs under `/admin/*`, `cmdk@1.1.1` dependency, and i18n runtime (`useLocale` with 50 keys per locale, diff 0).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 9 files / 47 tests passed), `bun run ui:gate` (Exit 0, 7 files / 42 tests passed).
  - Note: Guard currently uses temporary `FALLBACK_ROLE = "owner"` pending live `staff.me` integration in TASK-1.2.

### [x] TASK-1.4: Staff & Settings Feature UI with Unit Tests

- **Owner**: Frontend
- **Size**: M
- **Dependencies**: TASK-1.3
- **Files**:
  - Create: `src/features/settings/components/staff-table.tsx`, `src/features/settings/components/invite-dialog.tsx`, `src/features/settings/__test__/staff-table.test.tsx`
  - Modify: `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
- **Description**: Implement Staff management table following the feature module pattern with context mocking tests:
  - **Horizontal Sub-Tabs**: General, Locations, Shipping, Payments, Staff (RBAC).
  - **Staff Table (40px row height)**: Single-line row structure (`h-10 py-0`, avatar `size-6` = 24px, inline name `text-sm` = 20px, inline email `text-xs`), Role Badge (semantic colors: `Owner` Slate, `Manager` Blue, `Fulfillment` Amber, `Marketing` Emerald), Status Badge (`Active`: emerald, `Invited`: amber, `Suspended`: muted zinc), Created Date, Actions dropdown (`...`).
  - **Invite Staff Dialog**: Form with email input + Role select with inline capability descriptions; 2-step confirmation dialog for destructive actions (suspend, revoke, remove staff).
- **Acceptance Criteria**:
  - Form validation with `react-hook-form` + `@hookform/resolvers/zod`.
  - 2-step confirmation for destructive actions (spec §2.3).
  - Single-line 40px table row density verified without text wrapping or content expansion.
  - Unit tests verify render states, table sorting, and role update interactions.
- **Gate**: `bun run test src/features/settings/` (Exit code: 0, execution < 30ms).
- **Verification Evidence (2026-10-29)**:
  - PR #19 merged into `nightly/2026-10-29` as `d1c5b66`.
  - Staff table verified at exact 40px single-line row height with `h-10 py-0` on cells, `.size-6` avatar, inline name/email, and semantic role/status badges.
  - 2-step confirmation implemented for staff deletion/suspension.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 10 files / 57 tests passed), `bun run ui:gate` (Exit 0, 8 files / 52 tests passed).

---

## Phase 2: Catalog Management (Products, Options, Variants, Media)

### [x] TASK-2.1: Catalog Database Schema (Products, Options, Variants, Media)

- **Owner**: Backend
- **Size**: L
- **Dependencies**: Phase 1
- **Files**:
  - Modify: `src/db/schema.ts`
  - Create: `drizzle/0003_uneven_blazing_skull.sql`, `src/test/catalog-schema.test.ts`
- **Description**: Define tables: `products`, `product_options`, `product_option_values`, `product_variants`, `product_media`. Foreign keys with cascade deletes (media -> variant set null); indices on `status`, `sku`, `barcode`. Hard cap 100 variants exported constant `MAX_VARIANTS_PER_PRODUCT = 100`.
- **Acceptance Criteria**:
  - Enforce unique constraint on `(product_id, sku)`.
  - Enforce status enum: `draft`, `active`, `archived`.
  - All IDs strictly UUID with `defaultRandom()`.
- **Gate**: `bun run db:generate && bun run verify && bunx tsc --noEmit` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - PR #26 merged into `nightly/2026-10-29` as `9a9d04d`.
  - Migration generated as `drizzle/0003_uneven_blazing_skull.sql` (migrations `0000`, `0001`, `0002` byte-identical).
  - 5 catalog tables with UUID PKs, enum statuses, and cascade FKs.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 13 files / 94 tests passed), `bun run ui:gate` (Exit 0, 9 files / 67 tests passed).

### [x] TASK-2.2: Product & Variant Matrix oRPC Procedures, Forward-Only 0004 Migration & S3 Presigned URL [COMPLETED 2026-10-29]

- **Owner**: Backend
- **Size**: L
- **Dependencies**: TASK-2.1
- **Files**:
  - Modify: `src/db/schema.ts`, `src/orpc/router/index.ts`, `package.json`, `bun.lock`
  - Create: `drizzle/0004_safe_titania.sql`, `src/orpc/router/products.ts`, `src/orpc/router/media.ts`, `src/orpc/schema/product.ts`, `src/orpc/__test__/products.test.ts`
- **Description**: Implement `listProducts`, `getProduct`, `createProduct`, `updateProduct`, `archiveProduct`, `deleteProduct` (drafts only), `generateVariantCombinations`, and `generateMediaPresignedUrl`. Contract matches BRD `CreateProductInputSchema` and S3 Presigned POST contract:
  - **Forward-Only Migration `0004_safe_titania.sql`**: Generated case-insensitive global unique index `CREATE UNIQUE INDEX "product_variants_sku_lower_unique" ON "product_variants" USING btree (lower("sku"));` via `uniqueIndex("product_variants_sku_lower_unique").on(sql\`lower("sku")\`)`in`schema.ts`.
  - **SKU Mutability & Global Uniqueness**: SKU must be unique across the entire catalog (including coexisting variants of archived products). Editing a variant's SKU is fully permitted (releasing the old SKU for subsequent use).
  - **Conflict Error Mapping**: Mapped PostgreSQL 23505 duplicate key errors (for both `product_variants_product_id_sku_unique` and `product_variants_sku_lower_unique`) to typed `ORPCError("CONFLICT")` with `data: { field: "sku" }` without leaking PostgreSQL internals.
  - **Server-Side Cap & Safety Enforcement**: Hard ceiling of 100 variants per product enforced via Zod schema refine and transaction check (`VALIDATION_FAILED`). `deleteProduct` is strictly restricted to products in `draft` status; attempting to delete `active` or `archived` products rejects with `FORBIDDEN`.
  - **S3 Presigned POST**: Generated server-side via `@aws-sdk/s3-presigned-post` (`createPresignedPost`) with 300s TTL, exact conditions (`content-length-range 1..10485760`, `eq $Content-Type`), path-style URL support, returning `{ uploadUrl, fields, key, fileUrl, contentType, expiresInSeconds }`. Zero AWS SDK leaks into client bundle.
- **Acceptance Criteria**:
  - Global case-insensitive unique index on `lower(sku)` prevents cross-product collisions while allowing valid SKU edits.
  - Duplicate SKU throws `CONFLICT` identifying `sku` field.
  - Exceeding 100 variants fails with `VALIDATION_FAILED`.
  - Deleting non-draft products rejects with `FORBIDDEN`.
  - Presigned POST policy enforces 10MB limit and content type.
- **Gate**: `bun run test src/orpc/ && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - PR #33 merged into `nightly/2026-10-29` as `4521c12`.
  - Migration generated as `drizzle/0004_safe_titania.sql` (migrations `0000`–`0003` byte-identical).
  - 29 tests in `src/orpc/__test__/products.test.ts` + 10 tests in `src/test/catalog-schema.test.ts`.
  - Added `@aws-sdk/client-s3` and `@aws-sdk/s3-presigned-post` to dependencies.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 15 files / 143 tests passed), `bun run ui:gate` (Exit 0, 10 files / 86 tests passed). Bundle scan clean.

### [x] TASK-2.3: Product Catalog List & Filter View (TanStack Table)

- **Owner**: Frontend
- **Size**: M
- **Dependencies**: TASK-1.3
- **Files**:
  - Create: `src/features/products/index.tsx`, `src/features/products/context/index.tsx`, `src/features/products/components/list.tsx`, `src/features/products/components/filter-bar.tsx`, `src/features/products/components/batch-actions.tsx`, `src/components/ui/checkbox.tsx`, `src/features/products/__test__/products-table.test.tsx`
  - Modify: `src/routes/_authed.tsx`, `src/features/shell/nav.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
- **Description**: Products data table following wireframe `03-product-list.svg`:
  - **Table Layout & Density**: High-density 40px row height (`h-10 py-0`), Geist Mono for numeric SKUs and prices.
  - **Columns**: Checkbox selection, Thumbnail (36x36 rounded object-cover), Title & SKU with hover preview, Status badge (`Active`: emerald border/bg, `Draft`: neutral zinc, `Archived`: muted slate), Inventory balance (sum across variants, amber warning if <= low-stock threshold), Price range (`150,000 ₫ - 350,000 ₫`, right-aligned), Category/Vendor tags, Actions dropdown (Edit, Duplicate, Archive, Delete with 2-step confirm).
  - **Top Filter Bar**: Search input (debounced 200ms, URL param `?q=`), Status filter tabs (`All`, `Active`, `Draft`, `Archived` - binds `?status=`), Category dropdown, "Add product" primary button.
  - **Batch Actions Bar**: Floating pill when >= 1 row selected (Change status, Bulk assign category, Delete with 2-step confirm).
  - **States**: Skeleton shimmer table (5 rows, 40px height, CLS < 0.05); Empty state with box icon, explanatory copy, and "Create first product" CTA.
  - **Phase 1 Technical Debts Closed**:
    - `src/features/shell/nav.ts`: Removed all local role constants (`STAFF_ROLES`, `GROWTH`, `STOCK`, `ADMIN_ONLY`), imported canonical `ROLE_MODULES` from `src/orpc/rbac.ts` one-way with 0 imports in `rbac.ts`.
    - `src/routes/_authed.tsx`: Removed `FALLBACK_ROLE = "owner"`, connected to live `staff.me` session guard (pending -> shell skeleton, unauthorized/missing session -> `ForbiddenCard`).
- **Acceptance Criteria**:
  - Page changes, sorting, and filters update URL query params without full page reload.
  - Empty, loading, and error states rendered gracefully adhering to design tokens.
  - 40px row density and semantic status badge tokens verified.
  - Client bundle verified clean of server environment secrets (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `serverEnv`).
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - PR #25 merged into `nightly/2026-10-29` as `7b624d3`.
  - Added shadcn `checkbox` registry component, products list UI, filter bar with search debounce (200ms) and status tabs, batch action floating pill with 2-step confirmation.
  - Wired `nav.ts` to `src/orpc/rbac.ts` and `_authed.tsx` to live `staff.me`.
  - Gate verification: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 12 files / 85 tests passed), `bun run ui:gate` (Exit 0, 9 files / 67 tests passed).

### [x] TASK-2.4: Multi-Step Product & Dynamic Variant Matrix Editor (Form UI) [COMPLETED 2026-10-29]

- **Owner**: Frontend / Designer
- **Size**: L
- **Dependencies**: TASK-2.3
- **Files**:
  - Create: `src/features/products/components/form/general-section.tsx`, `src/features/products/components/form/options-section.tsx`, `src/features/products/components/form/variant-matrix.tsx`, `src/features/products/components/form/media-uploader.tsx`, `src/features/products/components/form/sidebar-cards.tsx`, `src/features/products/components/form/editor.tsx`, `src/features/products/components/form/compress.ts`, `src/features/products/editor-model.ts`, `src/features/products/hooks/use-unsaved-changes.ts`, `src/features/products/upload.ts`, `src/features/products/adapters.ts`
  - Create: `src/routes/_authed.admin.products_.new.tsx`
  - Test: `src/features/products/__test__/editor.test.tsx`, `src/features/products/__test__/upload.test.ts`, `src/features/products/__test__/adapters.test.ts`
- **Description**: Product creation and editing interface matching wireframe `04-product-editor.svg`:
  - **2-Column Responsive Layout**: Main content (65%) and Sidebar cards (35%), stacking on mobile.
  - **Main Content**:
    1. Title input (auto-generates slug handle), Description textarea (rich-text editor deferred to avoid heavy bundle dependencies in initial release).
    2. Media Gallery Uploader: Drag & drop zone supporting JPEG, PNG, WebP (max 10MB); browser-side WebP compression (0.85 quality, 2000px downscale canvas) before upload; multipart presigned POST upload helper in `upload.ts` strictly adhering to S3 field ordering (policy fields first, `file` appended last) and Content-Type matching; thumbnail grid with reordering (drag + keyboard arrow buttons), primary image star badge, and delete trigger.
    3. Option & Variant Builder: Dynamic option tags (e.g. Size: S, M, L; Color: Red, Blue). Auto-calculates Cartesian product matrix capped at 100 variants maximum. Variant table with 40px rows and inline inputs for Title, auto-generated SKU (`[BASE_SKU]-[VAL1]-[VAL2]`), Price, Compare-at Price, Cost per item, Barcode, Initial inventory.
  - **Sidebar Cards**: Status select (`Draft` vs `Active`), Category/Collection picker, Product type, Vendor/Brand, Tags input.
  - **Sticky Action Bar & Navigation Guard**: Bottom bar on scroll with "Discard changes" and "Save product" buttons; dirty state guard via `useBlocker` (in-app navigation) and `beforeunload` listener (browser close/reload) with 2-step confirmation dialog.
  - **Live Procedure Wiring**: Wired `/admin/products` to `listProducts` via `useQuery` (dynamic query filters `?q=`, `?status=`), wired `/admin/products_.new.tsx` to `createProduct` mutation and S3 presigned POST upload helper.
- **Acceptance Criteria**:
  - Media uploader compresses images client-side before uploading directly via S3 presigned POST.
  - Adding an option dynamically generates variant rows preserving existing entered prices, capping at 100 variants maximum.
  - Client-side validation prevents empty variant SKUs or negative prices.
  - In-app navigation and tab close are safely blocked when form is dirty.
  - Client bundle verified clean of server environment secrets (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `serverEnv`).
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - Part 1 delivered via PR #28 as `f052768`: 65/35 two-column layout, pure `editor-model.ts`, variant matrix capped at 100, 40px single-line row matrix table (`h-10 py-0`), client WebP downscale plan, wired at `/admin/products_/new`.
  - Remainder delivered via PR #31 as `658bd4b`: in-app dirty navigation blocker via `useBlocker`, window reload/close listener via `beforeunload`, accessible drag & drop media reordering with keyboard arrow buttons, primary image star badge, registry fidelity in `src/components/ui/separator.tsx`.
  - Presigned POST upload seam delivered via PR #34 as `1836bf1`: `src/features/products/upload.ts` multipart POST helper respecting S3 field order (policy fields first, `file` appended last).
  - Live query & mutation wiring delivered via PR #35 as `1c66648`: `/admin/products` connected to `listProducts` via `useQuery`, `/admin/products_.new.tsx` connected to `createProduct` mutation and live S3 upload seam, pure adapters in `src/features/products/adapters.ts`.
  - Deferred backlog (non-blocking for MVP launch):
    1. Rich-text description editor (standard `Textarea` currently active; rich-text editor deferred to avoid heavy bundle dependencies in initial release).
    2. Live S3/R2 direct upload in production (requires active bucket credentials and bucket CORS policy for app origin; upload seam, compression, and presigned POST contract fully wired and unit-tested).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 16 files / 154 tests passed), `bun run ui:gate` (Exit 0, 11 files / 93 tests passed). Client bundle free of secrets.

### [x] TASK-2.5: Product Feature Unit Tests, Smoke Verification & Auth Guard Review Suite [COMPLETED 2026-10-29]

- **Owner**: QC / Frontend
- **Size**: M
- **Dependencies**: TASK-2.4
- **Files**:
  - Create: `src/features/products/__test__/adapters.test.ts`, `e2e/smoke.spec.ts`, `playwright.config.ts`
  - Modify: `src/routes/index.tsx`, `src/routes/_authed.tsx`, `package.json`, `bun.lock`
- **Description**: Unit tests and Playwright E2E verification covering catalog data flows, stable test IDs, auth guards, and route rendering:
  - Adapter unit tests verifying `ProductListItem -> list row` and `EditorDraft -> CreateProductInput` boundary mapping.
  - Stable `data-testid` attributes on interactive elements (`nav-item-<id>`, `product-row-<id>`, `editor-save`, `editor-discard`, `batch-archive`, etc.).
  - Playwright two-mode suite:
    - Mode A (`bun run e2e`): Real auth guard assertion proving all 11 `/admin/*` routes strictly demand authentication (`auth-required`), and `/` returns 307 redirect to `/sign-in`.
    - Mode B (`bun run e2e:stubbed`): Dev-only staff stub for UI review capturing screenshots across all modules into `e2e/screenshots/phase-2-stubbed/`.
- **Acceptance Criteria**:
  - Adapter tests verify pure conversions without data loss.
  - Full Playwright E2E suite passes in both honest guard mode and stubbed mode with zero console errors.
- **Gate**: `bun run verify && bun run e2e && bun run e2e:stubbed` (Exit code: 0).
- **Verification Evidence (2026-10-29)**:
  - PR #35 merged as `1c66648`: 6 adapter unit tests + stable test IDs.
  - PR #36 merged as `8a796aa`: Playwright harness + phase-2 route screenshots.
  - PR #38 merged as `b24fb28`: Home redirect route (`/` -> 307 `/sign-in`), three-state auth guard (`auth-required`, `backend-error`, `forbidden-card`), dev staff stub.
  - PR #39 merged as `beed703`: Two-mode Playwright suite (`bun run e2e` 13 passed in 21.2s; `bun run e2e:stubbed` 13 passed in 10.9s).
  - PR #40 merged as `ab34aa5`: Master release commit incorporating all Phase 1 and Phase 2 PRs (#1 through #39).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 23 files / 187 tests passed), `bun run ui:gate` (Exit 0, 18 files / 126 tests passed), `bun run e2e` (Exit 0, 13 passed), `bun run e2e:stubbed` (Exit 0, 13 passed).

### [x] TASK-2.6: Product Creation Initial Stock Ledger Persistence (Fix/Chore) [COMPLETED 2026-11-03]

- **Owner**: Backend & Frontend
- **Size**: S
- **Dependencies**: PR #129 hotfix merged into `dev`
- **Files**:
  - Modify: `src/orpc/router/products.ts`, `src/features/products/editor.tsx`, `src/features/products/components/form/variant-matrix.tsx`, `src/routes/_authed.admin.products_.new.tsx`, `src/features/products/adapters.ts`
  - Create: `src/orpc/__test__/product-initial-stock.db.test.ts`
- **Description**: Implement initial stock persistence through inventory ledger in `createProduct` according to agreed Option 2:
  - Contract strictly retains schema: `initialStock: z.array(z.object({ locationId: z.string().uuid(), available: z.number().int().min(0) })).optional()`. No relaxing `locationId` to optional. Backend does NOT autonomously pick location.
  - Fail-closed validation before transaction:
    - If `locationId` does not exist in `locations` or `is_active = false` -> 422 `UNPROCESSABLE_CONTENT` (`{ field: "variants", reason: "unknown_location" }`).
    - If duplicate `(variant, locationId)` appears in payload (tức cùng một variant gửi >= 2 entries trỏ tới cùng một `locationId`) -> 422 `UNPROCESSABLE_CONTENT` (`{ field: "variants", reason: "duplicate_location" }`). Chú ý: việc nhiều variants khác nhau cùng nhập về một `locationId` là hoàn toàn hợp lệ (sinh 1 dòng level tại kho đó cho mỗi variant).
    - Pre-transaction check guarantees zero DB mutation (`md5(products)` and `md5(product_variants)` unmodified).
  - Transaction execution:
    - For variants with `available > 0`: insert `inventory_levels` and record `inventory_adjustments` (`reason = 'received'`, `previous_quantity = 0`, `new_quantity = available`, `staff_id = context.staff.id`, `note = "Initial stock on product creation"`).
    - For variants with `available = 0`: create `inventory_levels` with `quantity = 0`, zero rows in `inventory_adjustments`.
  - Frontend UI (Phương án B):
    - Add single "Kho nhập tồn ban đầu" selector above variant matrix on product creation form (`editor.tsx` and `components/form/variant-matrix.tsx`), defaulted to first active location from `inventory.listLocations`.
    - Applies selected warehouse across all variant rows: UI gửi một entry cho mỗi dòng variant khi đã chọn kho, kể cả dòng `available: 0` (nhờ vậy mọi variant đều có `inventory_levels` và hiện ra trên `/admin/inventory`, vì `inventory.list` inner join với `inventory_levels`).
    - Chỉ khi cửa hàng hoàn toàn không có location active nào thì mới không gửi `initialStock` (sản phẩm tạo thành công với 0 tồn kho và 0 dòng level).
    - Edit product form keeps stock display read-only.
- **Acceptance Criteria**:
  - `createProduct` with valid `initialStock` writes `inventory_levels` and `inventory_adjustments` with `staff_id = context.staff.id` and `reason = 'received'`.
  - Pre-transaction 422 guards for unknown location or duplicate location per variant in payload (`(variant, locationId)` duplicate).
  - Multiple distinct variants sharing the same `locationId` succeed with 1 level row each.
  - Zero stock variants create level 0 without adjustment log and surface in `/admin/inventory` query.
- **Gate**: `bun run test:db && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-03)**:
  - PR #132 (`c26d4b7`) merged into `dev` as `f875788`.
  - QC verified 15/15 behavioral probes on live PostgreSQL clone, plus transaction atomicity verification (trigger forced exception on ledger table proves zero residual product/variant rows), and 5 mutation proofs.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 85 passed + 10 skipped (95 files) / 791 passed + 53 skipped), `bun run ui:gate` (Exit 0, 56 passed + 2 skipped (58 files) / 467 passed + 6 skipped), `bun run test:db` (Exit 0, 10 test files / 53 passed, 7/7 `product-initial-stock.db.test.ts`).

---

## Phase 3: Collections & Smart Categorization [COMPLETED 2026-10-30]

### [x] TASK-3.1: Collections Database Schema, Migration 0005, Rule Engine & oRPC Procedures [COMPLETED 2026-10-30]

- **Owner**: Backend
- **Size**: L
- **Dependencies**: Phase 2
- **Files**:
  - Modify: `src/db/schema.ts`, `src/orpc/router/index.ts`, `src/orpc/rbac.ts`
  - Create: `drizzle/0005_dizzy_iron_lad.sql`, `src/orpc/schema/collection.ts`, `src/orpc/router/collections.ts`, `src/orpc/__test__/collections.test.ts`
- **Description**: Define tables `collections`, `collection_products`, `collection_rules`. Implement oRPC procedures for manual collections, automated rule evaluation, and preview:
  - **Database Schema**:
    - `collections`: `id` (UUID PK defaultRandom()), `title` (text not null), `slug` (text not null unique), `description` (text), `type` (`manual`, `smart` enum), `rules_match_policy` (`all`, `any` enum), `image_url` (text), `is_published` (boolean default true), timestamps `defaultNow()`.
    - `collection_rules`: `id` (UUID PK defaultRandom()), `collection_id` (FK -> `collections.id` onDelete cascade), `column` (`tag`, `price`, `vendor`, `title` enum), `relation` (`equals`, `contains`, `greater_than`, `less_than` enum), `condition` (text not null), timestamps `defaultNow()`.
    - `collection_products`: `collection_id` (FK -> `collections.id` onDelete cascade), `product_id` (FK -> `products.id` onDelete cascade), `position` (int not null default 0), timestamps `defaultNow()`. Composite PK `(collection_id, product_id)`.
  - **Migration `0005_dizzy_iron_lad.sql`**: Generated forward-only migration via `bun run db:generate`, keeping `0000` through `0004` byte-identical.
  - **RBAC Alignment (BRD Authoritative)**: Removed `collections:write` from `marketing` role in `src/orpc/rbac.ts`; retained `collections:read`. Mutations (`createCollection`, `updateCollection`, `deleteCollection`, manual item management) strictly restricted to `owner` and `manager` (`canMutateCatalog` / `canMutateCollections`). Fulfillment rejected with `FORBIDDEN` across all collection procedures. Unit tests assert marketing mutation rejection.
  - **Rule Engine & Procedures**:
    - `listCollections`: pagination (`page`, `limit`), `q` search on title/slug, `type` filter, `isPublished` filter. Returns `{ items: CollectionListItem[], total, page, limit }` with dynamic `productCount`.
    - `getCollection`: returns collection detail, rules array, and member product IDs if manual.
    - `createCollection`, `updateCollection`, `deleteCollection` (enforces 2-step confirmation at UI; database cascades rules/products).
    - `previewCollectionRule`: accepts `{ rules, rulesMatchPolicy }` and returns `{ count: number }` of matching `active` products without persisting (enables live preview badge in editor).
    - Rule engine evaluates against `active` products only, supporting `all` (AND) and `any` (OR) match policies across column comparisons (`title`, `price`, `vendor`, `tag`).
    - Manual product association: `addCollectionProducts`, `removeCollectionProducts`, `reorderCollectionProducts`.
- **Acceptance Criteria**:
  - Automatic collection dynamically queries matching active products when rules are evaluated with AND (`all`) or OR (`any`).
  - `previewCollectionRule` returns exact count of matching active products.
  - Marketing role rejected with `FORBIDDEN` on collection mutations; Fulfillment rejected with `FORBIDDEN` on all collection routes.
  - Slug uniqueness enforced; duplicate slug returns `CONFLICT` on `slug`.
  - Forward-only migration generated cleanly.
- **Gate**: `bun run test src/orpc/__test__/collections.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-30)**:
  - PR #45 merged into `nightly/2026-10-30` as `20b7487`.
  - Migration generated as `drizzle/0005_dizzy_iron_lad.sql` (migrations `0000`–`0004` byte-identical).
  - RBAC matrix updated: marketing restricted to read-only on collections (`collections:read`), fulfillment denied with `FORBIDDEN`.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 26 files / 232 tests passed), `bun run ui:gate` (Exit 0, 18 files / 126 tests passed).

### [x] TASK-3.2: Collections Management UI (List, Rule Builder & Product Picker) [COMPLETED 2026-10-30]

- **Owner**: Frontend
- **Size**: L
- **Dependencies**: TASK-3.1
- **Files**:
  - Create: `src/features/collections/index.tsx`, `src/features/collections/context/index.tsx`, `src/features/collections/components/list.tsx`, `src/features/collections/components/filter-bar.tsx`, `src/features/collections/components/editor.tsx`, `src/features/collections/components/rule-builder.tsx`, `src/features/collections/components/product-picker-dialog.tsx`, `src/components/ui/switch.tsx`, `src/components/ui/radio-group.tsx`
  - Create: `src/routes/_authed.admin.collections_.new.tsx`, `src/routes/_authed.admin.collections_.$collectionId.tsx`
  - Modify: `src/routes/_authed.admin.collections.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
  - Test: `src/features/collections/__test__/list.test.tsx`, `src/features/collections/__test__/editor.test.tsx`
- **Description**: Collections management interface adhering to design spec Screen 9 & Screen 10 (`shop-admin-design.md`):
  - **Flat Route Convention**: Use `_authed.admin.collections.tsx` (list), `_authed.admin.collections_.new.tsx` (create), and `_authed.admin.collections_.$collectionId.tsx` (detail/edit). Flat route structure strictly maintained.
  - **List View (`/admin/collections`)**: High-density 40px single-line table rows (`h-10 py-0`), Geist Mono numbers for product counts, semantic status tokens (Smart = `bg-accent-soft text-accent border-accent/40`, Manual = `bg-muted text-fg-secondary`, Published = `bg-success-soft text-success`, Draft = `bg-surface-raised text-fg-secondary`), debounced search `?q=`, type tabs `?type=`, and 2-step delete confirmation. Dedicated error state with retry button on query failure.
  - **Editor View (`/admin/collections/new` and `/:collectionId`)**: 2-column layout (65% main, 35% sidebar):
    - Main Column: Title (auto-generates slug), Description textarea, and Dynamic Category Content:
      - If `Smart`: Rule builder with condition rows (Column, Relation, Condition value), Match Policy radio (`all` vs `any`), and live callout badge displaying preview count via `previewCollectionRule`.
      - If `Manual`: Product picker dialog opening table of available products with checkboxes, and sortable collection product table displaying title, SKU, and remove action.
    - Sidebar Column: Type radio group (`Smart` vs `Manual`), Published toggle switch (`switch`), Featured Image URL input.
    - Sticky bottom bar with dirty state detection (`use-unsaved-changes.ts`), leave-confirmation dialog, and 2-step delete confirmation.
  - **Shadcn Primitives**: Added `switch` and `radio-group` from shadcn registry without `--overwrite`.
  - **Permission Gating**: Hide/disable creation, editing, and deletion controls for `marketing` role (`permissions.includes("collections:write") === false`).
  - **Tag Capitalization & Deduplication Polish**: Normalizes tag values to clean whitespace/deduplicated sets, and escapes SQL LIKE wildcard characters (`%`, `_`, `\`) in search query.
- **Acceptance Criteria**:
  - List table strictly respects 40px row height and design system semantic color tokens.
  - Toggling between `Smart` and `Manual` dynamically displays appropriate configuration sections without data loss.
  - Rule builder triggers `previewCollectionRule` and displays live count of matching active products.
  - Navigation blocker warns on dirty form exit.
  - Complete `en`/`vi` i18n key parity verified.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-30)**:
  - PR #46 merged into `nightly/2026-10-30` as `52adb66`: Collections list UI, filter bar, status badges, and read-only gating.
  - PR #48 merged into `nightly/2026-10-30` as `225d144`: Collection editor, smart rule builder, manual picker modal, dirty navigation guard, and live query/mutation wiring.
  - PR #47 merged into `nightly/2026-10-30` as `3fd3363`: Tag capitalization normalization, deduplication, and escaped wildcard search.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 35 files / 327 tests passed), `bun run ui:gate` (Exit 0, 28 files / 226 tests passed).

### [x] TASK-3.3: Collections Unit Testing Suite, E2E Smoke & Review Screenshots [COMPLETED 2026-10-30]

- **Owner**: QC
- **Size**: M
- **Dependencies**: TASK-3.2
- **Files**:
  - Create: `e2e/phase-3-shots.spec.ts`
  - Modify: `src/features/collections/__test__/list.test.tsx`, `src/features/collections/__test__/editor.test.tsx`
- **Description**: Test suite and visual verification for Collections module:
  - Unit tests covering table filtering, sorting, empty states, rule builder row add/remove, preview count assertions, and marketing read-only permission gating.
  - Playwright visual fixture review suite (`e2e/phase-3-shots.spec.ts`):
    - Generates 5 high-fidelity review screenshots: `collections-list.png`, `collections-editor-smart.png`, `collections-editor-manual-picker.png`, `collections-marketing-readonly.png`, and honest un-fixture error state `collections-real-error-state.png`.
- **Acceptance Criteria**:
  - Unit tests execute under 30ms per test file.
  - Playwright test suites pass across all routes in both modes with zero console errors.
- **Gate**: `bun run test src/features/collections/ && bun run ui:gate && bun run e2e` (Exit code: 0).
- **Verification Evidence (2026-10-30)**:
  - PR #49 merged into `nightly/2026-10-30` as `ce07c93`.
  - Captured 5 review screenshots:
    - `e2e/screenshots/phase-3-stubbed/collections-list.png` (111,325 B)
    - `e2e/screenshots/phase-3-stubbed/collections-editor-smart.png` (131,131 B)
    - `e2e/screenshots/phase-3-stubbed/collections-editor-manual-picker.png` (179,795 B)
    - `e2e/screenshots/phase-3-stubbed/collections-marketing-readonly.png` (103,854 B)
    - `e2e/screenshots/phase-3/collections-real-error-state.png` (57,864 B)
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 35 files / 327 tests passed), `bun run ui:gate` (Exit 0, 28 files / 226 tests passed), `bun run e2e` (Exit 0, 13 passed), `bun run e2e:stubbed` (Exit 0, 13 passed), phase-3 fixture tests (5 passed across owner and marketing).

### Technical Debts & Deferred Backlog Registry:

1. **Inventory Stock Status Filter Logic**: Tab `stockStatus` hiện đang lọc trên tổng `quantity` của kho (chưa có tồn cam kết thực tế; sẽ tính toán theo `available = on_hand - committed` khi Phase 7 Orders & Fulfillment hoàn thành).
2. **Category Filter Query Binding**: `ListProductsInputSchema` chưa có trường `category` và câu truy vấn SQL chưa có điều kiện lọc theo category (cần Backend bổ sung vào Zod input schema + procedure trước khi Frontend bind URL param `?category=`). Hiện tại Select category ở `src/features/products/filter.tsx` đã được chuyển sang controlled component với giá trị rỗng mặc định để triệt tiêu cảnh báo Base UI và tránh nhãn hiển thị sai lệch.
3. **ListLocations Procedure Return Shape**: `inventory.listLocations` hiện trả về bare array thay vì object bọc `{ items: Location[] }` (cần chuẩn hoá envelope khi mở rộng pagination/filter cho locations ở Phase 8 Settings).
4. **Inventory Header Action Triggers (Slice 3)**: Hai nút "+ Điều chỉnh tồn kho" và "Chuyển kho" trên header hiện chưa được render (chờ xây dựng `VariantPickerDialog` để chọn sản phẩm/biến thể trước khi mở dialog). Các thao tác từ menu dòng (row action) đã hoạt động hoàn chỉnh end-to-end.
5. **Collection Featured Image Dropzone Seam**: Ảnh đại diện collection ở `src/features/collections/editor-form.tsx` hiện là ô nhập URL thuần (procedure presigned POST S3 với `scope: "collection"` đã sẵn sàng ở server nhưng chưa nối dropzone component ở client).
6. **Manual Collection Reordering**: Chưa có thao tác kéo-thả sắp xếp vị trí (`position`) sản phẩm trực tiếp trong danh sách manual collection.
7. **Smart Collection Matching Products Pagination**: Chưa có UI phân trang cho danh sách sản phẩm khớp điều kiện của smart collection trong màn editor (hiện tại hiển thị đếm số lượng qua `previewCollectionRule`).
8. **Database GIN Index trên `products.tags`**: Chưa đánh GIN index trên cột `tags` của bảng `products` để tối ưu câu truy vấn tag rule của smart collections (hoãn lại đến Phase 11 Hardening & Performance).
9. **Loader SSR Prefetch Strategy**: Chưa cấu hình `loader` prefetch qua `queryClient.ensureQueryData` trong các route mỏng (hiện tại các route fetch lúc mount client-side qua `useQuery`, prefetch lúc SSR cần kịch bản E2E kiểm chứng hydration riêng để tránh thay đổi hành vi ngoài ý muốn).
10. **Staff Status Procedure & UI Synchronization**: Thao tác toggle trạng thái nhân viên trong `SettingsProvider` hiện chỉ cập nhật local state; cần hoàn thiện backend procedure cập nhật trạng thái staff thực sự trong DB.
11. **Order Notifications System**: Cờ `notifyCustomer` và hệ thống gửi email/SMS thông báo khi tạo đơn, giao hàng, hoàn tiền đã được bỏ khỏi MVP; sẽ kết nối với dịch vụ email/SMS ở Phase 9 hoặc phase sau.
12. **Shipment Cancellation / Return Flow**: Chưa hỗ trợ huỷ hoặc hoàn trả từng kiện hàng (shipment/fulfillment) đã tạo; đơn đã fulfilled một phần hoặc toàn phần chỉ xử lý qua luồng refund/restock.
13. **Inventory Reservation & Committed Quantities**: MVP chưa có tồn cam kết (`committed = 0`, `available = on_hand`); tồn kho được trừ trực tiếp khi fulfill và hoàn kho khi refund. Tồn cam kết giữ chỗ khi đặt hàng sẽ được phát triển ở phase sau.
14. **Line-Item Restock Ceiling Tracking (`order_refund_items`)**: Procedure `orders.refund` hiện đang áp dụng quy tắc an toàn 'mỗi đơn chỉ được restock tối đa 1 lần' (hoàn tiền lần sau có restock bị từ chối 422). Để hỗ trợ hoàn kho nhiều đợt chính xác theo từng sản phẩm cần bổ sung bảng `order_refund_items` (`refund_id`, `order_item_id`, `quantity`), do ledger `inventory_adjustments` hiện chỉ lưu `reference_id` trỏ về `order_refunds.id` chứ không gắn với `order_item_id`.
15. **VNPay IPN Invalid Merchant Message Response**: Khi request IPN gửi sai hoặc thiếu `vnp_TmnCode`, server trả về đúng mã `RspCode = "04"`, nhưng trường `Message` hiện vẫn là `"Invalid amount"` thay vì `"Invalid merchant"` (cần cập nhật message string cho chính xác khi vận hành và kiểm toán log).
16. **Store-Level `all_prices_include_tax` Setting**: Bảng `stores` hiện không có cột `all_prices_include_tax` (đã bỏ khỏi giao diện Settings để đơn giản hoá MVP; hiện tại chế độ thuế gồm trong giá hay cộng thêm được xác định theo cờ `is_inclusive` của từng dòng `tax_rates`).
17. **Compound Tax Rates UI Configuration (`is_compound`)**: Cột `is_compound` đã được định nghĩa trong schema database `tax_rates`, nhưng hiện chưa render điều khiển cấu hình trên UI tab thuế (do MVP áp dụng mô hình thuế VAT đơn giản không tính thuế lũy kế; giá trị `is_compound` được bảo lưu nguyên vẹn khi lưu từ UI).
18. **Weight-Based Shipping Rate Nullable Variant Weight Handling**: Cách tính cước vận chuyển theo cân nặng (`weight_based`) phụ thuộc vào cột `product_variants.weight` vốn đang nullable. Khi variant có `weight = NULL` hoặc giỏ hàng trộn sản phẩm có cân và không cân, server xử lý an toàn bằng cách ném lỗi 422 `missing_weight` (thay vì tự động cộng bừa 1 kg). Cần bổ sung quy chuẩn bắt buộc nhập weight khi tạo sản phẩm nếu merchant áp dụng bảng cước theo cân nặng.
19. **S3 Bucket Policy Prefix Scoping**: Policy hiện tại trên Neon storage bucket `assets` đang cấp quyền đọc ẩn danh toàn bucket (`arn:aws:s3:::assets/*` cho action `s3:GetObject`), do API `PutBucketPolicy` từ SDK trả về `NotImplemented`. Cần merchant/owner cập nhật qua Neon storage console để siết chặt `Resource` về đúng hai prefix `arn:aws:s3:::assets/products/*` và `arn:aws:s3:::assets/collections/*` nhằm ngăn chặn việc đọc ẩn danh các thư mục khác ngoài catalog.
20. **Presigned POST Multipart Browser E2E Verification**: Do proxy sandbox của môi trường agent chặn egress direct HTTP POST multipart (`ERR_PROXY_TUNNEL 403`), phép kiểm tra upload S3 của QC mới xác nhận cấu trúc policy/fields và thực hiện upload qua SDK tại đúng key, chưa kiểm chứng cú POST form multipart trực tiếp từ browser. Cần kiểm chứng end-to-end flow upload của admin trên môi trường staging/production đầu tiên (Coolify không bị hạn chế proxy sandbox).
21. **Initial Stock Input Parsing & Boundary Hardening (`products/variant-matrix.tsx:160`)**: Ô tồn kho ban đầu nhận `type=number` nhưng giá trị đi qua `Number.parseInt` (`adapters.ts:71`), nên `1e5`→1, `3.7`→3 (browser báo hợp lệ, ghi sai tồn kho), `-5`→0 im lặng; `available` không có `max` nên giá trị > int4 trả 500. Sửa: một helper `parseWholeNumber()` fail-closed (trả `null` khi không phải số nguyên ≥ 0, không tự cắt), `validateVariants` thêm lỗi dòng `inventory` với key `products.error_inventory_invalid` (en+vi) khoá Save như `price` âm; BE thêm `.max(2147483647)` để ra 400. Test chứng minh khi sửa: `adapters.test.ts` — `inventory: "1e5"` phải không gửi `available: 1`; `editor.test.tsx` — dòng `1e5` và `-5` phải có `errors[key].inventory` và Save bị khoá.
22. **Shared Feedback Primitive (Toast & Inline Alert)**: `[Closed in #166 @ 9795e95]` Bổ sung component `InlineAlert` dùng chung với Base UI Nova preset và i18n support.
23. **Banner Active Toggle Inline Error Feedback**: `[Closed in #166 @ 9795e95]` Cung cấp phản hồi trực quan khi toggle switch thất bại qua `InlineAlert` và rollback vị trí công tắc an toàn.
24. **Media Uploader Silent Upload Failure**: `[Closed in #166 @ 9795e95]` Khối `try/catch` trong `MediaUploader` bắt trọn vẹn các lỗi upload ảnh và hiển thị trực quan qua `uploadErrorKey` ngay tại vùng dropzone (kèm lý do định dạng, dung lượng, hoặc lỗi mạng/presign) thay vì fail im lặng.
25. **Discount Time Window Process JS Clock Inconsistency**: Hai vị trí hiện tại trong `src/orpc/router/discounts.ts` (dòng 32 và 380) sử dụng JS `new Date()` của process để kiểm tra cửa sổ hiệu lực voucher thay vì mốc thời gian `now()` chuẩn hoá từ database server PostgreSQL. Cần chuẩn hoá câu điều kiện thời gian sử dụng SQL `now()` kèm bộ test kiểm chứng độ lệch múi giờ và biên thời gian.
26. **Order Creation Client Subtotal Tampering Prevention (`orders.create`)**: `[Closed in #165 @ fdb0e78]` Thủ tục `orders.create` gỡ bỏ chặn cứng `discountCode`, tự động recompute `cartSubtotal` từ `order_items` và giá DB trước khi áp dụng voucher. Đặt khoá `SELECT ... FOR UPDATE` trên đúng một dòng discount trước các câu đếm usage, chốt thứ tự khoá chuẩn (`discounts` -> `orders` -> `inventory_levels`), lưu `rawShipping` vào `amount_discounted` của `free_shipping`, và vượt qua bài test đua 10 request song song 3 vòng trên coupon `usage_limit_total = 1`.
27. **Seed Parity Test CREATEDB Privilege Handling (`src/db/__test__/seed.db.test.ts`)**: Trong `seed.db.test.ts`, câu lệnh `CREATE DATABASE` trên môi trường database role không có quyền `CREATEDB` sẽ ném mã lỗi PostgreSQL `42501` (`insufficient_privilege`). Cần bổ sung khối bắt mã lỗi `42501` để graceful `ctx.skip()` kèm lý do rõ ràng, đồng thời kéo `parityClient.connect()` vào bên trong khối `try/finally` để đảm bảo kết nối luôn được dọn dẹp sạch sẽ khi gặp lỗi.
28. **Schema Index Redundancy Cleanup (`src/db/schema.ts`)**: Ba index đơn (`inventory_levels_location_id_idx`, `inventory_adjustments_variant_id_idx`, `discount_usage_discount_id_idx`) đã có các composite index mới bao phủ tiền tố (`inventory_levels_location_id_updated_at_idx`, `inventory_adjustments_variant_id_created_at_idx`, `discount_usage_discount_id_created_at_idx`). Cần cập nhật các file test schema assert để không bắt buộc 3 index đơn này, sau đó tạo migration drop 3 index dư thừa nhằm tối ưu chi phí ghi.
29. **Color Contrast Token Guard Extension (`src/test/contrast.test.ts`)**: Bổ sung cặp màu `fg-secondary / surface-raised` (hiện tại đạt tỉ lệ 6.87:1 ở light theme và 9.96:1 ở dark theme, vượt ngưỡng WCAG AA 4.5:1) vào mảng `PAIRS` trong `src/test/contrast.test.ts` ở đợt cập nhật CSS tiếp theo để có guard kiểm tra độ tương phản tự động.
30. **Media Uploader Pure State Updater Hardening (`src/components/media/media-uploader.tsx`)**: Trong `MediaUploader`, hàm `setPending` đang gọi side effect `releasePreview(...)` (`URL.revokeObjectURL`) ngay bên trong functional state updater (`setPending((current) => { ... releasePreview(...); return ... })`). Hiện tại vô hại do repo chưa bật React `StrictMode` và `revokeObjectURL` có tính idempotent. Tuy nhiên, state updater phải là pure function; nếu sau này bật `StrictMode` updater sẽ chạy 2 lần. Cần refactor để kéo `releasePreview` ra ngoài updater trước khi gọi `setPending`.
31. **Media Uploader Pending Preview Key Collision Guard (`src/components/media/media-uploader.tsx`)**: Key định danh preview tạm thời hiện đang được sinh theo công thức `pending-${file.name}-${file.lastModified}`. Nếu người dùng chọn 2 tệp giống hệt nhau (cùng tên, cùng mtime) trong các lượt drop chồng nhau thì key có thể bị trùng. Cần chuyển sang sử dụng `crypto.randomUUID()` để đảm bảo key luôn duy nhất tuyệt đối trong mọi tình huống.
32. **Media Uploader Primary Image Auto-Promotion on Deletion (`src/features/products/editor.tsx`)**: Đã quyết (Chief): Tự động nâng ảnh đầu tiên còn lại theo thứ tự hiển thị thành primary (`primary = true`) khi ảnh đang là primary bị xoá, đảm bảo tính nhất quán dữ liệu thumbnail danh sách sản phẩm. Trường hợp xoá hết ảnh thì không còn primary (trạng thái hợp lệ). Yêu cầu 3 test: xoá ảnh đang primary → ảnh kế tiếp thành primary; xoá ảnh không primary → primary không đổi; xoá ảnh cuối → không còn primary và không lỗi. Sẽ đóng khi PR của Frontend merge vào `dev`.

### Design System & Performance Guard Notes:

1. **Light Theme Surface Token Usage Boundary (`muted-foreground` on `surface-raised`)**:
   - Cặp `muted-foreground` trên nền `surface-raised` ở light theme có tỉ lệ tương phản là **4.39:1** (đạt ngưỡng 3.0:1 cho thành phần đồ họa / icon, nhưng dưới ngưỡng 4.5:1 của văn bản thông thường theo WCAG AA).
   - Quy chuẩn: Token này **chỉ được phép sử dụng cho icon và thành phần đồ họa**, tuyệt đối không dùng để render văn bản (text).
2. **Product Status Filtering Plan Benchmark under Data Skew**:
   - Đối với truy vấn danh sách sản phẩm khi có bộ lọc `status`, trường hợp dữ liệu bị lệch nặng (toàn bộ sản phẩm thoả mãn trạng thái nằm ở cuối mốc `updated_at`), PostgreSQL planner sử dụng `Index Scan using products_updated_at_idx` kết hợp bộ lọc có thể phải quét 17,935 dòng và 39,999 buffers (thời gian thực thi 16.56ms so với 0.087ms ở trường hợp thông thường, chênh lệch 190× tại 20,000 dòng).
   - Lưu ý kiến trúc: Composite index `(status, updated_at DESC)` không giải quyết được hiện tượng này do planner không nhận biết được sự tương quan phân bổ giữa status và updated_at.

### Active Critical Monetary Bugs Registry:

(No active critical monetary bugs at present).

### Active Bugs Registry:

(No active bugs at present).

### Fixed Bugs & Completed Debts Registry:

1. **Product image upload fails with 500 — object storage env missing at runtime (BUG-1) (Closed 2026-11-06)**: Quá trình presign upload ảnh sản phẩm ném 500 `assertStorageEnv` do tiến trình `bun dev` chưa được restart sau khi cập nhật `.env.local` (`vite.config.ts` nạp env một lần lúc khởi động). Sau khi restart `bun dev`, presign và upload lên Neon storage hoạt động bình thường end-to-end.
2. **Product image upload storage instance & bucket mismatch (BUG-2) (Closed 2026-11-06)**: Ban đầu nghi vấn policy bucket private, nhưng sau khi đối chiếu endpoint và bucket cho thấy nguyên nhân cốt lõi là lệch giữa 2 storage instances (`br-sweet-sound-az38n9g8` c-3, bucket `assets` vs `br-jolly-voice-b3hjxebt` c-4, bucket `uploads`). Sau khi người dùng đồng bộ cả `S3_ENDPOINT` và `S3_BUCKET` trong `.env.local` theo đúng instance mới và restart `bun dev`, presign và POST upload S3 thành công với HTTP 200 OK (object upload đúng key và bucket `uploads`). Triệu chứng ảnh không hiển thị sau upload thực chất là lỗi frontend xử lý kết quả trả về, được tách và quản lý riêng tại BUG-4.
3. **Option values input swallows comma separator on keystroke (BUG-3) (PR #171 @ `212e378`)**: Tại ô nhập giá trị thuộc tính (`src/features/products/components/form/options-section.tsx`), `onChange` trước đó thực thi `split(",").map(v => v.trim()).filter(Boolean)` khiến dấu phẩy vừa gõ bị nuốt ngay lập tức. Fix: lưu `valuesRaw` trong `VariantOptionDraft`, bind controlled input vào `valuesRaw`, parse mảng `values` động cho ma trận biến thể, và chuẩn hoá / deduplicate khi `onBlur`. QC audit đã kiểm tra toàn bộ các chỗ nghi ngờ (`products/model.ts:46 normalizeTags`, `shipping-zones.tsx:101 .split(",")`) → đều đã theo đúng khuôn chuẩn giữ chuỗi thô, parse khi submit/derived, không còn chỗ nào bị lỗi tương tự.
4. **Uploaded image not added to product form state (BUG-4) (PR #175 @ `af2ff5f`)**: Khi upload ảnh sản phẩm trong `/admin/products/new`, S3 direct upload thành công nhưng `MediaUploader` trước đó vứt bỏ URL trả về và `editor.tsx` không map vào `draft.images`, dẫn đến lưu sản phẩm gửi `media: []` (`src/features/products/adapters.ts:110` tại `dev` `fae73d8`) và sinh file mồ côi trên S3. PR #175 đã bổ sung callback `onUploaded` trong `MediaUploader`, hook vào `draft.images` trong `editor.tsx`, preview tạm thời qua `createObjectURL` kèm revoke khi unmount tránh memory leak, và kiểm chứng với 2 test (DOM `<img src>` và `toCreateProductInput(draft).media`) cùng mutation test đỏ khi vứt URL.
5. **Order Creation Client Subtotal Tampering Prevention (`orders.create`) & Concurrency Lock (Debt 26) (PR #165 @ `fdb0e78`)**: Thủ tục `orders.create` gỡ bỏ chặn cứng `discountCode`, tự động recompute `cartSubtotal` từ `order_items` và giá DB trước khi áp dụng voucher. Đặt khoá `SELECT ... FOR UPDATE` trên đúng một dòng discount trước các câu đếm usage, chốt thứ tự khoá chuẩn (`discounts` -> `orders` -> `inventory_levels`), lưu `rawShipping` vào `amount_discounted` của `free_shipping`, và vượt qua bài test đua 10 request song song 3 vòng trên coupon `usage_limit_total = 1` (đúng 1 đơn thành công, 9 đơn nhận 422 `voucher_exhausted`).
6. **Shared Feedback Primitive (Toast & Inline Alert) (Debt 22) (PR #166 @ `9795e95`)**: Bổ sung component `InlineAlert` alert dùng chung với Base UI Nova preset và i18n support.
7. **Banner Active Toggle Inline Error Feedback (Debt 23) (PR #166 @ `9795e95`)**: Cung cấp phản hồi trực quan khi toggle switch thất bại qua `InlineAlert` và rollback vị trí công tắc an toàn.
8. **Media Uploader Silent Upload Failure (Debt 24) (PR #166 @ `9795e95`)**: Khối `try/catch` trong `MediaUploader` bắt trọn vẹn các lỗi upload ảnh và hiển thị trực quan qua `uploadErrorKey` ngay tại vùng dropzone (kèm lý do định dạng, dung lượng, hoặc lỗi mạng/presign) thay vì fail im lặng.
9. **Voucher Evaluation Target Scoping Omission (`validateCouponCode`) (PR #155 @ `8940087`)**: Đã bổ sung logic scoping `applies_to = specific_products | specific_collections` vào `validateCouponCode` (`src/orpc/router/discounts.ts`), batch query indexed kiểm tra collection match không N+1, lấy tổng các dòng hàng khớp làm nền tính giảm (`eligibleSubtotal`), và ưu tiên tổng tiền dòng hàng thực tế thay vì tin `cartSubtotal` client tự khai. Kiểm chứng qua unit test cart 2 dòng và DB test trên PostgreSQL thật (`src/orpc/__test__/discounts.test.ts`, `src/orpc/__test__/automatic-discounts.db.test.ts`). (Phát hiện 2026-11-05, đóng bởi PR fix #155).
10. **Conflict mapping unwrap for Postgres 23505 (PR #88 @ `33c61e0`)**: `products/create` (SKU), `collections/create` (slug), `customers/create` (email), và `discounts/create` (code) trước đó trả về 500 `INTERNAL_SERVER_ERROR` thay vì typed `409 CONFLICT` do Drizzle 0.45.2 bọc lỗi pg trong `DrizzleQueryError.cause`. Đã tạo helper dùng chung `src/orpc/db-error.ts` (`extractPgError`, `handleDatabaseError`, `handleDiscountDbError`) với whitelist constraint cụ thể và test kiểm chứng trên PostgreSQL thật (`conflict-mapping.db.test.ts`). (Phát hiện 2026-11-01, sửa ở PR fix riêng #88).
11. **Interactive Row Menus & Account Sign-Out (PR #91 @ `14b1c4e`)**: Các menu thao tác dòng (archive/delete cho products, staff role/remove) và dropdown menu tài khoản góc trên trước đó không nhận click do thiếu event wiring; đã sửa với router navigation và hàm logout xóa session sạch sẽ.
12. **Customer Address Dialog Remount & Deduplication (PR #85 @ `8872cce`)**: Dialog địa chỉ sau khi submit thành công không tự đóng và không reset form, dẫn đến nguy cơ người dùng bấm lưu lần 2 tạo địa chỉ trùng; đã sửa bằng key-based remounting và `setAddressOpen(false)` sau khi mutation resolve kèm test kiểm chứng trên DB thật (`address-once.test.ts`).
13. **Timestamp Without Time Zone Migration (PR #97 @ `6cac73b`)**: Toàn bộ 46 cột `timestamp` trên 23 bảng đã được chuyển đổi sang `timestamp with time zone` (`timestamptz`) qua migration `drizzle/0009_wild_frog_thor.sql`. 100% lệnh migration sử dụng cú pháp an toàn `USING "<col>" AT TIME ZONE 'UTC'`, đảm bảo drift = 0ms giữa session UTC và Asia/Ho_Chi_Minh, session auth của better-auth giữ nguyên hạn 7 ngày không nhảy.
14. **Discounts Target Picker Dialog (PR #94 @ `c0bb4e1`)**: Đã xây dựng `TargetPickerDialog` multi-select cho `specific_collections` và `specific_products` trong discount editor, bật lại 2 option phạm vi kèm validation chặn rỗng ở draft.
15. **Product Editor Route (PR #99 @ `df3e0d8`)**: Đã tạo route `/admin/products/$productId` hiển thị giao diện chỉnh sửa sản phẩm đã có, kết nối nút Edit từ menu dòng của danh sách sản phẩm.
16. **HTTP 422 Standard Error Code (PR #105 @ `5fe6463`)**: Thay thế toàn bộ mã `VALIDATION_FAILED` thành `UNPROCESSABLE_CONTENT` (HTTP 422) trên products và orders procedures theo chuẩn REST/oRPC.
17. **Initial Owner Account Idempotent Bootstrap (PR #114 @ `a8d3649`)**: Seed initial owner account vào PostgreSQL bằng câu lệnh idempotent `ON CONFLICT DO NOTHING`, khắc phục tình trạng thiếu tài khoản owner ban đầu trong cơ sở dữ liệu clone sạch.
18. **VNPay IPN C12 URI Decode & Single-Pass Fallback Removal (PR #118 @ `150710c`)**: Đóng 2 lỗ hổng bảo mật trong xử lý IPN: (1) `vnp_TxnRef` được decode đúng 1 lần (`decodeURIComponent`) trong `try/catch` để ánh xạ chính xác định dạng `#1001` trong database, không double-decode làm lọt chuỗi lạ; (2) loại bỏ hoàn toàn nhánh fallback decode chữ ký (chỉ chấp nhận HMAC-SHA512 trên raw query string), bảo vệ cơ chế chữ ký nguyên bản tuyệt đối chống giả mạo query.
19. **Database Tests Concurrency Interleaved Failure (`test:db`) (PR #122 @ `2877b54`)**: Trước PR #122, lệnh `bun run test:db` chạy vitest song song các file test DB (`orders-item-count.db.test`, `storefront.db.test`, `shipping-tax.db.test`, `seed.db.test`...) trên cùng một cơ sở dữ liệu `QC_TEST_DATABASE_URL`, dẫn đến tranh chấp fixtures và xoá dữ liệu của nhau gây lỗi chập chờn (2 failed / 38 passed). Đã bổ sung cờ `--no-file-parallelism` vào script `test:db` trong `package.json` và cập nhật tài liệu `README.md` / `e2e/README.md`, đưa toàn bộ 8 file / 40 test DB thật về trạng thái pass 100% ổn định.
20. **Atomicity & Fail-Closed Guard in `updateProduct` Options Update (PR #125 @ `7b05896`)**: Trước PR #125, khi gọi API `updateProduct` với `options` mới nhưng bỏ qua `variants`, procedure tiếp tục xử lý và chỉ dựng lại liên kết cho các variant title cũ còn trùng tên option, dẫn đến variant bị mất một phần option values trong bảng nối `product_variant_option_values` một cách âm thầm. Đã bổ sung guard fail-closed ném typed 422 `UNPROCESSABLE_CONTENT` (`field: "variants", reason: "options_changed_without_variants"`) nằm ngay trước khối `db.transaction`, đảm bảo tính nguyên tử all-or-nothing (toàn bộ options, variants, links và `updated_at` của sản phẩm được giữ nguyên vẹn).
21. **Variant Reconciliation In-Place & Guard Against Deleting Variants with Orders or Stock (PR #129 @ `d8e9353`)**: Trước PR #129, form sửa sản phẩm (`/admin/products/$productId`) gửi mảng `variants` không kèm `id`, khiến procedure `updateProduct` xoá toàn bộ variants cũ và insert lại mới. Điều này gây lỗi 500 ném ra từ PostgreSQL FK RESTRICT khi sản phẩm đã có đơn hàng trong `order_items`, đồng thời làm mất toàn bộ lịch sử tồn kho và reset số lượng về 0. PR #129 đã xử lý triệt để 2 đầu: (1) Frontend mang `variant.id` qua `VariantDraft`, gán `id` theo key option values, đổi ô stock thành link `/admin/inventory?q=<sku>`, map lỗi server theo từng dòng và khoá nút Save khi có lỗi; (2) Backend reconcile in-place trong `db.transaction` (variant có `id` update tại chỗ giữ nguyên UUID và tồn kho; variant không có `id` insert mới; variant bị bỏ khỏi payload bị từ chối 409 `variant_has_orders` hoặc `variant_has_inventory`, chỉ xoá khi variant hoàn toàn sạch; fail-closed 422 trước transaction cho `variant_not_in_product`, `duplicate_variant_id`, `unknown_variant_id` và trùng SKU; bỏ qua `initialStock` trên variant update). Đã kiểm chứng qua 15 probe cases độc lập và 9 files / 46 tests DB (`variant-reconcile.db.test.ts`).

---

## Session 2026-10-31: Codebase Consolidation & Feature Architecture Refactor [COMPLETED 2026-10-31]

> Refactor sprint executed on `nightly/2026-10-31` to consolidate architecture across all modules before Phase 4. Zero logic/behavioral regressions: 15 PRs (#52 through #66), all rename operations verified bit-identical via `rename-audit`, and real-data browser screenshots verified byte-identical.

### [x] TASK-REFACTOR-1: Settings & Shell Architecture Alignment [COMPLETED 2026-10-31]

- **Deliverables**:
  - PR #52 (`15b00fc`): Authored canonical feature structure specification (`docs/feature-structure.md`).
  - PR #53 (`38efc59`): Extracted `inviteStaffSchema` and `InviteStaffInput` into `src/features/settings/schema.ts`.
  - PR #54 (`8768834`): Reorganized staff context into `src/features/shell/context/index.tsx`.
- **Gate**: `bun run verify` (Exit 0, 36 files / 332 tests passed), `bun run ui:gate` (Exit 0, 28 files / 228 tests passed).

### [x] TASK-REFACTOR-2: RPC Context Headers & Auth Native Submit Fixes [COMPLETED 2026-10-31]

- **Deliverables**:
  - PR #55 (`4b1fa6e`): Forwarded incoming request headers and cookies into oRPC context handler in `src/routes/api.rpc.$.ts`, resolving 401 Unauthorized errors on authenticated procedure calls.
  - PR #56 (`a9b08e9`): Fixed native HTML form GET submission during pre-hydration phase on `SignInForm`.
- **Gate**: `bun run verify` (Exit 0, 36 files / 332 tests passed), `bun run ui:gate` (Exit 0, 28 files / 228 tests passed).

### [x] TASK-REFACTOR-3: Collections Feature Consolidation [COMPLETED 2026-10-31]

- **Deliverables**:
  - PR #57 (`659a095`): Relocated page views to feature root (`filter.tsx`, `list.tsx`, `rule-builder.tsx`, `product-picker.tsx`, `editor-form.tsx`). Verified via `rename-audit` (6/6 renames bit-identical, 0 lines outside imports modified).
  - PR #59 (`a15fcbd`): Extracted `collectionsSearchFrom` into `schema.ts`, `collectionsListQueryOptions` into `query.ts`, and converted `src/routes/_authed.admin.collections.tsx` to thin route.
- **Gate**: `bun run verify` (Exit 0, 36 files / 332 tests passed), `bun run ui:gate` (Exit 0, 28 files / 228 tests passed). 4 real-data screenshots byte-identical.

### [x] TASK-REFACTOR-4: Products Feature Consolidation & Select Fix [COMPLETED 2026-10-31]

- **Deliverables**:
  - PR #60 (`c63c61f`): Relocated product page views to feature root (`list.tsx`, `filter.tsx`, `batch-actions.tsx`, `editor.tsx`), elevated `use-unsaved-changes.ts` to `src/hooks/`. Verified via `rename-audit` (5/5 renames bit-identical).
  - PR #62 (`45ce6fc`): Extracted `productsSearchFrom` into `schema.ts`, `productsListQueryOptions` into `query.ts`, and eliminated raw `orpc` imports from product route.
  - PR #64 (`534210d`): Converted category select in `src/features/products/filter.tsx` to controlled component with empty default value, eliminating Base UI console warning and preventing misleading filter labels. Added unit test.
- **Gate**: `bun run verify` (Exit 0, 36 files / 333 tests passed), `bun run ui:gate` (Exit 0, 28 files / 229 tests passed).

### [x] TASK-REFACTOR-5: Auth Module Consolidation [COMPLETED 2026-10-31]

- **Deliverables**:
  - PR #63 (`43dcaef`): Extracted `signInSchema` and `SignInValues` into `src/features/auth/schema.ts`.
  - PR #65 (`fb2145c`): Replaced `components/sign-in-page.tsx` and export-only barrel `index.ts` with canonical feature root `src/features/auth/index.tsx`.
- **Gate**: `bun run verify` (Exit 0, 36 files / 332 tests passed), `bun run ui:gate` (Exit 0, 28 files / 228 tests passed).

### [x] TASK-REFACTOR-6: Test Harness Hardening & Sample Cleanup [COMPLETED 2026-10-31]

- **Deliverables**:
  - PR #58 (`eb62282`): Added opt-in Playwright E2E suites for real database testing (`e2e/real-data.spec.ts`) and backend error state assertions (`e2e/backend-error.spec.ts`) without requiring live DB for default test runs.
  - PR #61 (`38f8483`): Hardened E2E test fixture seeder with `WHERE NOT EXISTS` on `collection_rules` to ensure strict execution idempotency.
  - PR #66 (`fb2858c`): Completely removed dead template feature `src/features/sample/` (4 components + 3 test files), cleanly reducing baseline test suite count by 6 tests.
- **Gate**: `bun run verify` (Exit 0, 33 files / 327 tests passed), `bun run ui:gate` (Exit 0, 25 files / 223 tests passed), `bun run e2e` (Exit 0, 13 passed + 7 skipped).

---

## Phase 4: Multi-Location Inventory & Stock Adjustments [COMPLETED 2026-10-31]

### [x] TASK-4.1: Inventory Schema, Constraints, Migration 0006 & Transactional Procedures [COMPLETED 2026-10-31]

- **Owner**: Backend
- **Size**: L
- **Dependencies**: Phase 2
- **Files**:
  - Modify: `src/db/schema.ts`, `src/orpc/router/index.ts`
  - Create: `drizzle/0006_silent_puff_adder.sql`, `src/orpc/schema/inventory.ts`, `src/orpc/router/inventory.ts`, `src/orpc/__test__/inventory.test.ts`, `src/test/inventory-schema.test.ts`
- **Description**: Define tables: `locations`, `inventory_levels`, `inventory_adjustments`. Implement oRPC procedures for stock levels, atomic adjustments, and transfers:
  - **Database Schema & Constraints**:
    - `locations`: `id` (UUID PK defaultRandom()), `name` (text not null), `address_line1` (text), `city` (text), `country` (text), `is_active` (boolean default true), `is_fulfillment_origin` (boolean default false), timestamps `defaultNow()`.
    - `inventory_levels`: `id` (UUID PK defaultRandom()), `variant_id` (FK -> `product_variants.id` onDelete cascade), `location_id` (FK -> `locations.id` onDelete restrict), `quantity` (int not null default 0), timestamps `defaultNow()`. Unique constraint `(variant_id, location_id)` and database check constraint `check (quantity >= 0)` (Postgres error `23514`).
    - `inventory_adjustments`: `id` (UUID PK defaultRandom()), `variant_id` (FK -> `product_variants.id` onDelete cascade), `location_id` (FK -> `locations.id` onDelete restrict), `delta` (int not null), `reason` (`received`, `damaged`, `inventory_count`, `fulfillment`, `correction`, `transfer` enum), `note` (text), `reference_id` (text), `created_at` `defaultNow()`.
  - **Migration `0006_silent_puff_adder.sql`**: Generated forward-only migration via `bun run db:generate`, keeping `0000` through `0005` byte-identical.
  - **Enum Parity Contract**: Export `INVENTORY_REASONS = ["received", "damaged", "inventory_count", "fulfillment", "correction", "transfer"] as const` matching Zod schema, database enum, and i18n keys bi-directionally.
  - **Transactional Procedures**:
    - `inventory.listLevels({ productId?, locationId?, page, limit })`: returns `{ items: [{ variantId, locationId, sku, title, quantity, updatedAt }], total }`.
    - `inventory.adjustLevel({ variantId, locationId, delta, reason, note? })`: executes atomic adjustment using `SELECT ... FOR UPDATE` or atomic update within a transaction, logs adjustment record, returns `{ quantity, adjustmentId }`.
    - `inventory.transferStock({ variantId, fromLocationId, toLocationId, quantity, note? })`: transfers stock within a single transaction (source delta negative, destination delta positive), writes 2 adjustment ledger entries sharing the same `reference_id`, returns `{ from, to, referenceId }`.
    - `inventory.listAdjustments({ variantId?, locationId?, page, limit })`: queries ledger entries ordered newest first.
- **Acceptance Criteria**:
  - Quantity balance can never be negative; attempting to adjust below 0 rejects with `INSUFFICIENT_STOCK` (or Postgres check violation `23514`).
  - Cross-location transfers execute atomically within a single SQL transaction.
  - Enum parity unit test asserts `INVENTORY_REASONS` matches `en` and `vi` i18n keys exactly.
- **Gate**: `bun run test src/orpc/__test__/inventory.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-31)**:
  - PR #74 merged into `nightly/2026-10-31` as `702b4e7`.
  - Migration generated as `drizzle/0006_silent_puff_adder.sql` creating `locations`, `inventory_levels`, `inventory_adjustments` with check constraint `check (quantity >= 0)`.
  - Implemented `inventory.listLevels`, `inventory.adjustLevel`, `inventory.transferStock`, `inventory.listAdjustments` in `src/orpc/router/inventory.ts`.
  - Concurrency safety with `SELECT ... FOR UPDATE`, atomic transfers logging 2 adjustment records with identical `reference_id`.
  - Enum parity test asserting `INVENTORY_REASONS` matches `inventory_reasons` across `en` and `vi`.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 36 files / 352 tests passed), `bun run ui:gate` (Exit 0, 26 files / 228 tests passed).

### [x] TASK-4.2: Bulk Inventory Management UI (Canonical Feature Architecture) [COMPLETED 2026-10-31]

- **Owner**: Frontend
- **Size**: L
- **Dependencies**: TASK-4.1
- **Files**:
  - Create: `src/features/inventory/schema.ts`, `src/features/inventory/query.ts`, `src/features/inventory/index.tsx`, `src/features/inventory/list.tsx`, `src/features/inventory/filter.tsx`, `src/features/inventory/model.ts`
  - Modify: `src/routes/_authed.admin.inventory.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
  - Test: `src/features/inventory/__test__/list.test.tsx`, `src/features/inventory/__test__/filter.test.tsx`
- **Description**: Inventory management interface adhering strictly to canonical feature architecture (§4.11/4.12 spec):
  - **Flat Route Convention**: Thin route `src/routes/_authed.admin.inventory.tsx` with `validateSearch` bound to `src/features/inventory/schema.ts` and `useQuery` consuming `src/features/inventory/query.ts`.
  - **List View (`/admin/inventory`)**: High-density 40px single-line table rows (`h-10 py-0`), Geist Mono numbers for SKUs and stock counts, multi-location selector dropdown, low-stock warning indicators (amber badge), quick inline adjustment button opening `AdjustmentDialog`.
  - **Base UI 1.9.0 Items Prop**: Location filter dropdown configured with `items` prop (`Record<value, label>`) to eliminate `__all__` label glitch when closed.
- **Acceptance Criteria**:
  - Table respects 40px row height and design system tokens.
  - Multi-location dropdown and search query synchronize with URL parameters without full page reload.
  - Complete `en`/`vi` i18n key parity verified across all 6 inventory reasons.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-31)**:
  - PR #76 merged into `nightly/2026-10-31` as `9da21c4`: Canonical feature layout (`src/features/inventory/schema.ts`, `query.ts`, `index.tsx`, `list.tsx`, `filter.tsx`, `model.ts`), thin route `src/routes/_authed.admin.inventory.tsx`.
  - High-density 40px row table, low-stock amber warnings, stockStatus tabs, debounced search, location filter dropdown using Base UI 1.9.0 `items` prop.
  - Added boundary protection in `eslint.config.js` via PR #77 (`51b52ee`).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 38 files / 362 tests passed), `bun run ui:gate` (Exit 0, 28 files / 238 tests passed).

### [x] TASK-4.3: Stock Transfer Between Locations Dialog & Mutation [COMPLETED 2026-10-31]

- **Owner**: Frontend
- **Size**: M
- **Dependencies**: TASK-4.2
- **Files**:
  - Create: `src/features/inventory/components/adjustment-dialog.tsx`, `src/features/inventory/components/transfer-dialog.tsx`
  - Modify: `src/features/inventory/list.tsx`, `src/features/inventory/model.ts`, `src/routes/_authed.admin.inventory.tsx`
  - Test: `src/features/inventory/__test__/adjustment-dialog.test.tsx`, `src/features/inventory/__test__/transfer-dialog.test.tsx`, `src/features/inventory/__test__/model.test.ts`
- **Description**: Cross-location stock transfer and adjustment workflow modals:
  - **Adjustment Dialog**: Modal to adjust stock with real-time formula preview (`15 - 3 = 12`), validation blocking negative balances and zero delta, 4 manual adjustment reasons (`received`, `damaged`, `inventory_count`, `correction`).
  - **Transfer Dialog**: Modal selecting source location, destination location (differing from source), variant selector, transfer quantity input, and note textarea.
  - **Mutation & Error Handling**: Robust error handling mapping `INSUFFICIENT_STOCK` from `error.data.code` to Vietnamese explanation, keeping dialog open on rejection for user retry, and refreshing table in-place without page reload (`framenavigated +0`).
- **Acceptance Criteria**:
  - Form validation prevents selecting identical source and destination locations.
  - Submitting transfer updates both origin and destination balances atomically.
  - Rejected mutation displays user-friendly error message and leaves dialog open.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-31)**:
  - PR #78 merged into `nightly/2026-10-31` as `ff0fdef`: Added `components/adjustment-dialog.tsx` and `components/transfer-dialog.tsx`.
  - Adjustment dialog with real-time formula preview (`15 - 3 = 12`), validation blocking negative balances and zero delta, 4 manual adjustment reasons.
  - Mutation error handling: maps `INSUFFICIENT_STOCK` from `error.data.code` to Vietnamese explanation, prevents raw Postgres leaks, keeps dialog open on rejection for retry.
  - Cache invalidation via `inventoryListQueryKey` with in-place table refresh (`framenavigated +0`).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 40 files / 375 tests passed [+1 file / 4 tests skipped]), `bun run ui:gate` (Exit 0, 30 files / 251 tests passed [+1 file / 4 tests skipped]).

### [x] TASK-4.4: Inventory Unit Tests, Concurrency Verification & E2E Suite [COMPLETED 2026-10-31]

- **Owner**: QC
- **Size**: M
- **Dependencies**: TASK-4.3
- **Files**:
  - Create: `src/features/inventory/__test__/inventory-concurrency.test.ts`
- **Description**: Comprehensive quality assurance suite for Phase 4:
  - Parallel concurrency harness testing concurrent `inventory.adjustLevel` calls against live Postgres (without mocks) to prove zero lost updates under race conditions.
  - Counter-proof: verified removing `SELECT ... FOR UPDATE` causes lost updates (4/20).
  - Negative inventory boundary testing (`−999999` rejected without ledger write).
- **Acceptance Criteria**:
  - Concurrency harness passes 100% of parallel transaction batches without data corruption.
  - Full test suite passes under 30ms per test file.
- **Gate**: `bun run test src/features/inventory/ && bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-31)**:
  - PR #79 merged into `nightly/2026-10-31` as `330e9b9`: Created `src/features/inventory/__test__/inventory-concurrency.test.ts`.
  - Real Postgres testing: 20 concurrent `adjustLevel(+1)` calls successfully resolved to quantity 20 with 20 ledger rows and zero lost updates. Counter-proof: removing `.for("update")` caught lost updates (quantity 4 out of 20).
  - Transfers atomically verified with matched `reference_id` (−4/+4).
  - Negative balance attempt (`-999999`) rejected with `INSUFFICIENT_STOCK` without ledger write.
  - Gate: `bun run verify` (Exit 0, 38 files passed + 1 skipped / 362 passed + 4 skipped).

---

## Phase 5: Customers & Address Book Management

### [x] TASK-5.1: Customer Directory Database Schema, Partial Uniques & Directory Procedures [COMPLETED 2026-10-31]

- **Owner**: Backend
- **Size**: L
- **Dependencies**: Phase 1
- **Files**:
  - Modify: `src/db/schema.ts`, `src/orpc/router/index.ts`
  - Create: `drizzle/0007_youthful_tana_nile.sql`, `src/orpc/schema/customer.ts`, `src/orpc/router/customers.ts`, `src/orpc/__test__/customers.test.ts`, `src/test/customer-schema.test.ts`
- **Description**: Define tables: `customers`, `customer_addresses`, `customer_notes`. Implement directory procedures with partial unique indexes and RBAC guards:
  - **Database Schema & Constraints**:
    - `customers`: `id` (UUID PK defaultRandom()), `first_name` (text), `last_name` (text), `email` (text nullable), `phone` (text), `tags` (text[] default '{}'), timestamps `defaultNow()`. Partial unique index `customers_email_lower_unique` on `lower(email) WHERE email IS NOT NULL`.
    - `customer_addresses`: `id` (UUID PK defaultRandom()), `customer_id` (FK -> `customers.id` onDelete cascade), `address_line1` (text), `address_line2` (text), `city` (text), `postal_code` (text), `country` (text), `phone` (text), `is_default` (boolean default false), timestamps `defaultNow()`. Partial unique index `customer_addresses_customer_id_default_unique` on `customer_id WHERE is_default = true`.
    - `customer_notes`: `id` (UUID PK defaultRandom()), `customer_id` (FK -> `customers.id` onDelete cascade), `staff_id` (FK -> `user.id` onDelete set null), `note` (text not null), timestamps `defaultNow()`.
  - **Migration `0007_youthful_tana_nile.sql`**: Generated forward-only migration via `bun run db:generate`, keeping `0000` through `0006` byte-identical.
  - **Shared Tag Schema**: Reused `ProductTagsSchema` (trim, max 20 tags, length ≤ 64, case-insensitive dedupe).
  - **Procedures**:
    - `customers.list`: pagination (`page`, `limit`), search `q` on name, email, phone, tag filter. Returns `{ items: CustomerListItem[], total, page, limit }` with placeholder `totalOrders: 0` and `totalSpent: "0.00"` (pending Phase 7 Orders).
    - `customers.get`: returns customer detail, address book array, and notes timeline.
    - `customers.create`: creates customer and initial note in a single SQL transaction.
    - `customers.update`: updates profile and tags.
    - `customers.addAddress`: adds address (sets `is_default` with partial unique constraint).
    - `customers.addNote`: appends note to customer timeline with caller `staff_id`.
  - **RBAC & Error Mapping**:
    - Guarded via `requireCustomerDirectory` (Owner, Manager, Marketing permitted; Fulfillment strictly rejected with `FORBIDDEN` across all 6 procedures).
    - Maps PostgreSQL 23505 duplicate key error to typed `ORPCError("CONFLICT")` with `data: { field: "email" }`.
- **Acceptance Criteria**:
  - Email uniqueness enforced only on non-null values; customers without email permitted.
  - Address book permits exactly one default address per customer enforced by database partial index.
  - Fulfillment role rejected with `FORBIDDEN` across all 6 procedures.
  - Duplicate email throws typed `CONFLICT` identifying `email`.
- **Gate**: `bun run test src/orpc/__test__/customers.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-10-31)**:
  - PR #80 merged into `nightly/2026-10-31` as `66c2ffa`.
  - Migration generated as `drizzle/0007_youthful_tana_nile.sql` creating `customers`, `customer_addresses`, `customer_notes`.
  - Partial unique indexes: `customers_email_lower_unique` on `lower(email) WHERE email IS NOT NULL`, and `customer_addresses_customer_id_default_unique` on `customer_id WHERE is_default = true`.
  - Database hygiene: `email` is nullable, removed premature `total_orders`, `total_spent`, and inline `note` (timeline handled in `customer_notes` within same transaction).
  - Zod tags reuse: imported shared `ProductTagsSchema` (trim, max 20 tags, length ≤ 64, case-insensitive dedupe).
  - Procedures in `src/orpc/router/customers.ts`: `listCustomers`, `getCustomerDetail`, `createCustomer`, `updateCustomer`, `addCustomerAddress`, `addCustomerNote`.
  - RBAC: Guarded by `requireCustomerDirectory` (Owner, Manager, Marketing permitted; Fulfillment strictly rejected with `FORBIDDEN` across all 6 procedures, verified by automated test suite).
  - Conflict mapping: Postgres 23505 on email mapped to typed `ORPCError("CONFLICT")` with `data: { field: "email" }`.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 42 files passed + 1 skipped / 389 passed + 4 skipped), `bun run ui:gate` (Exit 0, 30 files passed + 1 skipped / 251 passed + 4 skipped).

### [x] TASK-5.2: Customer Directory, Detail Timeline & Customer Create UI [COMPLETED 2026-11-01]

- **Owner**: Frontend
- **Size**: L
- **Dependencies**: TASK-5.1
- **Files**:
  - Create: `src/features/customers/schema.ts`, `src/features/customers/query.ts`, `src/features/customers/index.tsx`, `src/features/customers/list.tsx`, `src/features/customers/filter.tsx`, `src/features/customers/detail.tsx`, `src/features/customers/new.tsx`, `src/features/customers/model.ts`, `src/features/customers/new-model.ts`, `src/features/customers/components/note-timeline.tsx`, `src/features/customers/components/address-dialog.tsx`, `src/features/customers/components/note-dialog.tsx`
  - Create / Modify Routes: `src/routes/_authed.admin.customers.tsx`, `src/routes/_authed.admin.customers.$customerId.tsx`, `src/routes/_authed.admin.customers.new.tsx`
  - Modify: `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
- **Description**: Customer management interface adhering strictly to canonical feature architecture and specs (§4.13/4.14):
  - **Flat Route Convention**: Thin routes `_authed.admin.customers.tsx`, `_authed.admin.customers.$customerId.tsx`, `_authed.admin.customers.new.tsx`.
  - **Directory List View (`/admin/customers`)**: High-density 40px single-line table rows (`h-10 py-0`), avatar initials 28px (`rounded-full`), monospace email and phone font, default address city resolution from single list query, tag badges (2 + `+N`), right-aligned Total Orders (0) and Total Spent (0 ₫) for MVP. Search params synchronization (`?q=&tag=&page=&pageSize=`) with `stripSearchParams` and default `pageSize = 50`.
  - **Detail & Timeline View (`/admin/customers/$customerId`)**: 2/3 main column (profile card, address book with default accent badge, vertical note timeline with staff names and timestamps) + 1/3 sidebar (order summary, customer join date). Single query optimization via `customers.get` returning addresses and notes together without N+1 requests.
  - **Customer Create (`/admin/customers/new`)**: Single-submit combined write form creating customer + optional initial address + initial note atomically within one SQL transaction.
  - **Row Action Menus**: Interactive row menu with quick note modal, address book management, and profile navigation.
- **Acceptance Criteria**:
  - Table strictly adheres to 40px row height and semantic design tokens without raw palette classes.
  - Detail screen executes exactly 1 network query for profile, addresses, and notes.
  - Address modal closes immediately upon successful mutation and resets form cleanly without duplicate submissions.
  - Role `fulfillment` hides directory creation and update buttons.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-01)**:
  - PR #83 (`0de0a5c`): Customer directory list screen (§4.13).
  - PR #85 (`8872cce`): Customer detail screen with address book and note timeline (§4.14).
  - PR #90 (`9d540e3`): Customer create screen (`/admin/customers/new`) and quick note row actions.
  - PR #91 (`14b1c4e`): Menu click handler and sign-out fixes.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0), `bun run ui:gate` (Exit 0).

### [x] TASK-5.3: Customer Module Unit Testing & E2E Suite [COMPLETED 2026-11-01]

- **Owner**: QC
- **Size**: M
- **Dependencies**: TASK-5.2
- **Files**:
  - Create: `e2e/customers.spec.ts`, `src/features/customers/__test__/list.test.tsx`, `src/features/customers/__test__/detail.test.tsx`, `src/features/customers/__test__/new.test.tsx`, `src/features/customers/__test__/note-timeline.test.tsx`, `src/features/customers/__test__/note-dialog.test.tsx`, `src/features/customers/__test__/schema.test.ts`, `src/features/customers/__test__/model.test.ts`, `src/features/customers/__test__/new-model.test.ts`, `src/features/customers/__test__/address-once.test.ts`
- **Description**: Comprehensive quality assurance and Playwright end-to-end suite for Phase 5:
  - **Unit Testing**: 8 unit test suites in `src/features/customers/__test__/` covering customer table rendering, debounce search, tag badges, single-query detail assembly, dirty form sticky footers, note submission, and URL schema coercion.
  - **PostgreSQL Database Verification**: `src/features/customers/__test__/address-once.test.ts` verifying atomic address default handling and duplicate prevention on live PostgreSQL.
  - **Playwright E2E Suite (`e2e/customers.spec.ts`)**: 11 scenarios verified against live database clone (directory list rows matching API, search and tag filtering, detail timeline note addition with `framenavigated +0`, single-submit customer+address+note creation, and row menu quick note addition).
- **Acceptance Criteria**:
  - 100% of customer feature tests pass without console warnings or race conditions.
  - E2E tests run against live database clone without mocks and verify database persistence.
- **Gate**: `bun run test src/features/customers/ && bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-01)**:
  - PR #89 (`8315173`): Added `e2e/customers.spec.ts` (11 passed on real database clone).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 51 passed + 3 skipped / 457 passed + 10 skipped), `bun run ui:gate` (Exit 0, 38 passed + 2 skipped / 301 passed + 6 skipped).

---

## Phase 6: Discounts & Vouchers Engine [IN PROGRESS]

### [x] TASK-6.1: Discount Database Schema, Migration 0008, Procedures & Validation Rules [COMPLETED 2026-11-01]

- **Owner**: Backend
- **Size**: L
- **Dependencies**: Phase 2, Phase 5
- **Files**:
  - Modify: `src/db/schema.ts`, `src/orpc/router/index.ts`
  - Create: `drizzle/0008_wandering_black_bolt.sql`, `src/orpc/schema/discount.ts`, `src/orpc/router/discounts.ts`, `src/orpc/__test__/discounts.test.ts`, `src/test/discount-schema.test.ts`
- **Description**: Define tables: `discounts` and `discount_usage_records`. Implement oRPC procedures for coupon management and validation:
  - **Database Schema & Constraints**:
    - `discounts`: `id` (UUID PK defaultRandom()), `title` (text not null), `code` (text not null; từ migration 0015: `code` nullable, hỗ trợ `is_automatic`), `type` (`percentage`, `fixed_amount`, `free_shipping` enum), `value` (numeric not null), `applies_to` (`all_products`, `specific_collections`, `specific_products` enum), `target_ids` (text[] default '{}'), `min_requirement_type` (`none`, `minimum_amount`, `minimum_quantity` enum), `min_requirement_value` (numeric), `usage_limit_total` (int), `usage_limit_per_customer` (int), `is_active` (boolean default true), `start_date` (timestamp), `end_date` (timestamp), timestamps `defaultNow()`. Case-insensitive unique index `discounts_code_lower_unique` on `lower(code)`.
    - `discount_usage_records`: `id` (UUID PK defaultRandom()), `discount_id` (FK -> `discounts.id` onDelete cascade), `order_id` (UUID), `customer_id` (UUID), `email` (text), `created_at` `defaultNow()`. Index on `discount_id`.
  - **Forward-Only Migration**: Generated `drizzle/0008_wandering_black_bolt.sql` keeping prior migrations 0000–0007 intact.
  - **Procedures**:
    - `discounts.list`: returns `{ items, total, page, limit, totalPages }` with `timesUsed` dynamically calculated via correlated subquery `WHERE discount_usage_records.discount_id = discounts.id`.
    - `discounts.get`: returns detailed voucher record with correlated `timesUsed`.
    - `discounts.create`: creates discount; duplicate code throws typed `409 CONFLICT` with `data: { field: "code" }` using `handleDiscountDbError`.
    - `discounts.update`: updates discount settings and active dates.
    - `discounts.delete`: deletes discount with cascading usage records.
    - `discounts.validateCouponCode`: evaluates coupon code validity against cart subtotal, current timestamp, total usage count, and customer usage count.
  - **Strict Validation & Timezone Contract**:
    - Store timezone normalization `Asia/Ho_Chi_Minh` (+07:00): date-only `startDate: YYYY-MM-DD` normalized to `00:00:00.000` (+07) / `endDate` normalized to `23:59:59.999` (+07). Refuses malformed date strings.
    - Exact error taxonomy: `VOUCHER_EXHAUSTED`, `MIN_SPEND_NOT_MET`, `CUSTOMER_USAGE_EXCEEDED`, `COUPON_DISABLED`, `COUPON_NOT_STARTED`, `COUPON_EXPIRED`, `COUPON_NOT_FOUND`.
    - Null usage limit (`usageLimitTotal = null`) correctly treated as infinite.
- **Acceptance Criteria**:
  - `timesUsed` counted directly via correlated subquery from `discount_usage_records`.
  - Duplicate code throws typed `CONFLICT` identifying `field: "code"`.
  - Date normalization strictly respects `Asia/Ho_Chi_Minh` boundaries.
  - Role `fulfillment` rejected with `FORBIDDEN` on discount directory.
- **Gate**: `bun run test src/orpc/__test__/discounts.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-01)**:
  - PR #87 merged into `dev` as `64752b6`: Schema, migration 0008 (`0008_wandering_black_bolt.sql`), router, validation engine. Verified by QC across 6/6 acceptance points on live PostgreSQL clone.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 53 passed + 3 skipped / 484 passed + 12 skipped), `bun run test:db` (12 passed on real DB).

### [x] TASK-6.2: Discount Management & Voucher Editor UI [COMPLETED 2026-11-01]

- **Owner**: Frontend
- **Size**: L
- **Dependencies**: TASK-6.1
- **Files**:
  - Create: `src/features/discounts/schema.ts`, `src/features/discounts/query.ts`, `src/features/discounts/index.tsx`, `src/features/discounts/list.tsx`, `src/features/discounts/filter.tsx`, `src/features/discounts/editor.tsx`, `src/features/discounts/editor-form.tsx`, `src/features/discounts/model.ts`, `src/features/discounts/editor-model.ts`
  - Create Routes: `src/routes/_authed.admin.discounts.tsx`, `src/routes/_authed.admin.discounts.new.tsx`, `src/routes/_authed.admin.discounts.$discountId.tsx`
  - Modify: `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
- **Description**: Discount catalog list and voucher editor interface (§4.15 / §4.6):
  - **Flat Route Convention**: Thin routes `_authed.admin.discounts.tsx`, `_authed.admin.discounts.new.tsx`, `_authed.admin.discounts.$discountId.tsx`.
  - **Catalog List View (`/admin/discounts`)**: 40px single-line table rows (`h-10 py-0`), monospace uppercase voucher code badge, derived status badge (`Active`, `Scheduled`, `Expired`, `Disabled`) computed via shared `discountStatusOf`, used count display `{timesUsed} / {usageLimit}` (`N / ∞` when unlimited), URL search params synchronization (`?q=&type=&status=&page=&pageSize=`).
  - **Voucher Editor (`/admin/discounts/new`, `/$discountId`)**: 2/3 main column + 1/3 sidebar layout, random uppercase alphanumeric code generator button, segmented discount type selector (`percentage`, `fixed_amount`, `free_shipping`), minimum requirements selector, usage limits inputs, real-time natural language prose summary preview card, sticky dirty state footer with navigation blocking.
  - **Draft Validation & Scope Controls**: Scope options (`specific_collections`, `specific_products`) disabled with tooltip explanation (pending Slice 3 target picker in PR #94) and rejected at draft level if `targetIds` is empty.
  - **Unit Testing**: 37 unit tests across list, editor-form, model, and editor-model.
- **Acceptance Criteria**:
  - Status badge computed dynamically from active dates via `discountStatusOf`, without storing static status column.
  - Form validation blocks draft when `appliesTo !== all_products` and `targetIds` is empty.
  - Two-step confirmation for voucher deletion.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-01)**:
  - PR #92 merged into `dev` as `00efbe9`: List §4.15 and Editor §4.6, 20 files, 37 new unit tests. Verified by QC on live PostgreSQL clone.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 59 passed + 3 skipped / 524 passed + 12 skipped), `bun run ui:gate` (Exit 0, 43 passed + 2 skipped / 339 passed + 6 skipped).

### [ ] TASK-6.3: Automatic Discount Engine (Deferred to TASK-6.5)

- **Owner**: Backend
- **Size**: M
- **Dependencies**: TASK-6.1
- **Files**:
  - Modify: `src/orpc/router/discounts.ts`
- **Description**: Automatic cart-level discount evaluation procedure evaluating active promotions without voucher codes. Deferred to be developed as dedicated debt close task `TASK-6.5`.
- **Acceptance Criteria**:
  - Applies best discount automatically without stacking conflicts.
- **Gate**: `bun run verify` (Exit code: 0).

### [x] TASK-6.4: Discount Engine Unit Tests & E2E Suite [COMPLETED 2026-11-01]

- **Owner**: QC
- **Size**: S
- **Dependencies**: TASK-6.2
- **Files**:
  - Create: `e2e/discounts.spec.ts`
  - Modify: `src/features/discounts/__test__/`
- **Description**: End-to-end and integration tests verifying voucher listing, status filter accuracy, date instant precision, and duplicate code collision rejection.
- **Acceptance Criteria**:
  - E2E tests verify derived status matching server state and instant accuracy across store timezone boundaries.
- **Gate**: `bun run test src/features/discounts/ && bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-01)**:
  - PR #92 (`00efbe9`): Complete unit test coverage (37 tests across 5 files).
  - PR #93 merged into `dev` as `a10178b`: Playwright E2E suite `e2e/discounts.spec.ts` (5 passed on live PostgreSQL clone after timestamptz migration 0009).
  - Gate: `bun run verify` (Exit 0), `bun run ui:gate` (Exit 0).

### [x] TASK-6.5: Automatic Cart Discount Engine & Promotion Evaluation Procedure (Debt Close) [COMPLETED 2026-11-05]

- **Owner**: Backend
- **Size**: M
- **Dependencies**: TASK-6.1, Phase 2, Phase 7
- **Files**:
  - Modify: `src/db/schema.ts`, `drizzle/0015_chubby_solo.sql`, `src/orpc/router/discounts.ts`, `src/orpc/router/index.ts`
  - Create: `src/orpc/router/automatic-discounts.ts`, `src/orpc/schema/automatic-discount.ts`
  - Tests: `src/orpc/__test__/automatic-discounts.test.ts`, `src/orpc/__test__/automatic-discounts.db.test.ts`
- **Description**: Implement automatic cart-level discount evaluation procedure (completing deferred TASK-6.3 requirement):
  - Database schema & migration `0015`:
    - Thêm cột `discounts.is_automatic boolean not null default false` (thống nhất tên cột `is_automatic`, đổi tên so với bản nháp `automatic`).
    - Chuyển `discounts.code` sang nullable.
    - Check constraint `discounts_code_xor_automatic`: `check ((is_automatic and code is null) or (not is_automatic and code is not null))`, đảm bảo voucher có mã và promotion tự động là hai loại loại trừ lẫn nhau (chặn triệt để ở DB bản ghi vừa tự động vừa có code).
  - Schema & Update Invariants:
    - `CreateDiscountInputSchema` / `UpdateDiscountInputSchema`: thêm `isAutomatic: z.boolean().default(false)`.
    - `discounts.create`: `is_automatic: true` thì `code` phải vắng/null (ném 422 `code_not_allowed`); `is_automatic: false` thì `code` bắt buộc (ném 422 `code_required`).
    - `discounts.update`: bọc trong transaction `SELECT ... FOR UPDATE` tính effective state sau khi merge (row hiện tại + patch); nếu vi phạm ném 422 `code_not_allowed` / `code_required` và rollback, không để nổ 500 từ check constraint.
  - `discounts.list` filtering:
    - Thêm điều kiện `eq(discounts.isAutomatic, false)` vào mảng `conditions` dùng chung cho cả câu đếm `total` và query `items`, đảm bảo danh sách voucher mặc định chỉ trả voucher có mã và không bị lệch phân trang.
  - Procedure `discounts.evaluateCartPromotions`:
    - Evaluates cart items against currently active automatic promotions (`is_automatic = true`, `is_active = true`).
    - Cửa sổ thời gian kiểm tra trực tiếp trong câu SQL `WHERE` so với `now()` của database (`starts_at <= now() and (ends_at is null or ends_at >= now())`), không so sánh bằng JS `new Date()` của process.
    - Tách biệt rạch ròi giữa điều kiện đủ và nền tính tiền giảm:
      - Điều kiện đủ (`minimum_amount`, `minimum_quantity`): kiểm tra trên toàn giỏ (`cartSubtotal`, `cartQuantity`).
      - Nền tính tiền giảm (`eligibleSubtotal`): strictly chỉ tính trên tổng các dòng hàng thoả mãn target (`applies_to = specific_products | specific_collections`).
    - Target matching: với `specific_collections`, thực hiện 1 batch query indexed `SELECT product_id, collection_id FROM collection_products WHERE product_id IN (...)` cho toàn bộ cart; so sánh mapping phía app (`target_ids` là `text[]`).
    - Quy tắc `shippingFee` (`z.number().min(0).optional()` không default):
      - Có `shippingFee = 0`: `free_shipping` đáng 0đ.
      - Có `shippingFee > 0`: `free_shipping` tham gia so sánh số với giá trị đúng bằng `shippingFee`.
      - Không có `shippingFee`: `free_shipping` không tham gia so sánh số; chỉ được chọn khi là deal hợp lệ duy nhất, trả về `kind: "free_shipping"`, `amount: 0`.
    - Best-deal single selection (no stacking): Chọn đúng một deal tốt nhất mang lại số tiền giảm cao nhất; nếu nhiều deal bằng nhau thì chọn theo deterministic tie-breaker `asc(created_at), asc(id)`. Không cộng dồn (stacking) nhiều discount.
    - Procedure chỉ tính toán và trả về kết quả (`discount`, `amount`, `kind`, `lineAllocations`), không tự ý cập nhật hay tạo đơn hàng (việc lưu đơn thuộc về `orders.create`).
- **Acceptance Criteria**:
  - Tự động tính toán số tiền giảm chính xác trên cart payload mà client không cần gửi mã voucher.
  - Ràng buộc DB `discounts_code_xor_automatic` chặn triệt để bản ghi vừa có `is_automatic = true` vừa có `code != null` (ném lỗi constraint từ PostgreSQL).
  - API `discounts.create` và `discounts.update` trả typed 422 (`code_not_allowed` / `code_required`) thay vì 500.
  - `discounts.list` chỉ trả voucher có mã, không chứa promotion tự động và `total` đếm đồng bộ.
  - Áp dụng best deal (không stacking): khi nhiều promotion cùng đủ điều kiện, chọn đúng deal có giá trị giảm lớn nhất; nếu bằng nhau thì chọn theo `created_at, id` xác định.
  - Nền tính giảm tính đúng theo tổng tiền các dòng hàng khớp target (`eligibleSubtotal`).
  - Xử lý chuẩn xác `free_shipping` theo cờ `shippingFee` (không tự bịa phí ship).
  - Không nới lỏng bất kỳ guard bảo mật nào của cart hiện có (`requireModule` giữ nguyên).
- **Gate**: `bun run test src/orpc/__test__/automatic-discounts.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-05)**:
  - PR #153 (`bb795dc`) merged into `dev` as `f0f30f0` (tree `361c278`).
  - Migration 0015 (`0015_chubby_solo.sql`): `is_automatic boolean not null default false`, `code text null`, and XOR check constraint `discounts_code_xor_automatic`.
  - Procedures: `discounts.evaluateCartPromotions` with best-single-deal engine, time window evaluated directly in SQL via `sql`now()``, target batch matching without N+1, strict `shippingFee` rule, and 422 mapping (`code_not_allowed`, `code_required`) under `SELECT ... FOR UPDATE` lock.
  - Tests: `src/orpc/__test__/automatic-discounts.test.ts` (14/14 passed) and `src/orpc/__test__/automatic-discounts.db.test.ts` (concurrency serialized lock verification, poison-pill XOR check, deterministic tie-breaking).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 96 passed + 12 skipped (108 files) / 947 passed + 72 skipped (1019 tests)), `bun run test:db` (Exit 0, 13 files / 78 passed).

---

## Phase 7: Orders & Fulfillment State Machine [COMPLETED 2026-11-02]

### [x] TASK-7.1: Order Management Database Schema, 3-Axis State Machine & Migration 0010 [COMPLETED 2026-11-01]

- **Owner**: Backend
- **Size**: L
- **Dependencies**: Phase 2, Phase 4, Phase 5, Phase 6
- **Files**:
  - Modify: `src/db/schema.ts`
  - Create: `drizzle/0010_heavy_lilandra.sql`, `src/test/orders-schema.test.ts`
- **Description**: Define tables: `orders`, `order_items`, `order_fulfillments`, `order_fulfillment_items`, `order_refunds`. Implement independent 3-axis state machine and database constraints:
  - **Independent State Axes**:
    1. `status` (Order Lifecycle): `'open'` | `'archived'` | `'cancelled'` (default `'open'`).
    2. `financial_status` (Payment): `'pending'` | `'paid'` | `'partially_refunded'` | `'refunded'` (default `'pending'`).
    3. `fulfillment_status` (Shipping): `'unfulfilled'` | `'partially_fulfilled'` | `'fulfilled'` (default `'unfulfilled'`).
  - **Database Tables & Invariants**:
    - `orders`: `id` (UUID PK defaultRandom()), `order_number` (text unique generated via sequence starting at `#1001` via `'#' || nextval('order_number_seq')`), `customer_id` (FK -> `customers.id`), `status`, `financial_status`, `fulfillment_status`, `currency` (default 'VND'), `subtotal_price`, `total_discounts`, `total_shipping`, `total_tax`, `total_price` (numeric(12,2) stored, not computed at read), `shipping_address` (jsonb), `billing_address` (jsonb), `note`, timestamps `defaultNow()`.
    - `order_items`: `id` (UUID PK), `order_id` (FK -> `orders.id` cascade), `variant_id` (FK -> `product_variants.id`), immutable snapshot columns: `product_title` (text not null), `variant_title` (text not null), `sku` (text not null), `unit_price` (numeric(12,2) not null); `quantity` (int not null with `check (quantity > 0)`), `fulfilled_quantity` (int not null default 0 with `check (fulfilled_quantity >= 0 and fulfilled_quantity <= quantity)`), `total_price` (numeric(12,2) not null).
    - `order_fulfillments`: `id` (UUID PK), `order_id` (FK -> `orders.id` cascade), `location_id` (FK -> `locations.id`), `tracking_number` (text), `carrier` (text), `status` (default 'fulfilled'), `created_at` `defaultNow()`.
    - `order_fulfillment_items`: `id` (UUID PK), `fulfillment_id` (FK -> `order_fulfillments.id` cascade), `order_item_id` (FK -> `order_items.id`), `quantity` (int not null with `check (quantity > 0)`).
    - `order_refunds`: `id` (UUID PK), `order_id` (FK -> `orders.id` cascade), `staff_id` (FK -> `user.id`), `amount` (numeric(12,2) not null with `check (amount > 0)`), `reason` (text), `restocked` (boolean default false), `created_at` `defaultNow()`.
  - **Forward-Only Migration**: Generated `drizzle/0010_heavy_lilandra.sql` maintaining full parity with migrations 0000–0009.
- **Acceptance Criteria**:
  - Schema snapshots product title, variant title, SKU, and unit price permanently on line items.
  - Check constraints ensure fulfilled quantities never exceed ordered quantities.
  - Order numbers format automatically starting at `#1001`.
- **Gate**: `bun run test src/test/orders-schema.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-01)**:
  - PR #98 merged into `dev` as `89e6a1c`: Database schema, migration 0010, sequences, snapshots, checks.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0).

### [x] TASK-7.2: Order Creation & Lifecycle State Machine Procedures [COMPLETED 2026-11-01]

- **Owner**: Backend
- **Size**: L
- **Dependencies**: TASK-7.1
- **Files**:
  - Create: `src/orpc/router/orders.ts`, `src/orpc/schema/order.ts`, `src/orpc/__test__/orders.test.ts`, `src/orpc/__test__/orders-item-count.db.test.ts`
  - Modify: `src/orpc/router/index.ts`
- **Description**: Implement oRPC procedures covering full order lifecycle and state transitions:
  - **Exported Procedures**: `orders.list`, `orders.get`, `orders.create`, `orders.markPaid`, `orders.fulfill`, `orders.cancel`, `orders.refund`, `orders.archive`.
  - **State Transition Matrix**:
    - `markPaid`: requires `status === 'open'` and `financial_status === 'pending'`.
    - `fulfill`: requires `status === 'open'` and remaining unfulfilled quantity > 0. Transitions to `partially_fulfilled` or `fulfilled`. Deducts inventory from `inventory_levels` atomically with ledger log (`reason = 'fulfillment'`).
    - `cancel`: requires `status === 'open'` and `fulfillment_status === 'unfulfilled'`. If order has been paid or partially refunded, `refundRemaining = true` is mandatory to compute and persist remaining refund atomically before cancellation.
    - `refund`: requires `financial_status` in `['paid', 'partially_refunded']`. Enforces `sum(refunds) <= total_price` with row-level locks (`SELECT ... FOR UPDATE`). Restocks inventory when `restockInventory = true` (`reason = 'received'`).
    - `archive`: requires `status === 'open'` and order must be completed (`financial_status` in `['paid', 'refunded']` and `fulfillment_status` in `['fulfilled']` or `status === 'cancelled'`).
  - **Error Taxonomy**:
    - `INVALID_STATE_TRANSITION` (400) with detailed `{ from, to, reason }`.
    - `INSUFFICIENT_STOCK` (400) with `{ locationId, available, requested }`.
    - `UNPROCESSABLE_CONTENT` (HTTP 422) for invalid inputs (e.g. unverified discount code).
    - `FORBIDDEN` (403) rejecting role `fulfillment` from calling `cancel`, `refund`, or `archive`.
- **Acceptance Criteria**:
  - State machine transitions enforce 3-axis constraints strictly.
  - Cancellation atomically executes remaining refund when order was paid.
  - High concurrency race conditions cannot over-refund beyond total price.
- **Gate**: `bun run test src/orpc/__test__/orders.test.ts && bun run test:db && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-01)**:
  - PR #101 merged into `dev` as `4d30625`: Procedures `orders.list`, `orders.get`, `orders.create`, `orders.markPaid` (TASK-7.2 PR A).
  - PR #104 merged into `dev` as `c1a4a31`: Procedures `orders.fulfill`, `orders.cancel`, `orders.refund`, `orders.archive` with concurrency row locks (TASK-7.2 PR B).
  - PR #105 merged into `dev` as `5fe6463`: HTTP 422 `UNPROCESSABLE_CONTENT` standardization.
  - PR #110 merged into `dev` as `16cb995`: Server-side restock ceiling validation (enforces restock quantity <= fulfilledQuantity per line item and once-only restock per order, throwing 422 UNPROCESSABLE_CONTENT without inventory side-effects).
  - Concurrency harness on live PostgreSQL: 10 parallel refund transactions strictly capped at total price without over-refund.
  - Gate: `bun run verify` (Exit 0), `bun run test:db` (29 passed).

### [x] TASK-7.3: Order Fulfillment & Shipment Tracking Procedures (Manual Carrier MVP) [COMPLETED 2026-11-01]

- **Owner**: Backend
- **Size**: M
- **Dependencies**: TASK-7.2
- **Files**:
  - Modify: `src/orpc/router/orders.ts`
- **Description**: Implement `fulfillOrder`, `cancelOrder`, `refundOrder`, `archiveOrder` with inventory deduction, tracking number/carrier persistence, atomic cancellation refunds, and concurrency row locks. (Directory list & detail read-only UI delivered under PR #102 in TASK-7.4 UI stream).
- **Acceptance Criteria**:
  - Deducts on-hand inventory from the fulfillment location atomically.
  - If target location lacks sufficient inventory, rejects with error code `INSUFFICIENT_STOCK`.
  - Manual carrier name and tracking code stored with fulfillment record.
  - Automatically transitions order to `partially_fulfilled` or `fulfilled` once all item quantities match.
- **Gate**: `bun run verify && bun run test:db` (Exit code: 0).
- **Verification Evidence (2026-11-01)**:
  - PR #104 merged into `dev` as `c1a4a31`: Procedures fulfill, cancel, refund, archive with concurrency locks.
  - PR #110 merged into `dev` as `16cb995`: Server-side restock ceiling validation.
  - Gate: `bun run verify` (Exit 0), `bun run test:db` (29 passed).

### [x] TASK-7.4: Order Management UI (List, Detail & Fulfillment Wizard) [COMPLETED 2026-11-02]

- **Owner**: Frontend
- **Size**: L
- **Dependencies**: TASK-7.3
- **Files**:
  - Create: `src/features/orders/schema.ts`, `src/features/orders/query.ts`, `src/features/orders/index.tsx`, `src/features/orders/list.tsx`, `src/features/orders/filter.tsx`, `src/features/orders/detail.tsx`, `src/features/orders/model.ts`, `src/features/orders/components/fulfill-dialog.tsx`, `src/features/orders/components/cancel-dialog.tsx`, `src/features/orders/components/refund-dialog.tsx`, `src/features/orders/components/archive-dialog.tsx`
  - Create Routes: `src/routes/_authed.admin.orders.tsx`, `src/routes/_authed.admin.orders.$orderId.tsx`
  - Modify: `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
- **Description**: Orders directory list, detailed order view, shipments ledger, and lifecycle action dialogs:
  - PR #102 (`6733e42`): Orders directory list §4.16 with 40px rows, 3 status badge pills, customer summary, right-aligned formatted total price, and read-only order detail §4.5 with 1 network query.
  - PR #106 (`f338f46`): Shipments block and 2-step Fulfill Dialog (location select, carrier, tracking, quantity capped, impact confirmation).
  - PR #108 (`8f7eb03`): 2-step Cancel, Refund, and Archive dialogs (server-derived remaining refundable amount, restock checkbox for fulfilled items, mandatory `refundRemaining` on paid cancellation, `canManageOrders` RBAC gate).
- **Acceptance Criteria**:
  - Table respects 40px row height and semantic design tokens.
  - Fulfill dialog prevents selecting inactive locations or exceeding remaining unfulfilled items.
  - Shipments ledger displays carrier, tracking, and item details clearly.
  - Cancel dialog mandates atomic refund when order has financial balance.
  - Refund dialog caps refund amount to remaining refundable balance.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-02)**:
  - PR #102 (`6733e42`), PR #106 (`f338f46`), PR #108 (`8f7eb03`) merged into `dev`.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 70 passed + 5 skipped / 643 passed + 29 skipped), `bun run ui:gate` (Exit 0, 52 passed + 2 skipped / 421 passed + 6 skipped).

### [x] TASK-7.5: Order Lifecycle Unit, Integration & Playwright E2E Suite [COMPLETED 2026-11-02]

- **Owner**: QC
- **Size**: M
- **Dependencies**: TASK-7.4
- **Files**:
  - Create: `e2e/orders.spec.ts`, `src/orpc/__test__/orders-item-count.db.test.ts`
  - Modify: `src/features/orders/__test__/`
- **Description**: Comprehensive quality assurance and Playwright E2E testing for Phase 7:
  - **Database Integration Suite (`test:db`)**: 29 integration tests running on live PostgreSQL testing atomic order creation, fulfillment ledger decrease, refund caps under 10 parallel requests, and cancel atomic refund requirement.
  - **Playwright E2E Suite (`e2e/orders.spec.ts`)**: 8 end-to-end scenarios verified on live PostgreSQL clone:
    1. Order directory table rendering and row count verification.
    2. 3-axis filter synchronization across URL search params.
    3. Order detail view rendering snapshots, addresses, and payment summary.
    4. Two-step fulfill dialog execution updating inventory balances and shipments ledger without page refresh.
    5. Order cancellation enforcing atomic remaining refund.
    6. Partial fulfillment leaving remaining unfulfilled balance intact.
    7. Order archiving transition verification.
    8. Order cancellation of a paid order via Cancel Dialog verifying automatic remaining refund and dual status transition (`cancelled` + `refunded`).
- **Acceptance Criteria**:
  - 100% of integration and E2E scenarios pass against live database without mocks.
  - Inventory reductions and ledger adjustments match mathematical physical movements.
- **Gate**: `bun run test:db && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-02)**:
  - PR #103 (`4d96867`), PR #109 (`34cfa13`), PR #110 (`16cb995`) merged into `dev`: 8/8 Playwright E2E scenarios passed on live PostgreSQL clone.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 70 passed + 5 skipped / 643 passed + 29 skipped), `bun run ui:gate` (Exit 0, 52 passed + 2 skipped / 421 passed + 6 skipped), `bun run test:db` (29 passed).

---

## Phase 8: Shipping Zones, Regional Tax & Payment Gateways Configuration [COMPLETED 2026-11-02]

### [x] TASK-8.1: Shipping & Regional Tax Database Schema & Calculation Engine [COMPLETED 2026-11-02]

- **Owner**: Backend
- **Size**: L
- **Dependencies**: Phase 1, Phase 7
- **Files**:
  - Create: `drizzle/0011_brief_sinister_six.sql`, `src/orpc/router/shipping.ts`, `src/orpc/router/tax.ts`, `src/orpc/router/payments.ts`, `src/orpc/schema/shipping.ts`, `src/orpc/schema/tax.ts`, `src/orpc/schema/payment.ts`
  - Modify: `src/db/schema.ts`, `src/orpc/router/index.ts`, `src/orpc/router/orders.ts`, `src/orpc/schema/order.ts`
  - Tests: `src/orpc/__test__/shipping-tax-procedures.test.ts`, `src/orpc/__test__/shipping-calculation.test.ts`, `src/orpc/__test__/shipping-tax.db.test.ts`, `src/orpc/__test__/tax-calculation.test.ts`, `src/orpc/__test__/payment-procedures.test.ts`, `src/orpc/__test__/orders-shipping-tax.test.ts`
- **Description**: Schema definitions, Drizzle migration `drizzle/0011_brief_sinister_six.sql`, oRPC procedures, and automatic fee calculation engine:
  - PR #115 (`8252634`): Tables `shipping_zones`, `shipping_rates`, `tax_rates`, `payment_methods`. Check constraints enforcing `price >= 0`, `min_value >= 0`, `max_value >= min_value`, flat rate threshold ban, and tax rate range `[0.0000, 1.0000]`. oRPC CRUD procedures for zones, rates, tax, and payments. Secret stripping in `payments.getConfig/updateMethod` via serialized JSON inspection.
  - PR #117 (`838dedc`): Connected automatic shipping and regional tax calculation directly into `orders.create`:
    - Shipping engine (`shipping.calculateFee`): prioritizes narrow band over wide band, applies deterministic tie-break (`price ASC, min_value DESC`, timestamp ASC), typed 422 errors (`no_rate`, `missing_weight` when variant weight is NULL).
    - Regional tax engine (`tax.calculateTax`): computes inclusive tax (`subtotal - subtotal / (1 + rate)`) and exclusive tax (`subtotal * rate`), with province fallback to national rate.
    - Security & Data Integrity: `orders.create` strictly ignores client-supplied shipping/tax fees and computes verified totals server-side.
- **Acceptance Criteria**:
  - Drizzle migration 0011 executes cleanly with valid check constraints.
  - Shipping rate selection matches specifications with zero ambiguity under overlapping tiers.
  - Tax calculation handles both inclusive and exclusive rates with mathematical precision.
  - `orders.create` ignores client-submitted price fields and rejects missing rates with typed 422.
- **Gate**: `bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-02)**:
  - PR #115 (`8252634`) and PR #117 (`838dedc`) merged into `dev`.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 75 passed + 7 skipped (82 files) / 679 passed + 34 skipped), `bun run test:db` (34 passed (7 test files)). QC PASS: 11/11 test cases passed on live PostgreSQL clone.

### [x] TASK-8.2: Payment Gateway Configurations & Zero-Trust VNPay IPN Verification [COMPLETED 2026-11-02]

- **Owner**: Backend & QC
- **Size**: M
- **Dependencies**: Phase 1, Phase 7
- **Files**:
  - Create: `src/routes/api.payments.vnpay.ipn.ts`, `src/lib/vnpay-ipn.ts`, `src/lib/__test__/vnpay-ipn.test.ts`
  - Modify: `src/routeTree.gen.ts`
- **Description**: Robust VNPay IPN webhook endpoint with zero-trust cryptographic verification, single-pass decode, and idempotent state machine transitions:
  - PR #118 (`150710c`):
    - Zero-Trust Cryptographic Verification: HMAC-SHA512 computed strictly over raw query string (stripped hash params, alphabetically sorted keys, unmodified raw values) using `crypto.timingSafeEqual`. Signature fallback decoding completely removed to prevent query tampering.
    - Single-Pass URI Decode: `vnp_TxnRef` decoded exactly once via `decodeURIComponent` wrapped in `try/catch` to map `#1001` order format in database; double-decode vulnerability prevented.
    - Concurrency & Idempotency: `SELECT ... FOR UPDATE` row lock on orders table. Repeated IPN calls return `02` (`Order already confirmed`) without modifying order timestamps or status. Parallel IPN requests serialize safely.
    - Amount & Merchant Verification: strict comparison `round(total_price * 100) == vnp_Amount`; missing or mismatched `vnp_TmnCode` returns `04`; unconfigured server environment returns `99` (`Merchant configuration error`).
    - Standard Response Contract: Always returns HTTP 200 with JSON payload `{ RspCode, Message }`. Transitions order to `paid` only on valid signature and `vnp_ResponseCode === "00"` (and `vnp_TransactionStatus === "00"`).
- **Acceptance Criteria**:
  - HMAC-SHA512 signature verified on raw params; secret keys never leaked in logs or error responses.
  - IPN endpoint returns HTTP 200 across all error conditions (`00`, `01`, `02`, `04`, `97`, `99`).
  - Concurrent and duplicate IPNs execute idempotently under database row locks.
- **Gate**: `bun run test src/lib/__test__/vnpay-ipn.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-02)**:
  - PR #118 (`150710c`) merged into `dev`.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 80 passed + 7 skipped (87 files) / 727 passed + 34 skipped), `bun run ui:gate` (Exit 0, 56 passed + 2 skipped (58 files) / 452 passed + 6 skipped).
  - QC PASS: 17/17 VNPay IPN test cases passed (including C1, C2, C9 concurrent, C11 fallback removal, C12 TxnRef decode, X1a/X1b merchant code verification).

### [x] TASK-8.3: Shipping, Tax & Payment Settings UI [COMPLETED 2026-11-02]

- **Owner**: Frontend
- **Size**: L
- **Dependencies**: TASK-8.1, TASK-8.2
- **Files**:
  - Create: `src/features/settings/components/shipping-zones.tsx`, `src/features/settings/components/tax-rules.tsx`, `src/features/settings/components/payment-providers.tsx`, `src/features/settings/model.ts`, `src/features/settings/query.ts`, `src/features/settings/schema.ts`
  - Modify: `src/features/settings/index.tsx`, `src/routes/_authed.admin.settings.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
  - Tests: `src/features/settings/__test__/shipping-zones.test.tsx`, `src/features/settings/__test__/tax-rules.test.tsx`, `src/features/settings/__test__/payment-providers.test.tsx`, `src/features/settings/__test__/settings-model.test.ts`, `src/features/settings/__test__/settings.test.tsx`
- **Description**: Comprehensive Settings management interface for logistics, regional tax brackets, and payment providers conforming to Design Spec §4.17:
  - PR #116 (`3bae8a2`):
    - URL-Driven Settings Navigation: Tabs synced with URL search param `?tab=shipping|tax|payments`, with automatic filter-out of placeholder tabs to prevent duplicate rendering.
    - Shipping Zones & Rates: In-place editing of zones and rate tiers. Dynamic threshold inputs (hidden for `flat`, visible for `price_based` / `weight_based`). Inline validation prevents `max < min` before form submission.
    - Regional Tax Rules: Inline tax rate table with 2-decimal percentage validation (`8.33%` stored as `0.0833`, rejecting 3rd decimal at input). `is_inclusive` row toggle; `is_compound` preserved on save.
    - Payment Providers: Cards for COD, Bank Transfer/VietQR, and VNPay with enable switches. Read-only IPN path displayed as `/api/payments/vnpay/ipn`. Form inputs strictly mask secret keys; zero secrets returned or submitted from frontend.
    - RBAC & Permissions: Fulfillment role restricted with 403 on tax/shipping mutations.
- **Acceptance Criteria**:
  - Threshold fields dynamically toggle based on selected rate type.
  - Invalid rate tiers (`max < min`) and invalid tax precision (>2 decimals) disable Save button with localized error feedback.
  - Payment configuration cards render without exposing cryptographic secrets.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-02)**:
  - PR #116 (`3bae8a2`) merged into `dev`.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 79 passed + 7 skipped (86 files) / 710 passed + 34 skipped), `bun run ui:gate` (Exit 0, 56 passed + 2 skipped (58 files) / 452 passed + 6 skipped).
  - QC PASS: 4/4 behavioral checks verified (flat threshold toggle, max < min validation, tax 2-decimal precision, zero secret exposure).

---

## Phase 9: Marketing Campaigns & Promotional Banners

> **Phase Prerequisite & Strict Dependency**: Depends strictly on PR #129 (`fix/product-variant-reconcile`) and `TASK-2.6` (`fix/product-create-initial-stock`) being merged into `dev`. No developer starts code on Phase 9 until both prerequisites are merged.

### [x] TASK-9.1: Campaign & Banner Database Schema & Drizzle Migration [COMPLETED 2026-11-04]

- **Owner**: Backend
- **Size**: S
- **Dependencies**: PR #129 hotfix and TASK-2.6 merged into `dev`
- **Files**:
  - Modify: `src/db/schema.ts`, `src/orpc/schema/campaign.ts`, `src/orpc/schema.ts`
  - Create: `drizzle/0013_milky_living_tribunal.sql`, `src/test/campaign-schema.test.ts`
- **Description**: Define database schema and generate migration for campaigns and promotional banners:
  - Table `campaigns` (11 columns, single-store merchant invariant, zero `store_id` references):
    - `id`: uuid primaryKey defaultRandom
    - `title`: text not null
    - `description`: text nullable
    - `status`: pgEnum `campaign_status` (`'draft'`, `'scheduled'`, `'active'`, `'ended'`) default `'draft'` not null
    - `starts_at`: timestamptz not null
    - `ends_at`: timestamptz nullable
    - `budget`: numeric(12, 2) nullable with check constraint `budget is null or budget >= 0`
    - `utm_source`: text not null default `'shop_admin'`
    - `utm_campaign`: text nullable
    - `created_at`, `updated_at`: timestamptz default now not null
    - Check constraint: `ends_at is null or ends_at >= starts_at`
  - Table `campaign_banners` (13 columns):
    - `id`: uuid primaryKey defaultRandom
    - `campaign_id`: uuid references `campaigns.id` on delete set null nullable
    - `title`: text not null
    - `desktop_image_url`: text not null
    - `mobile_image_url`: text nullable
    - `target_url`: text not null
    - `placement`: pgEnum `banner_placement` (`'home_hero'`, `'category_top'`, `'cart_drawer'`) not null
    - `position`: integer not null default 0
    - `is_active`: boolean not null default true
    - `starts_at`: timestamptz nullable
    - `ends_at`: timestamptz nullable
    - `created_at`, `updated_at`: timestamptz default now not null
    - Check constraints: `ends_at is null or starts_at is null or ends_at >= starts_at`, `position >= 0`
  - Contract Zod schemas (`src/orpc/schema/campaign.ts`):
    - Output schemas (`CampaignListItemSchema`, etc.) omit `.default()` on `attributedOrders: z.number()` and `revenueGenerated: z.string()` to fail closed if omitted by procedures.
    - Output date fields standardized to `z.string()` matching catalog/collection schemas; input dates use `z.coerce.date()`.
  - Relations & indexes: indexes on `campaign_banners.campaign_id`, `campaign_banners.placement`, `campaigns.status`, `campaigns.starts_at`.
- **Acceptance Criteria**:
  - `bun run db:generate` produces clean migration `drizzle/0013_milky_living_tribunal.sql` with zero drift.
  - Schema check constraints enforce positive budget, non-negative position, and valid start/end bounds.
  - Foreign key constraint `campaign_banners.campaign_id` enforces `confdeltype = 'n'` (`SET NULL`).
- **Gate**: `bun run test src/test/campaign-schema.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-04)**:
  - PR #134 (`debf258`) merged into `dev` as `f0b803c`.
  - Migration 0013 verified on both paths: fresh DB (35 tables) and upgrade from 0012 to 35 tables.
  - Behavioral check: deleting a campaign with 2 banners leaves both banners intact with `campaign_id = null`, fully editable and deletable.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 86 passed + 10 skipped (96 files) / 796 passed + 53 skipped), `bun run ui:gate` (Exit 0, 56 passed + 2 skipped (58 files) / 467 passed + 6 skipped), `test:db` (Exit 0, 10 files / 53 passed).

### [x] TASK-9.1b: Order Campaign Attribution Columns & Migration 0014 [COMPLETED 2026-11-04]

- **Owner**: Backend
- **Size**: S
- **Dependencies**: TASK-9.1
- **Files**:
  - Modify: `src/db/schema.ts`
  - Create: `drizzle/0014_sleepy_surge.sql`, `src/orpc/__test__/campaign-schema.db.test.ts`
  - Delete: `src/test/campaign-schema.test.ts`
- **Description**: Add campaign attribution columns to `orders` table and relocate constraint test to DB test suite:
  - Add `orders.utm_campaign text null` + index (captures UTM campaign snapshot upon order placement).
  - Add `orders.campaign_id uuid null references campaigns(id) on delete set null` + index (relational attribution anchor for revenue and order metrics).
  - Both columns strictly nullable to ensure zero regressions or state changes on existing orders or order item flows.
  - Relocate `src/test/campaign-schema.test.ts` to `src/orpc/__test__/campaign-schema.db.test.ts` so `confdeltype = 'n'` constraint checks run inside the sequential `test:db` harness.
- **Acceptance Criteria**:
  - `bun run db:generate` produces clean forward-only migration `0014_sleepy_surge.sql` without schema drift.
  - Migration verified on both paths: fresh DB and upgrade from 0013 (orders table acquires 2 new nullable columns and indexes).
  - Deleting campaign cascades `orders.campaign_id = null` via `on delete set null`.
  - All existing orders tests (`orders-schema.db.test.ts`, unit tests, Playwright E2E — ghi chú: đây là trạng thái lịch sử tại thời điểm hoàn thành task; bộ kịch bản E2E toàn dự án đã được bàn giao cho user tự chạy riêng theo `TASK-9.5` nên không còn là phạm vi nghiệm thu của team) remain 100% green.
- **Gate**: `bun run test:db && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-04)**:
  - PR #137 (`417ab4c`) merged into `dev` as `8c72b38`.
  - Migration 0014 verified on fresh DB (35 tables) and upgrade from 0013 (`orders` table expands from 24 to 26 columns, `orders_campaign_id_campaigns_id_fk` verified `confdeltype = 'n'`).
  - Constraint tests in `src/orpc/__test__/campaign-schema.db.test.ts` pass 8/8 in `test:db`.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 86 passed + 10 skipped (96 files) / 797 passed + 55 skipped), `bun run ui:gate` (Exit 0, 56 passed + 2 skipped (58 files) / 467 passed + 6 skipped), `bun run test:db` (Exit 0, 11 files / 61 passed).

### [x] TASK-9.2: Campaign & Banner oRPC Router & Attribution Procedures [COMPLETED 2026-11-04]

- **Owner**: Backend & Frontend
- **Size**: M
- **Dependencies**: TASK-9.1b
- **Files**:
  - Create: `src/orpc/router/campaigns.ts`, `src/features/campaigns/query.ts`
  - Modify: `src/orpc/router/index.ts`, `src/orpc/schema.ts`, `src/routes/_authed.admin.campaigns.tsx`, `src/features/campaigns/index.tsx`, `src/features/campaigns/banners.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
  - Tests: `src/orpc/__test__/campaigns.test.ts`, `src/orpc/__test__/campaigns.db.test.ts`, `src/features/campaigns/__test__/query.test.ts`
- **Description**: Implement oRPC CRUD procedures for campaigns, banners, and marketing attribution:
  - Zod schemas in `src/orpc/schema/campaign.ts`: `CreateCampaignInputSchema`, `UpdateCampaignInputSchema`, `ListCampaignsInputSchema`, `CreateBannerInputSchema`, `UpdateBannerInputSchema`, `ReorderBannersInputSchema`.
  - Procedures:
    - `campaigns.list`: paginated list supporting search `q` (title/utm_campaign), status filter (`all`, `draft`, `scheduled`, `active`, `ended`), and sorting (`sortBy` receives `created_at`, `title`, `starts_at`, `budget`, `attributed_orders`, `revenue_generated`).
    - Attribution calculation: single-pass SQL aggregate query with subquery pre-aggregated by `campaign_id` (`LEFT JOIN orders ON orders.campaign_id = campaigns.id AND orders.status <> 'cancelled' GROUP BY orders.campaign_id`), completely eliminating N+1 and fan-out:
      - `attributedOrders = COUNT(orders.id)` and `revenueGenerated = round(COALESCE(SUM(orders.totalPrice), 0.00), 2)::text` using identical predicate.
      - Đơn `archived` và `pending` vẫn được tính vào attributed order value (tính cả thuế và cước vận chuyển); chỉ loại bỏ `cancelled`.
      - MVP cố ý không trừ refund; dữ liệu `order_refunds.amount` (cấp đơn) đã sẵn sàng để tính số ròng sau này nếu cần, không phải do thiếu schema.
      - Doanh thu được sort theo biểu thức số `round(COALESCE(SUM(total_price), 0), 2)`; giá trị 0 là giá trị thật của campaign chưa có đơn nên lên đầu khi `asc`.
      - Thêm tie-breaker `asc(campaigns.id)` bảo đảm thứ tự phân trang ổn định giữa các lần gọi.
      - Phân trang `total` tính độc lập trên bảng `campaigns` (`COUNT(*) FROM campaigns WHERE <filters>`).
    - `campaigns.get`: returns campaign detail with linked banners.
    - `campaigns.create`: creates campaign with budget and date validations.
    - `campaigns.update`: updates campaign fields with date bounds check. Guard: `utm_campaign` bị khoá (ném typed 409 `CONFLICT` `{ field: "utm_campaign", reason: "utm_campaign_locked" }`) chỉ khi campaign có ít nhất 1 đơn không cancelled; campaign có 0 đơn hoặc chỉ có đơn huỷ vẫn được sửa `utm_campaign`.
    - `campaigns.delete`: deletes campaign, setting `campaign_id = null` on linked banners (orphaned banners remain visible and manageable in tab Banners under a dedicated "chưa gắn campaign" group).
    - `campaigns.listBanners`: returns banners filtered by `placement` (`home_hero`, `category_top`, `cart_drawer`) and `isActive`.
    - `campaigns.createBanner`: creates banner with placement, position, and optional campaign link.
    - `campaigns.updateBanner`: updates banner properties, position, and active status.
    - `campaigns.deleteBanner`: deletes banner record.
    - `campaigns.reorderBanners`: atomic batch reordering updating `position` integers across array of banner IDs.
    - Frontend wiring: `src/features/campaigns/query.ts` provides single source for `queryOptions` (`campaignsListQueryOptions`, `campaignBannersQueryOptions`); route consumes both cleanly.
  - RBAC: Allowed for `owner`, `manager`, `marketing`. Blocked with 403 `FORBIDDEN` for `fulfillment`.
- **Acceptance Criteria**:
  - Date validation rejects `endsAt < startsAt` with typed 422 `UNPROCESSABLE_CONTENT`.
  - Single-pass SQL aggregate computes attribution without N+1 queries (constant query count).
  - Attempting to change `utm_campaign` on campaign with non-cancelled orders throws typed 409 `utm_campaign_locked`.
  - Deleting campaign preserves linked banners with `campaign_id = null`.
  - Reordering executes atomically in transaction.
  - Role check rejects fulfillment staff with 403.
- **Gate**: `bun run test src/orpc/__test__/campaigns.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-04)**:
  - PR #138 (`b62a567`) merged into `dev` as `4c97943`. PR #139 (`267ab33`) merged into `dev` as `8b3a77b`.
  - QC verified 23/23 behavioral checks on real PostgreSQL clone (attribution counting, revenue summing, 0/"0.00" defaults, numeric sorting, fan-out invariance across 3 banners, 409 utm lock, 404/422/403 guards).
  - N+1 query count verified constant (N=6 queries across 20 and 40 campaigns).
  - 4-way mutation proofs pass (overflow prevention via round(), numeric sorting, tie-breaker, utm lock predicate).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 91 passed + 11 skipped (102 files) / 850 passed + 64 skipped), `bun run ui:gate` (Exit 0, 60 passed + 2 skipped (62 files) / 494 passed + 6 skipped), `bun run test:db` (Exit 0, 12 files / 70 passed).

### [x] TASK-9.3: Campaign Directory, Filtering & Promotional Banner Management UI [COMPLETED 2026-11-04]

- **Owner**: Frontend
- **Size**: M
- **Dependencies**: TASK-9.2
- **Files**:
  - Modify: `src/features/campaigns/banners.tsx`, `src/features/campaigns/filter.tsx`, `src/features/campaigns/index.tsx`, `src/features/campaigns/list.tsx`, `src/features/campaigns/model.ts`, `src/features/campaigns/query.ts`, `src/features/campaigns/schema.ts`, `src/routes/_authed.admin.campaigns.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
  - Tests: `src/features/campaigns/__test__/banners.test.tsx`, `src/features/campaigns/__test__/filter.test.tsx`, `src/features/campaigns/__test__/list.test.tsx`, `src/features/campaigns/__test__/query.test.ts`
- **Description**: Build tabbed marketing directory interface according to Design Spec Screen 7 (§4.7):
  - URL-driven navigation via search param: `?tab=campaigns|banners`.
  - Route query optimization: áp dụng cờ `enabled` theo tab hoạt động (`enabled: tab === 'banners'`) để ngăn chặn việc tải dữ liệu banner thừa khi người dùng đang ở tab Campaigns.
  - Query layer architecture: tuân thủ `docs/feature-structure.md:18`, `src/features/campaigns/query.ts` là nguồn duy nhất cho cả `queryOptions` và `mutationOptions` factories (`deleteCampaignMutationOptions`, `deleteBannerMutationOptions`, `reorderBannersMutationOptions`, `invalidateCampaigns`, `invalidateBanners`), hoàn toàn không gọi trực tiếp `orpc.*` trong route hoặc view components.
  - Campaigns View:
    - 40px standard table rows (`h-10 py-0`).
    - Columns: Title & UTM (`utm_campaign`), Status badge (`Draft`: muted, `Scheduled`: amber, `Active`: emerald, `Ended`: neutral raised), Date Window (`starts_at` - `ends_at`), Budget formatted VND, Attributed Orders, Revenue Generated.
    - Search filter bar debounced 200ms với callback lưu trong ref, tránh việc timer bị restart khi parent re-render.
    - Row actions dropdown `...`: Delete (with 2-step confirmation via shared `DestructiveConfirm`). Khi xoá campaign, invalidate đồng thời cả danh sách campaign và banner để banner mồ côi (`campaign_id = null`) lập tức xuất hiện ở tab Banners. Nút Edit tạm thời ẩn (không render nút chết), chờ `TASK-9.4` modal dialog.
  - Banners View:
    - Placement selector groups: `Homepage Hero Carousel` (`home_hero`), `Category Top Banner` (`category_top`), `Cart Drawer Announcement` (`cart_drawer`).
    - Nhóm "Chưa gắn campaign" (`campaign_id is null`): hiển thị các banner mồ côi với thao tác xem, xoá (confirm 2 bước) và sắp xếp thứ tự (thao tác Sửa / Edit chuyển sang `TASK-9.4` cùng dialog).
    - Single group placement invariant: mỗi banner chỉ hiển thị ở đúng một nhóm duy nhất (các nhóm placement chuẩn lọc `!isOrphan(banner)`). Nhóm mồ côi có không gian đánh số `position` riêng biệt, độc lập với banner thuộc campaign, triệt tiêu hoàn toàn rủi ro ghi đè chéo `position` giữa các nhóm.
    - Banner card list: hiển thị desktop thumbnail, tiêu đề, điều khiển sắp xếp thứ tự (move up / down), và nút xoá confirm 2 bước. Các chi tiết card nâng cao gồm: mobile thumbnail, switch toggle `isActive` (gọi `updateBanner` phản hồi tại chỗ), và link URL kèm UTM preview (`buildUtmUrl`) được chuyển sang `TASK-9.4b` triển khai trên card.
    - Batch reorder: gửi toàn bộ danh sách banner trong nhóm đánh số lại từ 0 (`[{ id, position }]`), áp dụng hoán đổi atomic qua một lần gọi `reorderBanners`.
    - Nút "+ Thêm banner" và nút Edit tạm thời ẩn (không render nút chết), chờ `TASK-9.4` modal dialogs.
  - RBAC: Accessible to `owner`, `manager`, `marketing`. Hidden / 403 card for `fulfillment`.
- **Acceptance Criteria**:
  - Tab state preserved in URL search params (`?tab=campaigns|banners`).
  - Table rows strictly adhere to 40px height and semantic design tokens.
  - Cờ `enabled` theo active tab ngăn chặn hoàn toàn query request của tab không hoạt động.
  - Mỗi banner chỉ xuất hiện ở đúng một nhóm duy nhất; nhóm mồ côi có không gian đánh số riêng biệt.
  - Bấm reorder gửi toàn bộ danh sách nhóm đánh số lại từ 0 trong một lần gọi mutation duy nhất.
  - Xoá campaign hoặc banner kích hoạt hộp thoại xác nhận 2 bước `DestructiveConfirm`; xoá campaign invalidate cả hai danh sách.
  - Nút Create và Edit tạm ẩn, không render nút chết trước khi có dialog (thao tác Edit và Create chuyển sang `TASK-9.4`; Switch toggle `isActive`, mobile thumbnail và UTM link preview chuyển sang `TASK-9.4b`).
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-04)**:
  - PR #141 (`9eeface`) merged into `dev` as `9bef285` (tree `801b732`).
  - Gates: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 92 passed + 11 skipped (103 files) / 873 passed + 64 skipped), `bun run ui:gate` (Exit 0, 61 passed + 2 skipped (63 files) / 517 passed + 6 skipped), `bun run lint` (Exit 0, 0 error).
  - QC verified 6 behavioral probes: (1) `enabled=false` ngăn chặn hoàn toàn `queryFn` của banner (0 calls); (2) default input params không tạo duplicated cache keys; (3) payload reorder gửi trọn bộ nhóm đánh số lại từ 0; (4) nhóm mồ côi reorder riêng biệt không chạm banner thường; (5) xoá campaign invalidate cả 2 danh sách; (6) dùng lại shared `DestructiveConfirm`.
  - Mutation proofs pass (hero group lọc `!isOrphan(banner)` ngăn nhân đôi dòng; ref debounce ngăn timer restart).

### [x] TASK-9.4: Campaign & Banner Editor Dialogs with Live Preview & UTM Builder [COMPLETED 2026-11-04]

- **Owner**: Frontend / Designer
- **Size**: L
- **Dependencies**: TASK-9.3
- **Files**:
  - Create: `src/features/campaigns/components/campaign-dialog.tsx`, `src/features/campaigns/components/banner-dialog.tsx`, `src/features/campaigns/components/banner-preview.tsx`
  - Modify: `src/features/campaigns/banners.tsx`, `src/features/campaigns/list.tsx`, `src/features/campaigns/model.ts`, `src/features/campaigns/query.ts`, `src/features/campaigns/schema.ts`, `src/orpc/schema/campaign.ts`, `src/orpc/router/campaigns.ts`
  - Tests: `src/features/campaigns/__test__/campaign-dialog.test.tsx`, `src/features/campaigns/__test__/banner-dialog.test.tsx`, `src/features/campaigns/__test__/form-schema.test.ts`
- **Description**: Author modal workflows for campaign and banner creation/editing:
  - `CampaignDialog`:
    - Fields: Title, Description, Date range picker (`startsAt`, `endsAt`), Budget input (formatted currency), UTM Campaign tag input.
    - Sửa campaign: gọi `campaigns.get` thông qua `query.ts` (`campaignGetQueryOptions(id)`) khi mở dialog để lấy `description`; trạng thái đang tải hoặc lỗi hiển thị skeleton/thông báo lỗi + thử lại rõ ràng, không render form rỗng. Key theo `id`; sau mutation update phải invalidate cả list và entry `get` tương ứng.
    - Lock rule 409: trường `utmCampaign` chuyển sang disabled khi `utmLocked` (`attributedOrders > 0`), đọc số server phản chiếu predicate `orders.status <> 'cancelled'`, kèm icon Lock và cảnh báo.
    - Validation: Title required, Budget >= 0, `endsAt >= startsAt`. Helper `parseLocal` kiểm tra ngày bằng round-trip thành phần chặt chẽ ở cả client form schema và backend `src/orpc/schema/campaign.ts` (chặn các ngày cuộn âm thầm như `"2026-02-30T00:00"`, `"1"`, `"abc"`, trả 422).
  - `BannerFormDialog` (2 cột: 60% Form : 40% Live Preview):
    - Fields: Title, Placement selector (3 vị trí), Campaign selector (kèm option "Độc lập"), Target URL link input, Media dropzones (desktop 1920x600, mobile 750x600; tạm dùng ô URL, dropzone chuyển sang `TASK-9.4d`), Switch `isActive`, date range (`startsAt`, `endsAt`).
    - Live Visual Preview: Container giả lập giao diện storefront tỉ lệ chuẩn, toggle xem trước Desktop / Mobile, hiển thị ảnh tải lên hoặc skeleton, overlay tiêu đề/badge, và box xem trước URL thực tế sau khi tự động gắn UTM của campaign (`buildUtmUrl` xử lý chuẩn xác `?`, `&` và giữ `#hash` ở cuối).
  - Nối tương tác nút mở dialog:
    - Nút "Tạo chiến dịch" và nút Sửa (Edit) trên dòng bảng mở `CampaignDialog`.
    - Nút "+ Thêm banner" trên header card mở `BannerFormDialog` với placement tương ứng.
- **Acceptance Criteria**:
  - Live preview phản ánh hình ảnh, tiêu đề, và kích thước placement theo thời gian thực (hỗ trợ toggle Desktop/Mobile).
  - `buildUtmUrl` ghép query chuẩn xác (`?` khi chưa có query, `&` khi đã có, `#hash` luôn ở cuối; rỗng trả URL gốc).
  - Submitting invalid date ranges bị chặn tại ô nhập; helper `parseLocal` round-trip chặn triệt để ngày cuộn âm thầm (chặn `"2026-02-30"`, `"1"`, `"abc"` ở cả form và API 422).
  - Sửa campaign gọi `campaigns.get` qua `query.ts` khi mở dialog (0 request khi chưa mở); hiển thị skeleton khi tải; invalidate cả list và entry `get` sau khi update.
  - Nối hoàn chỉnh nút Tạo, Edit, và Thêm banner mở đúng dialog với dữ liệu sạch.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-04)**:
  - PR #143 (`8ecef27`) merged into `dev` as `3686170` (strict calendar date round-trip validation and 422 error mapping delivered via PR #144 @ `4915e27`).
  - Workflows for `CampaignDialog` and `BannerFormDialog` verified with live preview (60% Form : 40% Live Preview).
  - `campaigns.get` wired through `query.ts` (`campaignGetQueryOptions(id)`), 0 request while dialog is closed, skeleton on loading/error, invalidates get query on update.
  - Gates: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 95 passed + 11 skipped / 910 passed + 64 skipped), `bun run ui:gate` (Exit 0, 64 passed + 2 skipped / 554 passed + 6 skipped).

### [x] TASK-9.4b: Banner Card Polish — Active Toggle, Mobile Thumbnail & Link Preview [COMPLETED 2026-11-04]

- **Owner**: Frontend
- **Size**: S
- **Dependencies**: TASK-9.4
- **Files**:
  - Modify: `src/features/campaigns/banners.tsx`, `src/features/campaigns/model.ts`, `src/features/campaigns/query.ts`, `src/routes/_authed.admin.campaigns.tsx`, `src/orpc/schema/campaign.ts`, `src/orpc/router/campaigns.ts`
  - Tests: `src/features/campaigns/__test__/banners.test.tsx`, `src/features/campaigns/__test__/model.test.ts`, `src/features/campaigns/__test__/query.test.ts`
- **Description**: Complete interactive details on banner card items:
  - Bổ sung `Switch` toggle `isActive` trên từng thẻ banner: gọi `updateBanner`, áp dụng optimistic UI phản hồi trạng thái tại chỗ; tự động rollback về trạng thái cũ nếu request lỗi (toast feedback chuyển sang Phase 11 theo Debt 22; disable switch khi pending chuyển sang `TASK-9.4d`).
  - Hiển thị thumbnail mobile thu nhỏ bên cạnh thumbnail desktop (`data-testid="banner-thumb-mobile"`).
  - Hiển thị dòng link URL kèm UTM preview trực quan bên dưới tiêu đề banner (`data-testid="banner-link"`, dùng `buildUtmUrl`, giữ `#hash` ở cuối).
  - Nối xử lý lỗi lưu banner qua `saveErrorKey` / `SAVE_ERROR_KEYS` (map các mã `invalid_datetime`, `date_range_invalid` thành thông điệp tiếng Việt hiển thị trên form).
- **Acceptance Criteria**:
  - Bấm toggle `isActive` cập nhật giao diện tức thì và gọi `updateBanner` đúng 1 lần; nếu request lỗi, công tắc rollback về trạng thái ban đầu mà không gây sai lệch dữ liệu.
  - Thẻ banner hiển thị thumbnail mobile (khi có) và URL đích đã gắn UTM tự động qua `buildUtmUrl`.
  - Hiển thị lỗi lưu theo mã chuẩn (`saveErrorKey`) trên dialog banner.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-04)**:
  - PR #145 (`63a81a1`) merged into `dev` as `e4e5e17` (tree `651ef41`), with `campaignUtm` join on banners delivered via PR #146 @ `221f4bc`.
  - Banner card displays mobile thumbnail, active switch toggle with optimistic UI and rollback on error, and tagged link preview.
  - Visible save error mapping via `saveErrorKey` / `SAVE_ERROR_KEYS` (mapping error codes `invalid_datetime`, `date_range_invalid` to localized messages).
  - Gates: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 95 passed + 11 skipped (106 files) / 927 passed + 68 skipped), `bun run ui:gate` (Exit 0, 64 passed + 2 skipped (66 files) / 565 passed + 6 skipped).

### [x] TASK-9.4c: Shared Media Uploader Component Refactoring [COMPLETED 2026-11-04]

- **Owner**: Frontend
- **Size**: S
- **Dependencies**: TASK-9.4b
- **Files**:
  - Move/Create: `src/components/media/media-uploader.tsx`, `src/components/media/compress.ts`, `src/lib/media.ts`
  - Modify: `src/features/products/editor.tsx`, `src/features/products/editor-model.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`
  - Tests: `src/features/products/__test__/editor.test.tsx`
- **Description**: Pure architectural refactoring of media uploader without behavioral regression:
  - Di chuyển `media-uploader.tsx`, `compress.ts`, và `isAcceptedImage` từ `src/features/products/` sang `src/components/media/` và `src/lib/media.ts` (tuân thủ quy chuẩn `docs/feature-structure.md`, ngăn chặn việc import chéo giữa các feature và triệt tiêu nhân đôi logic S3/nén ảnh).
  - Trung tính hoá 12 khoá i18n từ `products.media_*` sang `media.*` ở cả `en` và `vi` (`title, add, dropzone, hint, input, primary, make_primary, remove, uploading, upload_pending, move_left, move_right`) để các feature khác (như banners) không hiển thị nhãn của sản phẩm ("Ảnh sản phẩm").
  - Sửa importer tại file sử dụng thực tế: `src/features/products/editor.tsx:19-20`.
- **Acceptance Criteria**:
  - Không có bất kỳ thay đổi hành vi (zero regression) trên màn hình Product Editor: 100% tests của products editor tiếp tục pass mà không cần thay đổi logic (`bunx vitest src/features/products` đạt 4 files / 69 tests).
  - Diff của `src/features/products/__test__/editor.test.tsx` strictly giới hạn ở 2 dòng import path và 3 string literals (`media.*`), không nới lỏng bất kỳ assertion nào.
  - Không tồn tại import chéo giữa `src/features/products` và `src/features/campaigns`.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-04)**:
  - PR #147 (`b47d61c`) merged into `dev` as `1f4af63` (tree `79ea558`).
  - Products suite giữ nguyên 4 files / 69 tests passed (`editor.test.tsx` 27, `products.test.tsx` 17, `adapters.test.ts` 20, `upload.test.ts` 5).
  - Test diff strictly 1 import path + 3 literals (`products.media_*` → `media.*`), zero assertions softened.
  - Gates: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 95 passed + 11 skipped (106 files) / 927 passed + 68 skipped), `bun run ui:gate` (Exit 0, 64 passed + 2 skipped (66 files) / 565 passed + 6 skipped).

### [x] TASK-9.4d: Banner Media Upload & Presign Integration [COMPLETED 2026-11-04]

- **Owner**: Backend, Frontend
- **Size**: M
- **Dependencies**: TASK-9.4c
- **Files**:
  - Modify Backend: `src/orpc/schema/product.ts`, `src/orpc/router/media.ts`
  - Modify Frontend: `src/features/campaigns/components/banner-dialog.tsx`, `src/features/campaigns/banners.tsx`, `src/lib/media-upload.ts`
  - Tests: `src/orpc/__test__/media.test.ts`, `src/features/campaigns/__test__/banner-dialog.test.tsx`, `src/features/campaigns/__test__/banners.test.tsx`
- **Description**: Enable real banner media uploads and interactive polish:
  - Backend: Bổ sung `scope: "banner"` vào `GeneratePresignedUrlInputSchema` trỏ về thư mục `banners/` (hoặc `banners/general/`). Cập nhật RBAC procedure cho phép quyền marketing/manager/owner của campaigns qua `canAccessModule("campaigns")` thay vì bó hẹp ở `requireCatalogWrite`.
  - Cấu hình Storage & Bucket Policy: Chờ user cấu hình bổ sung quyền đọc công khai cho `arn:aws:s3:::assets/banners/*` trên Neon storage console (đồng bộ cùng Debt 19).
  - Frontend: Tích hợp `MediaUploader` dùng chung cho ảnh desktop và mobile trong `BannerFormDialog`. Upload sinh URL hợp lệ ghi thẳng vào form field cho preview và persist.
  - Banner Card Polish (Residue từ 9.4b): Thêm trạng thái `disabled` cho `Switch` toggle khi mutation đang bay (`toggleBanner.variables?.id === banner.id`), ngăn chặn bấm nhanh liên tiếp gây snapshot rollback chồng chéo.
- **Acceptance Criteria**:
  - API Presigned POST sinh policy và credentials hợp lệ cho `scope: "banner"`.
  - Nhân viên marketing có thể sinh presigned upload URL cho banner mà không bị 403 catalog.
  - Công tắc `Switch` trên thẻ banner bị disabled khi mutation toggle đang thực thi cho chính banner đó.
  - Chờ user cập nhật Neon console bucket policy cho prefix `banners/*` trước khi ảnh hiển thị công khai cho khách.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-04)**:
  - PR #149 (`83622f8`) merged into `dev` as `2fb2b6e` (backend presigned scope `"banner"`, policy `banners/general/`, RBAC via `canAccessModule("campaigns")`).
  - PR #150 (`ebc70c9`) merged into `dev` as `3f6c99f` (tree `e543175`). Component `MediaUploader` integrated into `BannerFormDialog` for desktop and mobile uploads. Switch toggle disabled when pending (`toggleBanner.variables?.id === banner.id`) to block overlapping mutations.
  - Gates: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 95 passed + 11 skipped (106 files) / 932 passed + 68 skipped (1000 tests)), `bun run ui:gate` (Exit 0, 64 passed + 2 skipped (66 files) / 568 passed + 6 skipped (574 tests)). Products suite 4 files / 69 tests unchanged.

### [−] TASK-9.5: Campaign Lifecycle Integration & Playwright E2E Suite [HANDED OFF TO THE USER]

- **Owner**: QC → handed off to the user (2026-11-06)
- **Size**: M
- **Dependencies**: TASK-9.2, TASK-9.4
- **Files**:
  - Create: `e2e/campaigns.spec.ts`, `src/orpc/__test__/campaigns.db.test.ts`
- **Description**: Quality assurance test suite for Phase 9 covering database constraints, procedures, and browser E2E flows:
  - Trạng thái hiện tại: **HANDED OFF TO THE USER**. Người dùng sẽ tự chạy bộ E2E này riêng trên môi trường của họ. Đây **không** phải nợ kỹ thuật của dự án và **không** phải "blocked by environment" nữa — lý do thật là user chủ động nhận chạy riêng.
  - Task **không được tick hoàn thành**: chưa có bằng chứng chạy thật của bộ kịch bản dưới đây, và team không sở hữu bước nghiệm thu này nữa.
  - **Quan trọng hơn cả chữ "handed off": bộ kịch bản này CHƯA TỪNG được chạy ở bất kỳ đâu** — không phải "đã xanh rồi chỉ chuyển chỗ chạy". Đây là bộ test **chưa chứng minh được gì** cho tới khi user chạy và xác nhận kết quả.
  - Toàn bộ kịch bản E2E đã sẵn sàng (giữ nguyên để user dùng trực tiếp):
    - **Phase 9 (Campaigns & Promotional Banners)**:
      1. Create a scheduled marketing campaign with budget and date range.
      2. Create a Homepage Hero banner linked to campaign with auto-generated UTM target URL.
      3. Reorder banners within category top placement and verify persisted order.
      4. Toggle banner active status and verify live preview state change.
      5. Delete campaign and confirm linked banners remain with `campaign_id = null`.
      6. RBAC verification: marketing role can access and create; fulfillment role receives 403 and sidebar link is hidden.
    - **Phase 10 (Dashboard & Operations Route `/admin`)**:
      1. Role `owner`: hiển thị đầy đủ 2 thẻ tiền (`kpi-gross`, `kpi-aov`) + 2 thẻ đếm (`kpi-orders`, `kpi-pending`), biểu đồ xu hướng doanh thu và bảng top sản phẩm bán chạy.
      2. Role `manager`: hiển thị giao diện phân tích tài chính đầy đủ tương tự `owner`.
      3. Role `fulfillment`: chỉ hiển thị 3 widget vận hành (`pendingFulfillment`, `lowStockItems`, `totalOrders`); giao diện tuyệt đối không có ký hiệu tiền tệ `₫` và toàn bộ testid tài chính đều vắng mặt.
      4. Role `marketing`: hiển thị giao diện vận hành tương tự `fulfillment`, không truy cập dữ liệu tiền tệ.
      5. URL Search Params invalid custom date: truy cập `?period=custom` nhưng thiếu một đầu (`from` hoặc `to`) tự động fallback về preset mặc định `7d`.
      6. URL Search Params inverted date range: truy cập khoảng thời gian nghịch đảo `from > to` tự động fallback về preset `7d`.
      7. Backend outage / 500 error: truy cập `/admin` khi procedure `summary` trả lỗi 500 thì role `owner`/`manager` thấy thẻ báo lỗi `BackendErrorCard`, nút Thử lại (`retry`) hoạt động và màn hình tuyệt đối không render số tiền `₫` giả.
  - Kế hoạch thực thi: User tự chạy bộ kịch bản này trên môi trường của họ (máy local hoặc CI riêng), độc lập với tiến độ của team. Kịch bản kiểm chứng POST form multipart S3 vẫn được ghi tại Debt 20 để không rơi khỏi danh sách.
- **Acceptance Criteria**:
  - Bộ kịch bản E2E hoàn chỉnh được chuẩn bị sẵn, sẵn sàng chạy ngay khi user bắt tay vào chạy.
  - **Không tick hoàn thành**: task chỉ rời khỏi phạm vi nghiệm thu của team, kết quả chạy thật do user xác nhận riêng.
- **Gate**: Không áp dụng cho team (Exit code: N/A) — bàn giao cho user chạy riêng.

---

## Phase 10: Store Dashboard Analytics & Administrative Audit Trail

### [x] TASK-10.1a: Audit Trail Database Schema, Append-Only Trigger & Migration 0016 [COMPLETED 2026-11-05]

- **Owner**: Backend
- **Size**: S
- **Dependencies**: Phase 4, Phase 7
- **Files**:
  - Modify: `src/db/schema.ts`
  - Create: `drizzle/0016_powerful_vance_astro.sql`, `src/orpc/__test__/audit-schema.test.ts`, `src/orpc/__test__/audit-schema.db.test.ts`
- **Description**: Database schema and immutable append-only enforcement for administrative audit logs:
  - Bảng `audit_logs` (12 cột, độc lập không tạo FK constraint với `staff_members` để audit log là snapshot bất biến khi staff bị xoá): `id` (UUID PK defaultRandom()), `occurred_at` (timestamptz defaultNow() not null), `staff_id` (uuid nullable), `actor_name` (text not null), `actor_email` (text nullable), `action` (text not null), `entity_type` (text not null), `entity_id` (uuid nullable), `old_values` (jsonb nullable), `new_values` (jsonb nullable), `ip` (text nullable), `user_agent` (text nullable).
  - Bất biến an ninh cốt lõi (NFR-DATA-01, REQ-AUD-01): Hai trigger PostgreSQL viết tay trong migration: `audit_logs_prevent_mutation_trigger` (`BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW`) và `audit_logs_prevent_truncate_trigger` (`BEFORE TRUNCATE ON audit_logs FOR EACH STATEMENT`) raise exception chặn đứng mọi hành vi can thiệp sửa/xoá/truncate log ở tầng DB.
- **Acceptance Criteria**:
  - Drizzle migration `0016_powerful_vance_astro.sql` tạo bảng `audit_logs` 12 cột không FK constraint, kèm 2 trigger thủ công `audit_logs_prevent_mutation_trigger` và `audit_logs_prevent_truncate_trigger`.
  - Test DB chứng minh trigger chặn đứng lệnh `UPDATE audit_logs`, `DELETE FROM audit_logs` và `TRUNCATE audit_logs` chạy bằng SQL trực tiếp.
  - Cột `staff_id` ghi nhận UUID nhân sự thực hiện (từ auth context), độc lập không ràng buộc khoá ngoại với bảng `staff_members`.
- **Gate**: `bun run test:db && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-05)**:
  - PR #156 (`d411e69`) merged into `dev`.
  - Migration 0016 tạo bảng `audit_logs` và trigger append-only cưỡng chế ở DB.
  - Test DB `src/orpc/__test__/audit-schema.db.test.ts` pass chứng minh UPDATE/DELETE bị raise exception.

### [x] TASK-10.1b: Dashboard Analytics & Audit Log Retrieval Procedures [COMPLETED 2026-11-05]

- **Owner**: Backend
- **Size**: M
- **Dependencies**: TASK-10.1a
- **Files**:
  - Modify: `src/orpc/rbac.ts`, `src/orpc/procedure.ts`, `src/orpc/router/index.ts`
  - Create: `src/orpc/router/dashboard.ts`, `src/orpc/router/audit.ts`, `src/orpc/schema/dashboard.ts`, `src/orpc/schema/audit.ts`, `src/lib/date-window.ts`
  - Tests: `src/orpc/__test__/dashboard.test.ts`, `src/orpc/__test__/audit.test.ts`, `src/orpc/__test__/date-window.test.ts`, `src/orpc/__test__/dashboard.db.test.ts`
- **Description**: Backend procedures for dashboard metrics and audit trail queries:
  - RBAC: Bổ sung helper `canViewFinancials(role)` trong `src/orpc/rbac.ts` (`role === "owner" || role === "manager"`) và factory guard `requireFinancialView = staffProcedure.use(...)` trong `src/orpc/procedure.ts`.
  - Procedure `dashboard.summary`: single-pass SQL aggregate O(1) query bằng `DATE_TRUNC` tổng hợp số liệu tài chính (`grossSales`, `netSales`, `totalOrders`, `aov`, `recentOrders`, `topProducts`, `lowStockItems`). Guard bởi `requireFinancialView`; `fulfillment` và `marketing` gọi nhận `403 FORBIDDEN`.
  - Procedure `dashboard.opsSummary`: dành cho `fulfillment` (và `marketing`), guard bởi `requireModule("dashboard")`, payload strictly CHỈ gồm widget vận hành `{ pendingFulfillment, lowStockItems, totalOrders }`, type hoàn toàn vắng bóng key tài chính.
  - Procedure `audit.listAuditLogs`: truy vấn phân trang hỗ trợ bộ lọc (`q`, `action`, `entityType`, `actorId`, `from`, `to`), guard bởi `requireModule("audit_logs")` (`owner` và `manager` được cấp quyền 200 OK; `fulfillment` và `marketing` nhận `403 FORBIDDEN`).
  - Helper `src/orpc/date-window.ts` (re-export qua `src/lib/date-window.ts`): chuẩn hoá khoảng thời gian theo `store.timezone` (`Asia/Ho_Chi_Minh`), cận dưới `>= from AT TIME ZONE tz` và cận trên `< (to + 1 day) AT TIME ZONE tz`.
- **Acceptance Criteria**:
  - Role `fulfillment` và `marketing` gọi `dashboard.summary` nhận `403 FORBIDDEN`.
  - Role `fulfillment` và `marketing` gọi `dashboard.opsSummary` nhận `200 OK`, response body không chứa bất kỳ key tài chính nào.
  - Role `fulfillment` và `marketing` gọi `audit.listAuditLogs` nhận `403 FORBIDDEN`; `owner` và `manager` nhận `200 OK`.
  - `dashboard.summary` tổng hợp metrics trong O(1) SQL query cho period 30d.
- **Gate**: `bun run test:db && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-05)**:
  - PR #157 (`7b83c08`) merged into `dev`.
  - Độc lập kiểm thử 4 role trên `dashboard.summary` (403 cho fulfillment/marketing, 200 cho owner/manager) và `dashboard.opsSummary` (200, key tiền vắng mặt).

### [x] TASK-10.1c: Atomic Audit Log Mutation Recording [COMPLETED 2026-11-05]

- **Owner**: Backend
- **Size**: M
- **Dependencies**: TASK-10.1a
- **Files**:
  - Create: `src/orpc/audit-helper.ts`, `src/orpc/__test__/audit-helper.test.ts`, `src/orpc/__test__/audit-mutation.db.test.ts`
  - Modify: `src/orpc/router/products.ts`, `src/orpc/router/inventory.ts`, `src/orpc/router/orders.ts`, `src/orpc/router/discounts.ts`
- **Description**: Atomic audit log recording across administrative mutations:
  - Ghi audit log nguyên tử trong `db.transaction` với `tx.insert(auditLogs)` trên 15 mutations:
    - Nhóm đã có transaction: `product.create`, `product.update`, `inventory.adjust`, `inventory.transfer`, `order.create`, `order.fulfill`, `order.cancel`, `order.refund`, `discount.update`.
    - Nhóm bọc transaction mới: `product.archive`, `product.delete`, `order.mark_paid`, `order.archive`, `discount.create`, `discount.delete`.
  - Snapshot actor: `staff_id` từ `context.staff.id`, `actor_name` và `actor_email` từ `context.user` (không bao giờ null).
  - Snapshot trạng thái cũ: `archiveProduct` đọc status thực tế trước khi update (hết nói dối status active khi archive draft).
  - **Lưu ý bất biến nghiệp vụ**: `archiveOrder` và `markOrderPaid` ghi `oldValues` hardcode (`{ status: "open" }`, `{ financialStatus: "pending" }`) **đúng chỉ vì** guard ngay phía trên đã bắt buộc trạng thái đó; bất kỳ ai sửa guard trong tương lai bắt buộc phải cập nhật audit snapshot tương ứng.
  - Gỡ bỏ hoàn toàn bypass `28P01`, type an toàn cho `tx` không dùng `any`.
- **Acceptance Criteria**:
  - Poison-pill test: vi phạm constraint sau khi audit insert kéo theo rollback cả nghiệp vụ lẫn audit row (0 orphan audit row).
  - Đủ 15 mutation actions sinh audit row tương ứng với snapshot diff chính xác.
- **Gate**: `bun run test:db && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-05)**:
  - PR #161 (`d1dbf0a`) merged into `dev` as `aae0e9b` (tree `6d28573`).
  - 16 test assertions trên PostgreSQL thật trong `audit-mutation.db.test.ts` pass 100%.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 113 files / 1064 tests passed), `bun run test:db` (Exit 0, 16 files / 85 tests passed).

### [x] TASK-10.2: Executive Operations Dashboard UI (§4.1) [COMPLETED 2026-11-05]

- **Owner**: Frontend
- **Size**: M
- **Dependencies**: TASK-10.1b
- **Files**:
  - Create: `src/features/dashboard/index.tsx`, `src/features/dashboard/query.ts`, `src/features/dashboard/schema.ts`, `src/features/dashboard/model.ts`, `src/features/dashboard/components/kpi-card.tsx`, `src/features/dashboard/components/sales-chart.tsx`, `src/features/dashboard/components/low-stock-list.tsx`, `src/features/dashboard/components/recent-orders.tsx`, `src/features/dashboard/components/top-products-card.tsx`, `src/features/dashboard/components/overview.tsx`, `src/features/dashboard/components/ops.tsx`, `src/features/dashboard/components/filter.tsx`
  - Modify: `src/routes/_authed.admin.index.tsx`
  - Tests: 12 test files trong `src/features/dashboard/__test__/`
- **Description**: Executive dashboard with metric stat cards, sales trend chart, low stock alerts, and recent orders:
  - URL Search Params Contract (`schema.ts`): `dashboardSearchSchema` (`period = today | 7d | 30d | custom`, `from`, `to`).
  - Validation: `period = custom` bắt buộc đủ `from` + `to`; `period != custom` transform loại bỏ `from`/`to` để không tách đôi TanStack Query cache key. Chặn `from > to` và khoảng cách > 366 ngày.
  - Phân nhánh procedure: `DashboardPage` nhận nguyên object `flags` (`flags={flags}`), tự đọc `financial = flags.summary`. Type an toàn riêng biệt giữa `summaryState: DashboardQueryState<DashboardSummaryOutput>` và `opsState: DashboardQueryState<OpsSummaryOutput>` ngăn chặn hoán vị call site ở tầng compile (`TS2322`).
  - 4 KPI Cards: 2 thẻ tiền (`kpi-gross`, `kpi-aov`) + 2 thẻ đếm (`kpi-orders`, `kpi-pending`) (thẻ cảnh báo pending kèm nút chuyển trang sang hàng đợi thực hiện đơn).
  - Telemetry Split 2:1: `SalesTrendChart` (260px fixed, CLS < 0.05) và `LowStockAlertList` (tồn kho <= 5).
  - UI Restricted State: Role fulfillment và marketing chỉ nhận 3 widget vận hành, không chứa `₫` và vắng mặt mọi testid tài chính.
- **Acceptance Criteria**:
  - Thay đổi preset `period` cập nhật URL search params và kích hoạt prefetch/query qua `query.ts`.
  - Layout tuân thủ nghiêm ngặt 40px table rows và semantic tokens.
  - Role fulfillment và marketing hiển thị giao diện vận hành mà DOM và network response không chứa số liệu thật.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-05)**:
  - PR #158 (`d99e3a9`) merged into `dev` as `f5bf6e4` (tree `289d73e`).
  - PR #159 (`3f85159`) merged into `dev` as `faef7ae` (tree `4288033`): đóng các mutation hoán cờ `M4`/`M4c`/`M4d`/`M4f`.
  - Gates: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 112 passed + 14 skipped (126 files) / 1068 passed + 77 skipped (1145 tests)), `bun run ui:gate` (Exit 0, 76 passed + 2 skipped (78 files) / 649 passed + 6 skipped (655 tests)).

### [x] TASK-10.3: Administrative Audit Trail & Forensic Log Explorer UI (§4.18) [COMPLETED 2026-11-05]

- **Owner**: Frontend & QC
- **Size**: M
- **Dependencies**: TASK-10.1b, TASK-10.1c
- **Files**:
  - Create: `src/features/audit-logs/index.tsx`, `src/features/audit-logs/query.ts`, `src/features/audit-logs/schema.ts`, `src/features/audit-logs/components/audit-diff-dialog.tsx`, `src/features/audit-logs/components/audit-filter.tsx`
  - Modify: `src/routes/_authed.admin.audit-logs.tsx`
  - Tests: `src/features/audit-logs/__test__/audit.test.tsx` (7 test files trong `src/features/audit-logs/__test__/`)
- **Description**: Forensic audit trail log explorer with diff inspection:
  - Bảng 40px row: Timestamp monospace, Staff Actor (avatar + tên + role badge + email), Action Badge semantic, Target Entity, Changed Keys summary, Client IP & Platform.
  - `AuditDiffDialog`: modal so sánh song song trực quan `old_values` (khung đỏ nhạt, `-`) và `new_values` (khung xanh nhạt, `+`).
  - RBAC: Owner xem đầy đủ; Manager xem Read-only; Fulfillment và Marketing bị chặn bởi `ForbiddenCard` (403).
  - Không render nút Export CSV ở MVP (dời sang Phase 11).
- **Acceptance Criteria**:
  - Màn hình audit log tuyệt đối không có bất kỳ nút hay hành động Sửa/Xoá nào (mỗi dòng đúng duy nhất 1 button `audit-inspect`).
  - Diff modal hiển thị rành mạch các trường thay đổi dạng visual diff; `null`/empty hiển thị thành `—`, payload null hiển thị thông báo mô tả (`audit.diff_no_before`).
  - Role fulfillment và marketing bị chặn 403 với `ForbiddenCard` thay thế hoàn toàn children.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-05)**:
  - PR #162 (`d76cd21`) merged into `dev` as `0ddffd3` (tree `8919baa`).
  - Màn hình đọc log chỉ xem không sửa/xoá; diff modal so sánh trực quan old/new values.
  - An toàn ngày tháng tuân thủ helper `date-window.ts`, client bỏ cặp ngày sai giữ nguyên filter khác.
  - Render an toàn các action/entity động từ database kể cả khi không nằm trong enum định nghĩa trước.
  - Gates: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 120 passed + 15 skipped (135 files) / 1129 passed + 79 skipped (1208 tests)), `bun run ui:gate` (Exit 0, 83 passed + 2 skipped (85 files) / 707 passed + 6 skipped (713 tests)), audit-logs suite 7 files / 58 tests passed.

---

## Phase 11: Production Hardening, Performance Gate & Launch Readiness

### [x] TASK-11.1: Database Indexing, Query Plan Audit & Seed Parity [COMPLETED 2026-11-06]

- **Owner**: Backend
- **Size**: M
- **Dependencies**: Phase 1 through 10
- **Files**:
  - Modify: `src/db/schema.ts`, `src/db/seed.ts`, `src/db/seed-cli.ts`, `src/db/__test__/seed.db.test.ts`, `src/orpc/router/audit.ts`, `src/orpc/router/orders.ts`, `src/orpc/router/products.ts`, `src/orpc/router/inventory.ts`
  - Create: `drizzle/0017_steady_ink.sql`, `src/db/seed-parity.ts`, `scripts/explain-11.1.sql`, `scripts/run-explain-benchmark.ts`
- **Description**: Database indexing optimization, query plan verification, and comprehensive demo catalog parity seeding:
  - Covering Indexes & Migration 0017 (`drizzle/0017_steady_ink.sql`):
    - Thêm 13 index mới tối ưu các câu truy vấn lọc, sắp xếp và aggregate: `orders` (`(status, fulfillment_status, created_at DESC)`, `(status, created_at DESC)`, `(customer_id, created_at DESC)`), `products` (`(created_at DESC)`, `(updated_at DESC)`), `order_items` (`(order_id, quantity)`), `inventory_levels` (`(location_id, updated_at DESC)`), `inventory_adjustments` (`(variant_id, created_at DESC)`, `(staff_id)`), `discount_usage_records` (`(discount_id, created_at DESC)`, `(discount_id, customer_id)`, `(order_id)`), `customer_notes` (`(staff_id)`).
    - DROP 3 index dư thừa bị che bởi composite index: `order_items_order_id_idx`, `orders_customer_id_idx`, `orders_status_idx`.
    - Tổng số index trong schema: 127 index (117 ban đầu + 13 tạo mới - 3 xoá bỏ).
  - Procedure Order Alignment:
    - Cập nhật mệnh đề `ORDER BY` trong 4 router (`audit.ts`, `orders.ts`, `products.ts`, `inventory.ts`) ghim `nullsLast()` (khớp hoàn toàn định nghĩa `NULLS LAST` của index btree trong PostgreSQL), loại bỏ triệt để `Seq Scan` + `Sort`.
  - Demo Seed Parity (`src/db/seed-parity.ts`):
    - Cung cấp dataset demo thực tế: 3 kho hàng, 10 collections, 50 sản phẩm (kèm options/variants/tồn kho phân bổ tại 3 kho), 20 khách hàng, 100 đơn hàng (`ORD-1001` đến `ORD-1100` trải dài 90 ngày).
    - Hoàn toàn idempotent bằng `ON CONFLICT DO NOTHING`, an toàn khi chạy lại trên cơ sở dữ liệu đã có dữ liệu mà không vi phạm trigger append-only.
    - Cổng kích hoạt: mặc định `bun run db:seed` chỉ bootstrap store/warehouse/owner; chạy `bun run db:seed --parity` hoặc `SEED_DEMO_PARITY=true bun run db:seed` để nạp demo catalog.
  - Query Plan Audit & Benchmarks (`scripts/explain-11.1.sql`):
    - Thực hiện `EXPLAIN (ANALYZE, BUFFERS)` trên 50,000 orders và 20,000 products:
      - Orders list (`status='open' AND fulfillment_status='unfulfilled' ORDER BY created_at DESC NULLS LAST LIMIT 20`): `Index Scan using orders_status_fulfillment_created_at_idx`, 6 shared hits, 0.050ms.
      - Orders count: `Bitmap Index Scan using orders_status_fulfillment_created_at_idx`, 2.372ms.
      - Orders theo customer: `Index Scan using orders_customer_id_created_at_idx`, 5 shared hits, 0.036ms.
      - Products list (`status='active' ORDER BY updated_at DESC NULLS LAST LIMIT 20`): `Index Scan using products_updated_at_idx`, 42 buffers, 0.087ms.
      - Audit logs (`ORDER BY occurred_at DESC NULLS LAST LIMIT 50`): `Index Scan using audit_logs_occurred_at_idx`, 1 buffer, 0.016ms.
- **Acceptance Criteria**:
  - `EXPLAIN ANALYZE` xác nhận 100% các câu truy vấn lọc danh sách chính chuyển sang Index Scan / Bitmap Index Scan, không còn Seq Scan hay Sort đắt đỏ.
  - Migration 0017 chạy trơn tru trên cả DB trắng lẫn DB đang ở 0016 có dữ liệu lớn (749ms trên 20k rows).
  - Seed parity chạy 2 lần liên tiếp cho kết quả row count giữ nguyên (idempotent), không ném lỗi constraint.
- **Gate**: `bun run test:db && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-06)**:
  - PR #167 (`9d990ce`) merged into `dev` as `1710889` (tree `c40d466`).
  - Gates: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 128 passed + 15 skipped (143 files) / 1164 passed + 85 skipped (1249 tests)), `bun run ui:gate` (Exit 0, 87 files / 723 tests), `bun run test:db` (Exit 0, 16 files / 91 tests passed trên clean migrated PostgreSQL).
  - EXPLAIN ANALYZE output kiểm chứng trên live PostgreSQL 50k rows: 100% index scan, thời gian thực thi < 2.5ms cho các đường truy vấn thông thường (riêng ca lệch trạng thái sản phẩm dồn về cuối đo được 16.56ms / 39,999 buffers ở 20k rows như đã ghi nhận trong mục Performance Guard).

### [x] TASK-11.2: End-to-End Build, Accessibility & Payload Audit [COMPLETED 2026-11-06]

- **Owner**: QC & Frontend
- **Size**: M
- **Dependencies**: Phase 1 through 10
- **Files**:
  - Create: `src/components/inline-alert.tsx`, `src/components/__test__/inline-alert.test.tsx`, `src/components/__test__/media-uploader.test.tsx`, `src/features/campaigns/__test__/index.test.tsx`, `src/lib/datetime.ts`, `src/test/contrast.test.ts`, `src/test/timezone.test.ts`, `src/test/ssr-smoke.test.tsx`
  - Modify: `src/components/media/media-uploader.tsx`, `src/features/audit-logs/model.ts`, `src/features/campaigns/index.tsx`, `src/features/campaigns/model.ts`, `src/features/collections/model.ts`, `src/features/dashboard/model.ts`, `src/features/discounts/model.ts`, `src/features/orders/model.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/vi.json`, `src/routes/_authed.admin.campaigns.tsx`, `src/styles.css`
- **Description**: Production bundle audit, accessibility color contrast enforcement, timezone-safe SSR formatting, and technical debt resolution (Debts 22, 23, 24):
  - Bundle Size & Payload Audit:
    - Client production bundle (`bun run build`): 417 KB gzip (tổng client code qua 112 chunks, chỉ tăng +1 KB so với baseline 416 KB, CSS 18.7 KB gzip). 0 module test/faker bị lọt vào client bundle.
  - A11Y Color Contrast Enforcement (`src/test/contrast.test.ts`):
    - Đảm bảo 100% token trong Nova preset đạt chuẩn WCAG AA:
      - Light theme: `muted-foreground / surface-raised` đạt 4.393:1 (ngưỡng đồ hoạ 3.0:1), `text-fg-secondary / bg-surface-raised` đạt 6.87:1 (ngưỡng chữ 4.5:1).
      - Dark theme: `accent-soft / accent` đạt 5.780:1.
    - Test mutation tự động bắt lỗi: 4 kiểu lách (trả hex cũ #1e3a8a, đổi tên selector `.dark`, đổi tên token, xoá token) đều bị test phát hiện và báo đỏ ngay lập tức.
  - Timezone-Safe Formatting & SSR Hydration Guard (`src/test/timezone.test.ts`):
    - Chuẩn hoá toàn bộ format hiển thị ngày giờ trong ứng dụng theo đúng một múi giờ merchant duy nhất: `STORE_TIME_ZONE = "Asia/Ho_Chi_Minh"` (`src/lib/datetime.ts`).
    - Ghim `timeZone: STORE_TIME_ZONE` trên 6 model formatter (`audit-logs`, `dashboard`, `orders`, `campaigns`, `discounts`, `collections`), triệt tiêu hoàn toàn nguy cơ chênh lệch 7 tiếng giữa server UTC và client GMT+7 gây hydration mismatch.
    - Test chạy trên process con kiểm thử độc lập dưới 3 múi giờ (`TZ=UTC`, `TZ=Asia/Ho_Chi_Minh`, `TZ=America/New_York`) khẳng định output đồng nhất 100% và khớp đúng giá trị giờ Việt Nam (`10:45`).
  - Technical Debts Resolution:
    - Debt 22: Shared Feedback Primitive (Inline Alert) — bổ sung component `InlineAlert` dùng chung với Base UI Nova preset và i18n support.
    - Debt 23: Banner Active Toggle Inline Error Feedback — xử lý bắt lỗi và rollback trạng thái trực quan qua `InlineAlert` khi switch toggle `isActive` gặp sự cố.
    - Debt 24: Media Uploader Silent Upload Failure — bọc khối `try/catch` trong `MediaUploader.handleFiles`, bắt trọn vẹn lỗi và hiển thị mã lỗi trực quan qua `uploadErrorKey` ngay tại vùng dropzone (kèm lý do dung lượng, định dạng, hoặc lỗi kết nối).
- **Acceptance Criteria**:
  - `bun run build` hoàn thành sạch sẽ, không có warning, bundle size đạt ngân sách (< 450 KB client).
  - Test tương phản màu `src/test/contrast.test.ts` pass, chặn đứng việc dùng raw palette classes hay token sai tỉ lệ.
  - Test timezone `src/test/timezone.test.ts` pass dưới mọi biến môi trường TZ, đảm bảo zero hydration mismatch.
- **Gate**: `bun run ui:gate && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-06)**:
  - PR #166 (`eff7010`) merged into `dev` as `9795e95` (tree `e4c5bef`).
  - Gates: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 128 passed + 15 skipped (143 files) / 1164 passed + 84 skipped (1248 tests)), `bun run ui:gate` (Exit 0, 85 passed + 2 skipped (87 files) / 717 passed + 6 skipped (723 tests)).

### [x] TASK-11.3: Final Project Verification Gate Sign-Off [COMPLETED 2026-11-06]

- **Owner**: PM & QC
- **Size**: S
- **Dependencies**: TASK-11.2
- **Files**:
  - Modify: `PLAN.md`, `TASK.md`
- **Description**: Re-run the full repository gate on clean tree. Verify all ACs are satisfied, confirm matching `en`/`vi` keys, and declare release readiness.
- **Acceptance Criteria**:
  - Full output of `bun run verify` pasted into delivery report.
- **Gate**: `bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-06)**:
  - Baseline đo: `dev` = **`8994ad0`** (tree `7db737b`), `master` = `a465283`. Chạy trong worktree riêng, cây sạch (không file dirty).
  - Bốn lệnh chạy **tuần tự, không song song** — vì `verify` từng cho kết quả khác khi nhiều Bot cùng chạy vitest trên một máy.
  - Kết quả thật (QC chạy trên `dev` `8994ad0`; PM chạy lại `tsc` + `verify` trên chính nhánh docs này và khớp cùng con số 146 file / 1290 test):
    - `bunx tsc --noEmit` → **exit 0**
    - `bun run verify` → **exit 0** · `131 passed + 15 skipped (146 file)` / `1205 passed + 85 skipped (1290 test)`
    - `bun run ui:gate` → **exit 0** · `85 passed + 2 skipped (87 file)` / `729 passed + 6 skipped (735 test)`
    - `bun run test:db` → **exit 0** · `16 passed (16 file) / 91 test`, DB trắng migrate đủ 18 bản / 127 index
  - `verify` bao gồm `prettier --check`, `eslint`, `vite build`, `scan:secrets` ("4 secret value(s) absent from 266 file(s)") và `vitest`.
  - Cây hợp sau khi merge #174 vẫn giữ #177/#179: `livePreviewsRef` 5 chỗ, `removeImage` 2 chỗ — tức bản #174 này không ăn mất hai PR trước.
  - Ghi chú vận hành: `test:db` cần container `qc-pg-test` sống (đã `Exited` từ trước, phải `docker start` rồi chờ `pg_isready`). Không phải vấn đề của code, nhưng ai chạy gate trên máy khác phải dựng DB trước.

---

## Phase 12: Storefront Public API (namespace `storefront.*`) — Contract-First oRPC [PRIORITIZED FAST-TRACK]

> **Context & Fast-Track Directive**: Prioritized to run ahead of Phase 9–11 to unblock the external storefront web application (`aodai-shop` built on TanStack Start + oRPC 1.15.0).
> **Execution Directives & Constraints**:
>
> - Branch policy: `feat/phase12-<task>` targeting `dev` integration branch via reviewed PR.
> - oRPC Version: Strictly use oRPC v1 (1.15.0) documentation at `https://v1.orpc.dev`. Do NOT use v2 beta (`https://orpc.dev`).
> - Option Naming Conventions (locked with BA & Chief):
>   1. Contract does NOT hard-code option names or regex rules. Swatch color extraction rule lives strictly on the router: selects option whose `name` matches `/(màu|mau|color|colour)/i` after unaccent and trim; if multiple match, takes smallest `position`; if none, `colors = []`.
>   2. `variants[].optionValues` is `Record<string, string>` where keys are the actual database option names (e.g. `{ "Màu sắc": "Đỏ nhung", "Kích cỡ": "M" }`).
>   3. Seed uses Vietnamese option names `Màu sắc` and `Kích cỡ` with sample values.
> - Availability: `available` is derived from real physical stock in `inventory_levels` (`quantity > 0`).

### [x] TASK-12.1: Pure oRPC Contract Definition & Shared Constants Isolation (S-1) [COMPLETED 2026-11-03]

- **Owner**: Backend
- **Size**: S
- **Dependencies**: Phase 2, Phase 3
- **Files**:
  - Create: `src/orpc/contract/storefront.ts`, `src/orpc/constants.ts`, `src/orpc/__test__/storefront-contract-purity.test.ts`
  - Modify: `src/db/schema.ts`, `src/orpc/schema/product.ts`
- **Description**: Define pure, isomorphic oRPC contract for storefront consumption and isolate shared constants:
  - Create pure contract `src/orpc/contract/storefront.ts` importing strictly `@orpc/contract` (`oc`), `zod`, and local pure `./*` modules. Zero imports from `@/db/*`, `@/lib/*`, `@/env/*`, `process.env`, or `node:*`.
  - Extract `MAX_VARIANTS_PER_PRODUCT` from `src/db/schema.ts` to `src/orpc/constants.ts`; both `src/db/schema.ts` and contract import from there.
  - Export schemas: `StorefrontProductCard`, `StorefrontProductDetail`, `StorefrontCollection`, and contract definition `storefrontContract` with `catalog.list`, `catalog.bySlug`, `collections.list`, `collections.bySlug`.
  - Create contract purity test `src/orpc/__test__/storefront-contract-purity.test.ts` reading source file AST to verify zero forbidden imports or node/env references.
- **Acceptance Criteria**:
  - `src/orpc/contract/storefront.ts` has zero server dependencies and can be safely copied to external frontend repository.
  - Purity test passes with 0 violations.
- **Gate**: `bun run test src/orpc/__test__/storefront-contract-purity.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-03)**:
  - PR #121 (`2f48c9a`) merged into `dev`.
  - Contract AST purity verified across 7 unit tests with 5 mutation checks (fails on db, process.env, node:fs, export re-export, dynamic import).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 83 passed + 8 skipped (91 files) / 752 passed + 40 skipped).

### [x] TASK-12.2: Storefront Public Router Implementation & Data Sanitization (S-2) [COMPLETED 2026-11-03]

- **Owner**: Backend
- **Size**: M
- **Dependencies**: TASK-12.1, TASK-12.3, TASK-12.4, TASK-12.6
- **Files**:
  - Create: `src/orpc/router/storefront.ts`, `src/orpc/__test__/storefront.test.ts`, `src/orpc/__test__/storefront.db.test.ts`
  - Modify: `src/orpc/router/index.ts`
- **Description**: Implement `storefrontContract` using `implement(storefrontContract)` mounted under `storefront` key at `/api/rpc/storefront/...`:
  - `catalog.list`: public product cards, strictly filtering `products.status = 'active'`, price range `[priceMin, priceMax]`, tags, collection slug, search `q` (escaped ILIKE pattern), and sorting (`newest`, `price-asc`, `price-desc`). Router-side visual swatch color extraction rule: inspects options for `name` matching `/(màu|mau|color|colour)/i` after unaccent/trim; if multiple match, picks lowest `position`; returns `colors: []` if no match.
  - `catalog.bySlug`: full product detail by `slug`. Throws typed 404 `NOT_FOUND` if product is missing or inactive. Options sorted by `position`. Variants include `optionValues` map (`Record<string, string>` using actual DB option names). Media sorted by `position`.
  - `collections.list`: published collections (`collections.isPublished = true`).
  - `collections.bySlug`: published collection with paginated product cards (manual collections ordered by `collection_products.position`; smart collections evaluated via `buildSmartCollectionWhereClause`).
  - Data Sanitization: strictly excludes internal fields (`costPrice`, `barcode`, `sku`, `vendor`, `weight`, staff/store internals). Asserted via Vitest `Object.keys()`.
- **Acceptance Criteria**:
  - Draft and archived products, and unpublished collections, are completely inaccessible.
  - No internal or financial fields are exposed in response bodies.
  - Router swatch rule correctly handles size-only products (`colors: []`), unaccented names, and position tie-breaks.
- **Gate**: `bun run test src/orpc/__test__/storefront.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-03)**:
  - PR #121 (`2f48c9a`) merged into `dev`.
  - 28/28 behavioral checks verified on real RPCHandler and live PostgreSQL clone: active-only filter, price sorting across multi-variants, manual collection order, pagination, and zero internal data leaks.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 83 passed + 8 skipped (91 files) / 752 passed + 40 skipped).

### [x] TASK-12.3: Server-to-Server Authentication Middleware & RPCHandler Verification (S-3) [COMPLETED 2026-11-03]

- **Owner**: Backend & QC
- **Size**: S
- **Dependencies**: Phase 1
- **Files**:
  - Modify: `src/env/server.ts`, `.env.example`, `src/orpc/procedure.ts`
  - Create: `src/orpc/__test__/storefront-auth.test.ts`
- **Description**: Server-to-server API key authentication middleware:
  - Add `STOREFRONT_API_KEY` (string, min 32 characters) to `src/env/server.ts` and document in `.env.example`.
  - Create `storefrontProcedure` middleware reading `x-storefront-key` from `context.headers` and verifying in constant time via `crypto.timingSafeEqual`. Missing or invalid key throws typed 401 `UNAUTHORIZED`.
  - Integration test via `RPCHandler` asserting real HTTP request behavior: 401 without header, 401 with wrong key, 200 with valid key.
- **Acceptance Criteria**:
  - Constant-time comparison eliminates timing side-channel attacks.
  - Unauthorized requests are rejected immediately at the procedure boundary.
- **Gate**: `bun run test src/orpc/__test__/storefront-auth.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-03)**:
  - PR #121 (`2f48c9a`) merged into `dev`.
  - 6 auth test cases passed on live HTTP handler: missing key returns 401, invalid key returns 401, valid key returns 200.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 83 passed + 8 skipped (91 files) / 752 passed + 40 skipped).

### [x] TASK-12.4: Variant ↔ Option Value Many-to-Many Schema & Backfill (S-4) [COMPLETED 2026-11-03]

- **Owner**: Backend
- **Size**: M
- **Dependencies**: Phase 2
- **Files**:
  - Create: `drizzle/0012_orange_the_executioner.sql`, `src/db/backfill-variant-options.ts`, `src/orpc/__test__/variant-option-values.test.ts`
  - Modify: `src/db/schema.ts`, `src/orpc/router/products.ts`, `src/orpc/router/storefront.ts`, `src/orpc/__test__/storefront.db.test.ts`
- **Description**: Relational join table for variant option value links:
  - Table `product_variant_option_values` (`variant_id uuid`, `option_value_id uuid`, composite PK, cascade delete) with foreign keys to `product_variants` and `product_option_values`.
  - Drizzle migration `drizzle/0012_orange_the_executioner.sql`.
  - `createProduct` and `updateProduct` procedures persist relations atomically in transaction; fail-closed 422 guard if `options` changed without `variants` (PR #125).
  - Completely dropped legacy `resolveVariantOptionValues` from `src/orpc/router/storefront.ts`: `catalog/bySlug` reads directly from relational junction table.
  - Idempotent backfill script `src/db/backfill-variant-options.ts` (`onConflictDoNothing()`, warning log for unmatched titles without throwing).
- **Acceptance Criteria**:
  - Migration executes cleanly on fresh DB and upgrade from 0011 with existing legacy data.
  - Backfill executes idempotently (0 new rows on re-run).
  - Querying variant option values returns exact relational links without string parsing.
- **Gate**: `bun run verify && bun run test:db` (Exit code: 0).
- **Verification Evidence (2026-11-03)**:
  - PR #124 (`34a88ba`) and PR #125 (`7b05896`) merged into `dev`.
  - Both migration paths verified: fresh DB (13 migrations) and upgrade from 0011 preserving legacy variant data.
  - Backfill idempotency verified: 4 created on first pass, 0 on second pass; warning log on unmatched variant.
  - Relations verified via live procedure: create links properly, update reconciles links and drops obsolete values, zero orphan links.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 84 passed + 8 skipped (92 files) / 761 passed + 41 skipped), `bun run test:db` (Exit 0, 41 passed on live PostgreSQL clone).

### [x] TASK-12.5: Public Media URL Accessibility Audit (S-5) [COMPLETED 2026-11-03]

- **Owner**: DevOps & Backend & QC
- **Size**: S
- **Dependencies**: Phase 2
- **Files**:
  - Modify: `docs/media-storage.md`
- **Description**: Audit and confirm public client accessibility of media assets under option (a):
  - Architecture Decision (a): Storefront consumers (`StorefrontProductCard.thumbnailUrl` và `StorefrontProductDetail.media[].url`) sử dụng trực tiếp URL S3 gốc từ `product_media.url` (`${endpoint}/${bucket}/${key}`) và `collections.image_url`. Phương án (b) route proxy không merge, nhánh `feat/storefront-media-proxy` được lưu giữ dự phòng cho CDN/private streaming sau này.
  - Key Construction: Key upload hoàn toàn do server dựng (`products|collections/<id>/<uuid>-<file>`) với giới hạn 10MB và ép đúng MIME type; ký tự traversal `../` được làm sạch triệt để; `scope` lạ bị chặn với 400 `BAD_REQUEST`.
  - Public Read Verification: Kiểm chứng thực tế qua request ẩn danh (không cookie, không credential): `web_fetch` tải trực tiếp object trả về `direct: image/png 66B`. Cả `catalog.bySlug` và `catalog.list` trả đúng URL S3 gốc.
  - Ghi nhận 2 khoản chưa đóng trong Technical Debts Registry: (1) policy bucket hiện đang phủ `assets/*` (chờ owner siết ở Neon console), (2) cú POST multipart presigned fields từ browser chưa được chứng minh do sandbox egress proxy chặn (sẽ verify trên Coolify).
- **Acceptance Criteria**:
  - URL media đọc ẩn danh trực tiếp trả về 200 với MIME type `image/*`.
  - Server-side key generation ngăn chặn ghi ngoài phạm vi `products/` và `collections/`.
- **Gate**: `web_fetch` trả về `direct: image/png` và `bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-03)**:
  - QC verified 8/8 behavioral checks: URL S3 gốc trả về `direct: image/png 66B` không cần auth/cookies; path traversal bị sanitize (`../../private/evil.png` -> `products/...-____private_evil.png`); scope lạ trả 400.

### [x] TASK-12.6: Real Inventory Stock Availability Interop (S-6) [COMPLETED 2026-11-03]

- **Owner**: Backend
- **Size**: S
- **Dependencies**: Phase 4
- **Files**:
  - Modify: `src/orpc/router/storefront.ts`
  - Create: `src/orpc/__test__/storefront.db.test.ts`
- **Description**: Calculate real-time physical stock availability for storefront queries:
  - Derive `available = exists(inventory_levels where variant_id and quantity > 0)`.
  - Product card: `available = true` if any variant has positive inventory across any active warehouse.
  - Product detail: each variant returns its real-time `available: boolean`.
- **Acceptance Criteria**:
  - Variants with 0 quantity or missing inventory levels return `available = false`.
  - Variants with positive stock return `available = true`.
- **Gate**: `bun run test src/orpc/__test__/storefront.db.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-03)**:
  - PR #121 (`2f48c9a`) merged into `dev`.
  - Live PostgreSQL tests in `src/orpc/__test__/storefront.db.test.ts` confirm `available` accurately reflects positive inventory in `inventory_levels` without static hardcoding.
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 83 passed + 8 skipped (91 files) / 752 passed + 40 skipped).

### [x] TASK-12.7: Staging Áo Dài Catalog Seed Data (S-7) [COMPLETED 2026-11-03]

- **Owner**: Backend & QC
- **Size**: S
- **Dependencies**: TASK-12.2, TASK-12.4, TASK-12.6
- **Files**:
  - Create: `src/db/seed-catalog.ts`, `src/db/__test__/seed-catalog.test.ts`
  - Modify: `src/db/seed.ts`, `src/db/__test__/seed.db.test.ts`
- **Description**: Seed representative Vietnamese Áo Dài products for staging storefront testing:
  - Products: 3 active Áo Dài products (`Áo Dài Truyền Thống`, `Áo Dài Cách Tân`, `Áo Dài Gấm`).
  - Option names: `Màu sắc` (values: `Đỏ nhung`, `Xanh ngọc`, `Trắng sen`) and `Kích cỡ` (values: `S`, `M`, `L`, `XL`), 36 variants với SKU duy nhất (`ADTT-*`, `ADCT-*`, `ADG-*`).
  - Variants liên kết với option values qua bảng nối `product_variant_option_values`.
  - Tồn kho dương (25 units/product) tại kho active, ghi ledger `inventory_adjustments` (`received`), `available` trên storefront trả về `true`.
  - Media URLs: ảnh placeholder dùng chung đã kiểm chứng qua `web_fetch` trả `image/jpeg` (77KB - 212KB) với ít nhất 2 ảnh/sản phẩm (thumbnail và hover).
  - Published collection: `Bộ Sưu Tập Áo Dài Tết` (`ao-dai-tet`), `is_published: true`.
  - Tính idempotent: chạy `seed()` nhiều lần liên tiếp không sinh trùng bất kỳ bản ghi nào.
- **Acceptance Criteria**:
  - `bun run db:seed` executes cleanly.
  - Storefront catalog list and detail queries return complete Áo Dài products with color swatches, size options, and active stock.
  - Seed script is strictly idempotent.
- **Gate**: `bun run test src/db/__test__/seed-catalog.test.ts && bun run verify` (Exit code: 0).
- **Verification Evidence (2026-11-03)**:
  - PR #127 (`559ca11`) merged into `dev`.
  - 8 placeholder image URLs verified via `web_fetch` (direct: image/jpeg).
  - Seed catalog tests pass (128 lines unit test, 127 lines DB test).
  - Gate: `bunx tsc --noEmit` (Exit 0), `bun run verify` (Exit 0, 85 passed + 8 skipped (93 files) / 768 passed + 42 skipped), `bun run ui:gate` (Exit 0, 56 passed + 2 skipped (58 files) / 452 passed + 6 skipped), `bun run test:db` (Exit 0, 42 passed across 8 test files).

---

## Phase 13: Shared Image Select & Product Gallery Rework [COMPLETED — 5/5; TASK-13.5 merged #188 2026-11-23]

> **Working agreement (2026-11-11)**: only the user merges into `master`. The team opens PRs into `dev` and leaves release PRs for the user.
> **Storage constraint**: the object-storage key is full-bucket (DevOps verified with real credentials: `ListBucket` / `PutObject` / `DeleteObject` all succeed outside the three prefixes). Prefix scoping and delete authorisation therefore live **only** in app code — there is no IAM safety net.

### [x] TASK-13.1: Media library server — list + delete with strict key guard [COMPLETED 2026-11-11]

- **Owner**: Backend
- **Size**: M
- **Dependencies**: None
- **Files**:
  - Create: `src/orpc/media-storage.ts`, `src/orpc/media-references.ts`, `src/orpc/schema/media.ts`, `src/orpc/__test__/media.test.ts`
  - Modify: `src/orpc/router/media.ts`, `src/hooks/use-media-upload.ts`
- **Description**: `media.listObjects` (prefix built server-side from the scope, `NextContinuationToken`, limit ≤ 200) and `media.deleteObject` (URL → key, validated absolutely before any S3 call). Reference check across the four real columns — `product_media.url`, `collections.image_url`, `campaign_banners.desktop_image_url`, `campaign_banners.mobile_image_url`. Note `products` has **no** `image` column; the one at `schema.ts:187` belongs to `user`. Delete RBAC mirrors upload: `canMutateCatalog` for catalog scopes, `canAccessModule(role,"campaigns")` for banners.
- **Acceptance Criteria**:
  - Malformed keys are rejected before the S3 client is touched; `DeleteObjectCommand` has exactly one call site and is fed only by a parsed key.
  - A referenced URL returns `409 MEDIA_IN_USE` with `usage[]`.
  - The 4-role × 3-scope RBAC matrix is covered by tests.
- **Gate**: `bun run verify` (Exit 0) + real-bucket verification by DevOps.
- **Verification Evidence (2026-11-11)**:
  - PR #185 squashed as `3cab996`.
  - QC found a data-loss blocker at review: query-string/fragment variants (`?v=2`, `#x`, trailing space, upper-case host, `%2E`, encoded entity) bypassed the reference check and deleted a referenced object. Fixed in `b316429` by checking **both** the canonical URL (`buildMediaUrl(parsed.key, config)`) and the raw URL, with 6 regression variants; QC re-ran the probes and mutation-tested the guard (removing either side turns tests red).

### [x] TASK-13.2: ImageSelect field + library dialog, wired into collection & banner [COMPLETED 2026-11-11]

- **Owner**: Frontend & Designer
- **Size**: L
- **Dependencies**: TASK-13.1
- **Files**:
  - Create: `src/components/media/image-select.tsx`, `src/components/media/image-select-dialog.tsx`, `src/components/media/image-library-grid.tsx`, `src/hooks/use-media-library.ts`
  - Modify: `src/features/collections/editor-form.tsx`, `src/features/campaigns/components/banner-dialog.tsx`, `src/i18n/locales/{vi,en}.json`
- **Description**: A controlled field (`value`, `onChange`, `onBlur`, `name`, `readOnly`, `disabled`, `disabledReason`, `error`) that drops into react-hook-form like any input, plus a picker that reuses `useMediaUpload` + `compressImageFile` instead of re-implementing upload.
- **Acceptance Criteria**:
  - Remove detaches only and never deletes from the bucket.
  - Deleting from the library requires confirmation and surfaces `409` with the places in use.
  - Missing storage keeps the picker readable but blocks writes (fail-open to view, fail-closed to write).
- **Gate**: `bun run verify` (Exit 0) and `tsc --noEmit` (Exit 0) on the PR head.
- **Verification Evidence (2026-11-11)**: PR #186 squashed as `507d29a`. QC verified on the exact head `094e946` (ancestry of `3cab996` confirmed, `tsc` 0, new guards mutation-tested) after rejecting an earlier head whose `tsc` could not be reproduced from the PR itself.

### [x] TASK-13.3: Upload no-op — live `FileList` reset [COMPLETED 2026-11-11]

- **Owner**: Frontend & QC
- **Size**: S
- **Dependencies**: TASK-13.2
- **Files**:
  - Modify: `src/components/media/image-select-dialog.tsx`
  - Create: `e2e/media.spec.ts` (opt-in `E2E_MEDIA=1`)
- **Description**: `onChange` read `event.target.files` and then set `event.target.value = ""`. `FileList` is live, so the spread inside `handleFiles` saw zero files: no presign request, no upload, nothing on screen. Fixed by snapshotting the array before resetting; the handler now takes `readonly File[]`.
- **Acceptance Criteria**: Selecting a file uploads it and selects it; a regression test uses a genuinely live `FileList`; e2e covers upload on collection and banner.
- **Gate**: `bun run verify` (Exit 0) + e2e green twice in a row on the same scratch DB.
- **Verification Evidence (2026-11-11)**: PR #187 squashed as `537bb4e`; QC confirmed 2/2 upload cases green on the PR head before merge.

### [x] TASK-13.4: Multi-image gallery, merged popup, dnd-kit grid [COMPLETED 2026-11-12]

- **Owner**: Frontend, Designer & QC
- **Size**: L
- **Dependencies**: TASK-13.1, TASK-13.2
- **Files**:
  - Create: `src/components/media/image-multi-select.tsx`, `src/components/media/image-select-types.ts`, `src/components/__test__/image-multi-select.test.tsx`
  - Modify: `src/components/media/image-select-dialog.tsx`, `src/components/media/image-select.tsx`, `src/features/products/editor.tsx` + both product routes, i18n
  - Delete: `src/components/media/media-uploader.tsx` and its test (superseded)
- **Description**: Replace the old gallery with `ImageSelect multiple`. One merged popup, no tabs: a single `flex justify-between` row with the search input on the left and one Upload button on the right; the image list below loads infinitely on scroll (`IntersectionObserver`, with the manual button kept as the keyboard fallback). Tiles carry only **★ top-left** (move-to-front; index 0 is primary) and **✕ top-right** (detach only, never deletes from the bucket), with the drag grip bottom-right. Ordering uses `@dnd-kit/react@0.5.3` + `@dnd-kit/helpers` (`DragDropProvider`, `useSortable`, `move()`), not the legacy `@dnd-kit/core`. Multi-file upload appends every URL in order and reports files skipped past `max = 20`.
- **Acceptance Criteria**:
  - `position` = array index on create and edit; the first image is the primary; no separate `primary` flag anywhere.
  - Multi-file upload selects every uploaded image unless the cap is hit.
  - Pointer drag, keyboard reorder (Space/→/Space) and Esc-cancel work; mobile reorders by long-pressing the grip.
  - No behaviour is lost from the deleted uploader: BUG-4 (URL reaches the form), primary promotion on removal, upload failure + retry, blob-URL revocation.
- **Gate**: `bun run verify` (Exit 0), `tsc --noEmit` (Exit 0), e2e gallery green twice on the same scratch DB.
- **Verification Evidence (2026-11-12)**: PR #190 squashed as `7cc428a` after QC signed head `7ab3865`. The gallery e2e passed 5/5 twice in a row on the same scratch DB (the keyboard step needs a 500 ms settle after a pointer drag — dnd-kit's `KeyboardSensor` will not start before the drag feedback finishes), `tsc` 0, full unit 1315+ pass. The merged `dev` tree was re-verified afterwards (verify + `test:db` + e2e). Non-blocking follow-ups kept for Phase 15: `DragOverlay` hard-codes `w-24` instead of measuring `source.shape`, and the mobile long-press path has no e2e.

### [x] TASK-13.5: Release `dev` → `master` and deploy [COMPLETED 2026-11-23]

- **Owner**: Chief (opens PR) / **user (merges)**
- **Size**: M
- **Dependencies**: TASK-13.1 … TASK-13.4
- **Files**: none (release only)
- **Description**: PR #188 carries `dev` → `master` and stays open for the user; nobody on the team merges into `master`. The first attempt showed `dirty` because `master` holds the squashed release `#111` (`4d31a98`) parallel to `dev`'s own history. PR #189 merged `master` into `dev` with `-X ours` (tree identical to `dev`, `git diff` empty), so the release PR now shows only the real delta (28 files at the time of writing).
- **Acceptance Criteria**:
  - The release PR is `CLEAN/MERGEABLE` and is merged **by the user**.
  - After merge: `bun run db:migrate` against the production `DATABASE_URL`, then deploy `shop-admin` on Coolify manually (webhook auto-deploy is off because the repo uses a deploy key).
- **Gate**: production app answers `HTTP 200` after deploy and migrations report nothing pending.
- **Verification Evidence (2026-11-23/24)**:
  - `#188` merged **by the user** on 2026-11-23T00:37Z → `master` `1336cb3`; the release build was live on Coolify and prod answered `/sign-in` **200** and `/api` **200** (that build still served the pre-16.3 spec — the 163-path `bearerAuth` document — which is exactly what `#252` later replaced).
  - Production `db:migrate` is the operator's step: the bot environment has no production `DATABASE_URL`, so it is **not asserted** here; the release range carried migration `0018_enable-unaccent.sql`.
  - The follow-up release (`#252`, 2026-11-24) delivered TASK-16.3–16.5 to prod; the deploy + smoke evidence lives in TASK-16.2.
- **Post-release follow-ups**:
  - Open the PR for the QC e2e spec (`qc/media-e2e` @ `ace5cf5`) and rebase the S3 IAM/CORS docs PR #184.
  - `media.delete.success` is never shown; no focus move after a delete.
  - The `409` panel prints only `label`, so two identically named records are indistinguishable — add the record type.
  - `buildMediaUrl` returning `null` silently falls back to a raw-only reference check; it should throw.
  - The reference check compares URL **strings**; compare parsed **keys** to survive a legacy/CDN base.
  - Production env still misses `VNPAY_TMN_CODE` / `VNPAY_HASH_SECRET` / `VNPAY_URL` and `STOREFRONT_API_KEY`.
  - Orphan-image sweep for uploads abandoned mid-form (phase 2); banner `entityId` still not passed.

---

## Phase 14: Full SSR Data Loading (route loader prefetch) [COMPLETED 2026-11-12]

### [x] TASK-14.1: Prefetch every route query in its loader so pages render server-side [COMPLETED 2026-11-12]

- **Owner**: Frontend & QC
- **Size**: L (mechanical, but touches every screen)
- **Dependencies**: none — independent of the Image Select work
- **Files**: every `src/routes/_authed.admin*.tsx` that renders a query
- **Description**: Audit on 2026-11-12 found **0 of 19** admin route files with a `loader` or any `ensureQueryData` / `prefetchQuery` (checked by grepping `loader:` and the prefetch helpers across `src/routes/_authed.admin*.tsx`). Consequence: every screen ships its skeleton in the SSR HTML and only fetches data after hydration — the page is not really server-rendered, which is what the user observed on `_authed.admin.products`.
  Add a `loader` to each route that calls `queryClient.ensureQueryData(...)` for the queries that route renders, using the same options factory from the feature's `query.ts`. Where the query input comes from `validateSearch` (`?q`, `?page`, filters), wire `loaderDeps` so the loader re-runs when the URL changes. Keep `useQuery` in the component: it reads the cache the loader filled, so hydration does not refetch.
- **Acceptance Criteria**:
  - The server-rendered HTML of each admin route contains real rows/labels, not only skeleton markup.
  - URL-driven queries rerun on search-param change and do not double-fetch on first hydration.
  - Mutation invalidation still works — the cache keys are unchanged, only pre-filled.
  - Route files stay thin: no domain logic, query options still owned by each feature's `query.ts`.
  - If a query deliberately stays client-only (auth-dependent or interactive), the route says so in a comment; silence is not allowed.
- **Gate**: `bun run verify` (Exit 0), plus an SSR test that renders at least the products list with `renderToString` and asserts real data appears in the markup, plus a manual `curl` of a built server showing rows in the HTML.
- **Verification Evidence (2026-11-12)**:
  - **The blocker that made the prefetch worthless was the guard, not the routes.** `src/routes/_authed.tsx` decided sign-in/forbidden/content from `useQuery(staff.me)`, and plain `useQuery` does not run on the server, so the SSR HTML was `ShellSkeleton` and the `<Outlet />` never rendered. The layout now prefetches `staff.me` in its loader (best effort: a missing session still falls through to the guard's `auth-required`, not the router error boundary). Verified against a built server: `/admin/products` now returns the shell **and** the page.
  - **Route loaders** — 16 of the 19 `_authed.admin*.tsx` files that render a query got `loaderDeps` + `loader` calling `context.queryClient.ensureQueryData(<feature factory>)`; the three form routes (`collections_.new`, `customers_.new`, `discounts_.new`) render no query and need none. Detail routes (`$collectionId`, `$customerId`, `$discountId`, `$orderId`, `$productId`) prefetch from `params`, so they re-run on navigation without a dependency.
  - **URL state** — list routes pass their whole `search` through `loaderDeps`, so a filter/page change re-runs the loader; a repeat visit is served from the cache (no double fetch: the cache arrives filled from SSR and is fresh for `staleTime: 30s`).
  - **Client-only queries, in code comments**: `campaigns.get` (its `enabled` flag is the dialog target, i.e. local state) and `campaignBanners` (only on `?tab=banners`, because `ensureQueryData` ignores `enabled` — prefetching it unconditionally would fetch what the component deliberately does not ask for).
  - **`src/lib/route-prefetch.ts`** — one shared `prefetchRouteQuery`: awaits `ensureQueryData` (so the first HTML has the data instead of a streamed skeleton) and swallows a failure, because each screen already owns its error/forbidden state; letting the error escape would replace `BackendErrorCard`/`ForbiddenCard` with the router's error boundary.
  - **Query ownership** — new factories in the feature `query.ts` instead of inline inputs: `productDetailQueryOptions`, `collectionDetailQueryOptions`, `discountDetailQueryOptions`, `inventoryLocationsQueryOptions` (the last one is now reused by the inventory grid, `products_.new` and `orders_.$orderId`).
  - **Tests** — `src/lib/__test__/route-prefetch.test.ts` (3: fills the cache, swallows failure while caching the error, does not refetch a fresh entry) and `src/test/ssr-prefetch.test.tsx` (2: the products route **loader** fills the exact key `productsListQueryOptions` reads, then `renderToString` contains the row title/SKU; a second loader run returns the same cache object instead of fetching again).
  - **Gate** — `bun` is not on `PATH` in this workspace, so `bun run verify` was run command for command with the local binaries: `prettier --check .` → clean, `eslint` → 0 errors (1 pre-existing `no-shadow` warning in `src/features/orders/__test__/model.test.ts`), `vite build` → success, `node scripts/scan-secrets.mjs` → PASSED (284 files), `vitest run` → 134 files / 1320 tests passed; the only failure is `src/test/timezone.test.ts`, which spawns `bun` (`spawnSync bun ENOENT`), i.e. the same missing binary, not a code failure. `tsc --noEmit` → clean.
  - **`curl` against the built server** (`node .output/server/index.mjs`, real Neon DB, signed-in owner, 2026-11-12): `/admin/products` → 200 with a real `<td>` (image, `ao dau inter miami`, `S-M-M-DO-S`) in the HTML; `/admin/products/1407be59-…` → 200 with `value="ao dau inter miami"` in the title input; all 10 list routes → 200 with their `data-testid="…-page"` and no error boundary; the 3 form routes and the 4 detail routes with a fake id → 200 (no crash). `loaderDeps` proven on the wire: `?status=draft` renders the row, `?status=active` does not.
  - **Found during verification, not fixed (out of scope, FE bug report)**: `products.listProducts` answers **500 INTERNAL_SERVER_ERROR** whenever `q` is non-empty — reproducible with a direct RPC call (`POST /api/rpc/products/listProducts`, body `{"json":{"page":1,"limit":50,"status":"all","q":"ao"}}`) while `q: ""` returns the row, and the equivalent raw SQL (title `ILIKE` OR the variant-SKU `EXISTS`) runs fine in Postgres. Consequence: `?q=` on the products screen renders the error/empty state even though the loader now runs server-side. Handed to the bug backlog for Backend.

---

## Phase 15: Quality Hardening, Edge-Case Safety & Bug Backlog [COMPLETED 2026-11-16]

> **Working agreement (2026-11-12)**: Each task is sized for a single automated scheduler slot (11:00 / 17:00 / 23:00 UTC+7).
> Tasks are executed strictly sequentially. Each task must have a verifiable CLI/evidence gate before merge.

#### Slot plan (owner: Chief, set 2026-11-12)

Each scheduler slot closes **one band of work**, not the whole phase. Work in flight at a slot boundary finishes first; a new slot never opens a task while the previous band is still in gate. One task per person per slot. Band order is fixed here; the clock times come from the schedule configuration.

| Band | FE Dev                                       | BE Dev                                     | QC                                                    |
| ---- | -------------------------------------------- | ------------------------------------------ | ----------------------------------------------------- |
| 1    | 15.11 (`h1` on 7 routes)                     | 15.10 (payment config owner-only)          | gate 15.11 + 15.10                                    |
| 2    | 15.12 (Settings tabs 390px)                  | 15.2a (bare-key guard + 409 `entityType`)  | gate 15.12 + 15.2a                                    |
| 3    | 15.13 (dialog focus trap)                    | 15.2c (`sweep-orphan-media`, dry-run)      | gate 15.13 + 15.2c                                    |
| 4    | 15.2b (render `entityType` in the 409 panel) | —                                          | gate 15.2b                                            |
| 5    | 15.3 (DragOverlay + focus after delete)      | —                                          | 15.4 (mobile touch e2e spec)                          |
| 6    | —                                            | —                                          | 15.4 sweep @390, close 15.5                           |
| 7    | 15.16 (target-picker timeout)                | —                                          | 15.15 (opt-in specs)                                  |
| 8    | —                                            | —                                          | re-run opt-in suite, close 15.5                       |
| 9    | —                                            | —                                          | DevOps: 16.1 env audit (after Phase 15)               |
| 10   | 15.19 (order detail @390 overflow)           | —                                          | 15.20 (detail screens swept with data)                |
| 11   | —                                            | —                                          | re-run `pages.spec.ts` + full gate, release readiness |
| 12   | —                                            | 16.3 (oRPC OpenAPI + Scalar)               | gate 16.3                                             |
| 13   | —                                            | 16.4 (per-path OpenAPI security)           | gate 16.4                                             |
| 14   | —                                            | 16.5 (shipping validation status)          | gate 16.5                                             |
| 15   | —                                            | 17.1 (classic Swagger UI, storefront only) | gate 17.1                                             |

Rules that keep the bands honest:

- A task leaves `[~]` only when its PR is merged **and** the flag flips in the same PR (this file drifted three times: TASK-13.4, TASK-15.1/15.6/15.9 and TASK-15.7/15.8/15.14).
- If a band's task is not finished, the next slot finishes it — it does not start the following band.
- `TASK-15.5` is the umbrella; it closes when 15.2a/b/c, 15.3, 15.4 and 15.6–15.14 are all merged.
- `TASK-16.2` stays blocked on the user (its storefront leg needs the `TASK-16.1` keys); the scheduler never picks it up. `TASK-13.5` closed with `#188`.
- Bands 7–9 were reordered 2026-11-14 after the band 6 re-verify filed two blockers: band 7 fixes them (`15.16` flaky unit test, `15.15` opt-in specs against the SSR-prefetch architecture), band 8 re-runs the opt-in suite and closes `TASK-15.5`, and band 9 runs the `TASK-16.1` env audit only once Phase 15 is complete (its declared dependency).
- Bands 10–11 are the pre-release QA gate requested on 2026-11-20: band 10 fixes the one defect the per-page sweep found (`15.19`) and closes its coverage gap (`15.20`); band 11 re-runs `e2e/pages.spec.ts` plus the full gate. The release PR (`#188`) merges only after band 11 is green and `TASK-16.1` is `[x]`.
- Band 12 was added 2026-11-23 for the user's oRPC OpenAPI/Scalar request; `#188` merged before it landed, so it ships in the next release, and it does not block the release gate by itself.
- Band 13 was added 2026-11-23 from the band 12 gate: QC's one Low finding on `#245` is a docs-usability defect (Scalar preselects the wrong auth scheme on storefront paths), not a release blocker. It is filed as `TASK-16.4` and runs in the next slot.
- Band 14 was added 2026-11-23 from the band 13 gate: `VALIDATION_FAILED` is missing from oRPC's status table, so the two shipping-rate validation throws reach the client as 500. Filed as `TASK-16.5` (Low, Backend) and delivered 2026-11-23 in `#249`; it was not a release blocker.
- Band 15 was added 2026-11-25 at the user's request: a **classic Swagger UI** (Swagger UI, not Scalar) limited to the four `storefront.*` operations, while `/api` keeps the full 161-operation Scalar reference. The user deferred the work to a scheduler slot, so it runs at the next one and blocks nothing else.

### [x] TASK-15.1: Backend search unaccent & SQL safety hardening [COMPLETED 2026-11-12]

- **Owner**: Backend
- **Size**: M (1 slot)
- **Dependencies**: none
- **Files**:
  - Modify: `src/orpc/router/products.ts`, `src/orpc/router/inventory.ts`, `src/orpc/router/collections.ts`, `src/orpc/router/customers.ts`, `src/orpc/router/orders.ts`
  - Create: `src/orpc/__test__/search-unaccent.db.test.ts`
- **Description**:
  1. Search Vietnamese unaccent: Address the issue where searching unaccented queries (e.g. `?q=ao`) fails to match accented database records (e.g. `Áo Dài`). Utilize Postgres `unaccent(lower(...))` or normalization helper so both accented and unaccented inputs match predictably.
  2. SQL safety audit: Refactor `src/orpc/router/inventory.ts:141-150` where `imageUrlSql` embeds external table definitions in raw SQL fragments. Align with parameterized Drizzle `sql` expressions to eliminate regression risks similar to bug #199.
- **Acceptance Criteria**:
  - `products.listProducts({ q: "ao" })` returns records with title `Áo Dài Cách Tân`.
  - Collections, customers, and orders search endpoints handle unaccented queries consistently.
  - `imageUrlSql` in inventory router uses safe parameterized expressions with no raw table string interpolations.
- **Gate**: `bun run verify` (Exit 0) + `bun run test:db` (unaccent tests pass on real Postgres scratch DB).

### [x] TASK-15.2: Media reference-check hardening, 409 conflict detail & orphan cleanup [COMPLETED 2026-11-13]

- **Owner**: Backend & Frontend
- **Size**: M (1 slot)
- **Dependencies**: TASK-15.1
- **Files**:
  - Modify: `src/orpc/media-references.ts`, `src/orpc/media-storage.ts`, `src/components/media/image-select-dialog.tsx`, `src/components/media/image-library-grid.tsx`
  - Create: `scripts/sweep-orphan-media.ts`, `src/orpc/__test__/media-hardening.test.ts`
- **Description**:
  1. Remaining media guard gaps (the key-based comparison and the `buildMediaUrl` throw already shipped in #192 — do **not** rebuild them): block a **bare key + percent-encoded** value (`products/.../photo%2E.webp`, no scheme), which parses to `null` today and therefore escapes the guard; keep the existing behaviour for canonical/raw/parsed-key matches.
  2. Conflict details in 409 response: The `409 MEDIA_IN_USE` error panel currently only renders `label`, making identical titles across different entities indistinguishable. Enhance response payload to include `entityType` (`product`, `collection`, `banner`) and format UI dialog accordingly.
  3. Orphan media cleanup utility: Implement script `scripts/sweep-orphan-media.ts` (dry-run & execute) to scan S3 bucket for objects without DB references older than 7 days.
- **Acceptance Criteria**:
  - Deleting an image in use returns detailed 409 containing both entity type and title.
  - S3 key comparison handles custom endpoint/CDN domains without false negative reference checks.
  - Sweep script correctly identifies unreferenced objects on dry-run without deleting active files.
- **Gate**: `bun run verify` (Exit 0) + unit test covering key parsing variations and conflict formatting.
- **Verification Evidence (2026-11-13, BE Dev — part 1 / TASK-15.2a only)**:
  - Gap: a stored value that is a **bare key, percent-encoded, without a scheme** (`products/<id>/<uuid>-photo%2Ewebp`, and the fully encoded `products%2F<id>%2F...`) failed `MEDIA_KEY_PATTERN` because of the `%`, so `mediaKeyFromStoredUrl` returned `null`, the row never matched the parsed delete key, and the 409 guard let the delete through while the image was still attached. Reproduced by removing the decode pass: the DB test drops from 4 references to 3.
  - Fix (`src/orpc/media-storage.ts`): `mediaKeyFromStoredUrl` now runs one decode pass (`decodeUriOrNull`, the same single pass `parseMediaKeyFromUrl` applies to the delete URL) over the bare candidate before the strict shape check, keeping the raw candidate first so canonical/raw/parsed-key matches behave exactly as in #192. A malformed escape (`%2`, `%zz`) decodes to `null` and stays unmatched; a double-encoded `%252E` is a different object key and also stays unmatched, so the decode cannot invent a key across a traversal (`%2E%2E` after the folder still fails the shape).
  - No behaviour change for the delete URL itself: the caller must still send a full URL inside the configured bucket, so a bare encoded value remains `BAD_REQUEST` (pinned in the new unit test).
  - Key comparison vs custom endpoint/CDN stays false-negative-free: base is ignored (path-style, virtual-host, custom port + path prefix, legacy proxy) and the decoded folder segment is recognised (`%70roducts` → `products`).
  - Tests: `src/orpc/__test__/media-hardening.test.ts` (created — 24 tests: 10 spellings that must parse to the same key, 5 that must stay unmatched, 5 CDN/custom-endpoint regressions, and 4 delete-planner cases proving `deleteObject` is never called and the 409 names the entity); `src/orpc/__test__/media-references.db.test.ts` now stores the bare encoded key in `campaign_banners.mobile_image_url` and still finds all 4 references against real PostgreSQL (3 without the fix). Existing `media.test.ts` (86) untouched and green.
  - Gate measured in the worktree from `origin/dev` `0698bc5`: `prettier --check` clean, `eslint` 0 errors, `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED, `vitest run` all green; `test:db` (media-references) 1/1 against a scratch Postgres.
  - **Not done in part 1 (bands 3/4)**: part 2 (409 `entityType` payload + dialog formatting) and part 3 (`scripts/sweep-orphan-media.ts`); they shipped later as TASK-15.2b (part 2) and TASK-15.2c (part 3).

- **Verification Evidence (2026-11-13, BE Dev — part 3 / TASK-15.2c only)**:
  - Script: `scripts/sweep-orphan-media.ts` (`bun run media:sweep`). Defaults to **dry-run**; `--execute` is required before any `DeleteObject`. Flags: `--execute` / `--dry-run`, `--age-days=<n>` (default 7), `--prefix=products|collections|banners` (normalised, anything else refused), `--limit=<n>` (hard stop so a wrong bucket costs one page), `--json`, `--help`. Unknown flags are rejected, never ignored.
  - Planning lives in `src/orpc/media-sweep.ts` with injected `listObjects` / `deleteObject` / `loadReferencedUrls`, so the whole matrix runs offline. An object is deleted only when **all three** hold: (1) `isStrictMediaKey` — a stray `private/`, folder marker or hand-made name is `outside_scope`; (2) no stored value parses to the same key via `mediaKeyFromStoredUrl` — the same function the 409 guard uses, so a `%2E` / `%2F` / legacy-CDN row protects its object; (3) it has `LastModified` and is strictly older than the threshold — `unknown_age` and `too_recent` keep the object. Listing is paginated (`MaxKeys` 1000) and stops at `--limit` without reading further pages.
  - Reference set: `createDrizzleReferencedUrlLoader` / `loadReferencedMediaUrls` added to `src/orpc/media-references.ts` — one pass over the four media columns (`product_media.url`, `collections.image_url`, both banner columns, `NULL` filtered), returning the stored spellings untouched so parsing stays in one place. No reference logic was re-written.
  - Tests: `src/orpc/__test__/media-sweep.test.ts` (18) — orphan >7d deleted, orphan <7d kept, exactly-at-threshold kept, referenced kept via canonical / bare `%2E` / `%2F` / legacy-CDN spellings, `unknown_age`, `outside_scope`, prefix + limit forwarding, pagination across two pages, dry-run never calls `deleteObject`, execute deletes exactly the dry-run subset, one failed delete does not stop the rest, and the CLI parser (default dry-run, `--execute`, `--dry-run`, prefix validation, positive age/limit, unknown flag, `--help`). `src/orpc/__test__/media-sweep.db.test.ts` (1, real PostgreSQL) — seeds the three tables (encoded collection, legacy-base banner, `NULL` mobile), asserts the loader returns every spelling and the planner protects all three while offering only the true orphan.
  - CLI probe against a stub S3 endpoint (signed `ListObjectsV2`/`DeleteObject`, no real bucket): bucket of 4 objects → dry-run `scanned 4, orphan 1, kept outside_scope=1 referenced=1 too_recent=1`, **zero** DELETE requests; `--execute` on the same listing produced exactly **one** DELETE, for the orphan key and nothing else; `--prefix=private/` exits 1 with the allowed folders; `--help` exits 0; `--json` prints the full plan. Stub server, temp files and probe rows removed afterwards.
  - Gate in the worktree from `origin/dev` `d0c5a35`: `bun run verify` **exit 0** — prettier clean, eslint 0 errors, `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED, **138 files / 1404 tests passed** (21 db files skipped without `QC_TEST_DATABASE_URL`); `bun run test:db` **22 files / 108 tests passed** against a scratch Postgres.
  - **Not done in part 3 (band 4)**: part 2 (409 `entityType` payload + dialog formatting), closed in TASK-15.2b.

- **Verification Evidence (2026-11-13, FE Dev — part 2 / TASK-15.2b, closes the umbrella)**:
  - The payload already carried the kind: `MediaReference` has `type` (`product | collection | banner`), `table`, `field`, `id` and `label`, and the 409 body is `data.usage` (`src/orpc/media-delete.ts:55`). The client mapping never dropped it — `MediaUsageReference.type` is required and `isUsageReference` rejects an entry without a string `type` — so **no server logic was rebuilt** and the wire contract is unchanged.
  - UI (`src/components/media/image-select-dialog.tsx`, `image-delete-in-use`): each row is now `{localized kind} {label}` (kind in the medium weight, label secondary) plus `(desktop)`/`(mobile)` for the two banner columns. Two entities with the same title are distinguishable by kind instead of looking like duplicates; the raw enum is never printed. Rows carry `data-testid="image-delete-usage"` so a test can pin each one.
  - i18n: `media.entity.product|collection|banner` and `media.delete.slot_desktop|slot_mobile` in **vi + en** (`Sản phẩm`/`Danh mục`/`Banner`, `máy tính`/`điện thoại`); `locales.test.ts` parity is green.
  - Grep confirms `image-select-dialog.tsx` is the **only** place that renders `deleteFailure.usage` — no other site leaked the label-only rendering.
  - Tests (`src/components/__test__/image-select.test.tsx`): the product case now asserts `Product · <title>` and that the physical table name is not shown; the banner case asserts both slots (`desktop`/`mobile`); a new case feeds the **same title** as `product`, `collection` and `banner` and asserts three rows, each naming its kind, so a duplicate title cannot be conflated.
  - Gate in this worktree from `origin/dev` `5c8491c`: `prettier --check` clean, `eslint` 0 errors (1 pre-existing warning in `src/features/orders/__test__/model.test.ts`), `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED, `vitest run` **138 files / 1407 passed / 102 skipped / 0 failed**.
  - Umbrella closed: part 1 (TASK-15.2a, #219) + part 3 (TASK-15.2c, #221) are already on `dev`; this PR ships part 2 and flips `TASK-15.2` to `[x]`.

### [x] TASK-15.3: UI Polish: Dynamic DragOverlay dimensions & Focus restoration [COMPLETED 2026-11-14]

- **Owner**: Frontend
- **Size**: M (1 slot)
- **Dependencies**: none
- **Files**:
  - Modify: `src/components/media/image-multi-select.tsx`, `src/components/media/image-select.tsx`
  - Test: `src/components/__test__/image-multi-select.test.tsx`
- **Description**:
  1. DragOverlay dimensions: In `image-multi-select.tsx`, replace the hardcoded `w-24` style on `DragOverlay` with dynamic dimension matching the active tile's actual bounding box or responsive layout token.
  2. Accessible focus restoration: After a user deletes an image via the ✕ button in the multi-select gallery, focus is currently dropped to `document.body`. Implement focus management to shift focus to the nearest adjacent tile or the dropzone button.
  3. Empty & loading states: Verify consistent skeleton and alert styling across light/dark modes.
- **Acceptance Criteria**:
  - DragOverlay preview matches tile aspect ratio and width during drag interactions.
  - Keyboard users retain focus on the previous/next image tile after removing a tile via ✕.
- **Gate**: `bun run verify` (Exit 0) + `src/components/__test__/image-multi-select.test.tsx` passing.
- **Verification Evidence (2026-11-14, FE Dev)**:
  - DragOverlay: the overlay no longer hardcodes `w-24`. On `onDragStart` the field measures the dragged tile (`[data-testid="image-multi-tile-<index>"]`) with `tileBounds` (`getBoundingClientRect`, positive width/height only) and passes that width/height to the overlay `style`; the 1.03 scale and square aspect stay as the design had them. `null` (no layout, e.g. jsdom) keeps the previous responsive fallback, so the overlay never collapses. Measured in a real browser on the product editor with 3 tiles (probe, temp DB): tile `175.6 × 175.6` → overlay `180.9 × 180.9` = exactly the 1.03 scale, instead of the old fixed 96px.
  - Focus restoration: `removeAt` records where focus should go before it calls `onChange` (`-1` when the last tile is removed), and a post-commit effect moves focus there: the tile that slid into the removed slot's drag handle (`image-multi-drag-<index>`, clamped to the new last index) or the add dropzone (`image-multi-add`) when nothing is left. Removing a tile therefore never drops focus to `document.body`; keyboard users continue from the neighbouring tile. Unit tests cover both the remaining-tiles and last-tile cases (asserted with `toHaveFocus`); the browser probe on the same 3-tile product showed `image-multi-drag-1` → `image-multi-drag-0` → `image-multi-add` as tiles were removed.
  - Empty/loading states audited, no change needed: the multi field's empty state is the dashed `image-multi-empty` tile, the picker reuses `Skeleton` / `Empty` / `InlineAlert`, and both components style with the theme tokens (`bg-surface`, `text-fg-secondary`, `border-border`). The only literal colours (`bg-black/25`, `text-white` in `image-select.tsx`) are the hover scrim drawn _over a photo_, which is correct in both themes — no light/dark drift found, so `image-select.tsx` is unchanged.
  - Files: `src/components/media/image-multi-select.tsx` + `src/components/__test__/image-multi-select.test.tsx` (4 new tests: 2 focus, 2 `tileBounds`). Scope stayed inside the task's file list.
  - Gate measured in this worktree from `origin/dev` `7e195d1`: `prettier --check` clean, `eslint` 0 errors (1 pre-existing warning in `src/features/orders/__test__/model.test.ts`), `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED, `vitest run` **138 files / 1411 passed / 102 skipped / 0 failed**; `image-multi-select.test.tsx` 21/21.
  - `TASK-15.3` flipped `[x]` in this PR.

### [x] TASK-15.4: Mobile Responsiveness (390px) & Touch Gestures e2e [COMPLETED 2026-11-14]

- **Owner**: Frontend & QC
- **Size**: M (1 slot)
- **Dependencies**: TASK-15.3
- **Files**:
  - Modify: `src/components/media/image-multi-select.tsx`, `src/features/products/editor.tsx`
  - Create: `e2e/mobile-gallery.spec.ts`
- **Description**:
  1. Touch reordering: the long-press touch path is already the default of `@dnd-kit/react` (see the comment at `src/components/media/image-multi-select.tsx:160`), so this task covers it with an e2e spec rather than wiring a sensor. Only change app code if the spec proves the behaviour is broken.
  2. Responsive audit (390px): Sweep the 19 admin routes and ensure no horizontal overflow, truncated buttons, or unusable dialog drawers at 390px viewport width (iPhone 12/13/14 baseline).
  3. Client-only route documentation: Ensure client-only form routes (`products_.new`, `campaigns`) carry explicit architecture comments confirming intentional omission of SSR loader.
- **Acceptance Criteria**:
  - Mobile drag-and-drop reorders tiles via long-press without triggering native scroll interference.
  - 19 routes load cleanly at 390x844 viewport with 0 horizontal scrollbar.
  - Playwright mobile e2e spec passes consistently.
- **Gate**: `bun run verify` (Exit 0) + `npx playwright test e2e/mobile-gallery.spec.ts` passes (`playwright.config.ts` defines a single `chromium` project, so the spec sets its own mobile viewport — do not add a project name that does not exist).
- **Verification Evidence (2026-11-14, QC)**:
  - `e2e/mobile-gallery.spec.ts` (new, mobile viewport 390×844, `hasTouch`, `isMobile`, own viewport — no extra Playwright project): **4 passed** on `migrate`d PostgreSQL 16 + `seed-real-data.sql` + 3 `product_media` rows for the fixture product.
  - Responsive audit: **19 admin routes** (17 list/form + `orders/$id` + `discounts/$id`) at 390×844 — `document.documentElement.scrollWidth === clientWidth === 390` on **all 19**; no interactive control clipped outside the viewport (controls inside a horizontally scrollable strip are excluded on purpose, e.g. the settings tab strip). Zero deviations, nothing needed fixing.
  - Long-press touch reorder: real CDP touch events on the drag handle (touch hold past the 250ms `@dnd-kit/react` activation delay, then a drag onto the last tile) reorder the gallery for real — `[a,b,c] → [b,c,a]` — with **0 `pointercancel`** during the sequence (pinned in the test). No app code was changed: the behaviour was already correct.
  - Two things the first version of the spec got wrong, fixed here: (1) it dragged before React hydrated (`toHaveCount(3)` matches the SSR markup, so dnd-kit had no listener yet) — `openGallery` now opens/closes the picker once as a reliable hydration probe; (2) it asserted `scrollY` did not change, which conflicts with `dnd-kit`'s autoscroll while a tile is held near the viewport edge — that assertion is gone, and "native scroll is not hijacked" is covered by its own swipe test.
  - Dialog: the media picker at 390×844 stays inside the viewport (x ≥ -1, right edge ≤ 391, height ≤ 844) and Cancel closes it.
  - Native scroll: a quick CDP touch swipe over the gallery **scrolls the page and does not reorder** the tiles.
  - Client-only route documentation: `products_.new` now states what the loader prefetches (warehouse list) and what is deliberately client-only (the whole create draft); `campaigns` already carried that comment for `campaigns.get`.
  - Gate: `bun run verify` exit 0 (prettier/eslint/tsc/build/scan-secrets, unit suite) — see PR.

- **Verification Evidence (2026-11-14, QC — re-verify pass, umbrella stays open)**:
  - Re-verified on `dev` `79c020a` with a real PostgreSQL 16 + `seed-real-data.sql`, default `bun run e2e` and the audit-relevant opt-in specs.
  - **PASS**: default Playwright suite **15 passed / 59 skipped, exit 0**.
  - **PASS** (opt-in, individually, warm server): `headings` 4/4 (15.11), `mobile-overflow` 2/2 (15.6), `mobile-gallery` 4/4 (15.4/15.6 audit + touch), `settings-tabs` 3/3 (15.12), `dialog-focus` 4/4 (15.13), `locale-persistence` 3/3 (15.7/15.8) — 20 of 21 tests green.
  - **PASS** (HTTP probes against the real DB): `createCustomer` `{}` / whitespace-only / `email:""` → `400 BAD_REQUEST` with a field issue and no row; only-email payload → `201/200` created; duplicate email → `409`; `updateCustomer` padding trimmed on write (`"  Nguyễn  "` → `Nguyễn`); clearing the last identifier → `400` and the row unchanged; `addCustomerAddress` trims (`"  123 Lê Lợi  "` → `123 Lê Lợi`); whitespace-only `addressLine1`/`city` → `400` with both field paths and no row (15.9/15.14).
  - **PASS** (HTTP probes): manager `payments/updateMethod` → `403 FORBIDDEN` and the `payment_methods` row hash unchanged; manager `listMethods` → `200`; owner update → `200` (15.10).
  - **FAIL — blockers filed, so the umbrella is NOT closed**:
    - `e2e/real-data.spec.ts` expects a client RPC `200 collections/listCollections` after `page.goto("/admin/collections")`; with the SSR loader prefetch shipped in Phase 14 the list is rendered from the server-prefetched query, so that client call never fires — the assertion is stale (filed as TASK-15.15).
    - The opt-in flow specs (`customers`, `discounts`, `orders`, `inventory`, `menu-actions`) still fail on assertions made immediately after `fill()`/navigation (URL/dialog unchanged) — the known pre-hydration race, not the app behaviour (filed as TASK-15.15).
    - One full `bun run verify` run failed on a flaky unit test (`target-picker.test.tsx` `findByText("Mùa hè")`, 1 s default timeout under 4-worker load); the single file passes 3/3 and a full `vitest run` rerun passed 1411 tests (filed as TASK-15.16).

### [x] TASK-15.5: QC Audit Backlog Remediation [COMPLETED 2026-11-14]

- **Owner**: Frontend & QC
- **Size**: M (1 slot)
- **Dependencies**: TASK-15.1, TASK-15.2, TASK-15.3, TASK-15.4
- **Files**: various across `src/features/` and `src/i18n/`
- **Description**:
  Umbrella for the QC audit. First pass (2026-11-12) loaded all 19 routes at 1440x900 and 390x844 in vi and en on a production build with a scratch DB; the defects it found are filed as **TASK-15.6 … TASK-15.12** and this task now tracks the remainder: dialog focus trap, double-submit, empty/error states under failure injection, and the retest after 15.6–15.12 land.
- **Acceptance Criteria**:
  - TASK-15.6 … TASK-15.12 are closed and re-verified by QC on `dev`.
  - The remaining sweep areas (dialogs, focus trap, double-submit, failure states) are either fixed or filed as new tasks.
- **Gate**: `bun run verify` (Exit 0) + full Playwright test suite passes.

- **Verification Evidence (2026-11-14, QC — band 8, `dev` `b40f6e4`)**:
  - **15.6–15.12 re-verified on `dev`, not trusted from their flags** (band 6, 2026-11-14): the specs behind them are green in the run below, and the behaviour was probed independently — 15.9 `createCustomer` with `{}`, whitespace-only names and `email: ""` → `400` with a field and **no row** (only-email still creates, duplicate email still `409`); 15.14 names trimmed (`"  Nguyễn  "` → `Nguyễn`), address trim, `addressLine1`/`city` whitespace-only → `400` on both paths with the row unchanged; 15.10 a manager calling `updatePaymentMethod` → `403` with the row hash unchanged (manager read 200, owner 200).
  - **Both band 6 blockers landed in band 7**: `TASK-15.15` (opt-in specs vs SSR prefetch) merged as `b40f6e4`, `TASK-15.16` (`target-picker` flake) merged as `50a49c9`.
  - **Gate re-run on this head**: `bun run verify` **exit 0** — 138 files / **1411 passed** / 102 skipped; `bun run test:db` **exit 0** — 22 files / **108 tests** against a scratch PostgreSQL 16 (`QC_TEST_DATABASE_URL`).
  - **Full Playwright suite**, Docker `mcr.microsoft.com/playwright:v1.62.0-noble`, scratch PostgreSQL 16 rebuilt with the agreed recipe (`db:migrate` → sign-up `qc-review@filixer.test` + `probe-menu@filixer.test` → `e2e/fixtures/seed-real-data.sql` → `e2e/fixtures/seed-menu-actions.sql` → three `product_media` rows for product `…501`): `E2E_REAL_DATA=1 … npx playwright test --workers=1` → **63 passed / 11 skipped, exit 0 (5.2m)** over 16 spec files. Per file: smoke 13, customers 11, orders 8, phase-3-shots 5, media 5, discounts 5, mobile-gallery 4, headings 4, dialog-focus 4, settings-tabs 3, locale-persistence 3, inventory 3, mobile-overflow 2, menu-actions 2, real-data 1, backend-error 1. The 12 audit opt-in specs are **50** of those — the same 50 the `TASK-15.15` PR recorded, so the two runs agree.
  - **The 11 skips are opt-in gates, not failures**: each is declared by its own flag (`E2E_BACKEND_ERROR` 1, `E2E_MEDIA` 4, `E2E_FIXTURE`/`E2E_STAFF_STUB` 6); none is a `fixme` left behind by this work.
  - **Failure states under injection**: `E2E_BACKEND_ERROR=1` → `e2e/backend-error.spec.ts` **1/1 pass** — an outage after auth shows the `backend-error` card (not `auth-required`), no flash of an empty shell, and Retry really issues a second `staff/me` probe.
  - **Double submit**: a rapid second Save on the discount editor (forced second click while the first mutation is in flight) produced **one** `discounts/create` request and **one** row in Postgres; `discount-save` is already `disabled` after the first click.
  - **Remaining sweep area filed as a follow-up, not fixed here**: `TASK-15.17` — `e2e/inventory.spec.ts` compares the grid with an API call at `limit: 50` while the UI defaults to `pageSize: 20`, so a dataset that also ran `bun run db:seed` fails `expected 40 / received 20`. The product is right; the spec compares two page sizes. Filing it satisfies the "fixed or filed" clause.
  - **Acceptance criteria**: 15.6–15.12 closed and re-verified on `dev`; dialogs and the focus trap fixed in `TASK-15.13`; double submit and failure states verified above; the one remaining test-only gap filed as `TASK-15.17`.
  - No application code was changed by this task.

### [x] TASK-15.6: Mobile overflow on the product editor at 390px (QC BUG-01) [COMPLETED 2026-11-12]

- **Owner**: Frontend
- **Severity**: High
- **Route**: `/admin/products/$id` (product editor)
- **Repro**: sign in as owner → open any product at 390x844 → the page scrolls horizontally; `document.documentElement.scrollWidth` is **520px** against a 390px viewport. The widest box is a `div.flex.flex-col.gap-4` measured at **504px** inside `div.grid.gap-4.md:grid-cols-[65%_1fr]` (358px) — a variant/field row keeps its desktop width below `md`.
- **Expected**: no horizontal scrolling on any admin route at 390px; the editor rows collapse to one column and inputs shrink to the viewport.
- **Acceptance Criteria**:
  - At 390x844, `/admin/products/$id` has `scrollWidth === clientWidth` (0 horizontal scrollbar).
  - Every root of overflow measured in the QC sweep (`div.flex.flex-col.gap-4`, its `section`, the field `div.group/field`, `label`, `input`) stays inside the viewport.
  - No regression at 1440px: the two-column layout is unchanged.
- **Gate**: `bun run verify` (Exit 0) + a Playwright check that asserts `scrollWidth === clientWidth` on `/admin/products/$id` at 390x844.
- **Evidence (QC, 2026-11-12)**: build production + scratch DB, owner session; measured with `document.documentElement.scrollWidth` and `getBoundingClientRect()` on the widest elements.

### [x] TASK-15.7: Document language is hard-coded to `en` (QC BUG-02) [COMPLETED 2026-11-13]

- **Owner**: Frontend
- **Severity**: Medium (accessibility / SEO)
- **Route**: all pages (`src/routes/__root.tsx:45`)
- **Repro**: request any page — the server renders `<html lang="en">` while the default locale is `vi` (`src/i18n/locale.ts:9`) and the visible content is Vietnamese. Screen readers therefore pronounce Vietnamese text with English phonetics; `document.documentElement.lang` only changes after clicking the VI/EN toggle.
- **Expected**: the document language reflects the active locale (default `vi`), both in SSR output and after a client-side toggle.
- **Acceptance Criteria**:
  - SSR HTML for the default locale has `<html lang="vi">`.
  - Switching to EN updates `document.documentElement.lang` to `en` (already done in the provider) and keeps it after navigation.
  - A test asserts the rendered document language for the default locale.
- **Gate**: `bun run verify` (Exit 0) + a test asserting the server-rendered `lang` attribute.

### [x] TASK-15.8: Language choice resets on reload and full navigation (QC BUG-03) [COMPLETED 2026-11-13]

- **Owner**: Frontend
- **Severity**: Medium
- **Route**: all pages (`src/i18n/context.tsx:33`)
- **Repro**: open `/admin`, click **EN** (header pill) → UI switches to English → reload the page (or follow a full page navigation): the UI is Vietnamese again. Locale lives only in React state (`useState(DEFAULT_LOCALE)`), nothing is persisted, so every SSR document starts as `vi`.
- **Expected**: the chosen language survives reloads, full navigations and new tabs, the same way a normal locale preference does.
- **Acceptance Criteria**:
  - Choosing EN and reloading keeps the UI in English.
  - The preference is stored in a cookie or `localStorage` and read on the server so SSR renders in the chosen language (no flash of Vietnamese).
  - A test covers persistence (storage read/write) and the SSR default when no preference exists.
- **Gate**: `bun run verify` (Exit 0) + unit test for the persistence path.

### [x] TASK-15.9: `createCustomer` accepts an empty payload and creates a blank customer (QC BUG-04) [COMPLETED 2026-11-12]

- **Owner**: Backend
- **Severity**: Medium (data quality)
- **Procedure**: `createCustomer` (`src/orpc/router/customers.ts:230`, schema `src/orpc/schema/customer.ts:96`)
- **Repro**: `POST /api/rpc/createCustomer` with `{"json":{}}` as an owner → **200**, a customer row is created with `firstName`, `lastName`, `email` and `phone` all `null`. Repeating the call creates more blank rows. Whitespace-only names pass as well because the schema only enforces `max()`.
- **Expected**: reject the request unless at least one of `firstName`/`lastName`/`email`/`phone` is non-empty after trimming (`BAD_REQUEST` with a field-level issue), matching the shop-admin rule that a customer is reachable or identifiable.
- **Acceptance Criteria**:
  - `createCustomer({})`, `{ firstName: "   " }` and `{ email: "" }` return `400 BAD_REQUEST` with a field pointing at the requirement.
  - A payload with only `email` (or only a name, or only a phone) still succeeds — the rule is "at least one", not "all".
  - An existing duplicate-email path still returns `409 CONFLICT` (verified today).
- **Gate**: `bun run verify` (Exit 0) + a unit test for the "at least one identifier" rule.

### [x] TASK-15.10: Enforce owner-only server-side guard for payment gateway settings (QC BUG-05, decided by BA) [COMPLETED 2026-11-13]

- **Owner**: Backend & BA
- **Severity**: Low (security review — behaviour may be intended)
- **Procedure**: `updatePaymentMethod` (`src/orpc/router/payments.ts:176`)
- **Repro**: the procedure is guarded only by `requireModule("settings")`, which admits `owner` **and** `manager`. Meanwhile `ROLE_PERMISSIONS.manager` grants `settings:partial` (not `settings:write`) and `canManageStoreFinancials()` (owner-only) exists in `src/orpc/rbac.ts:96` but is not used by any server procedure. A manager can therefore change payment-gateway configuration (the same surface that stores credentials).
- **Decision (BA, 2026-11-12)**: payment configuration is **owner-only** — it is store-financial data, a stricter surface than general settings, so a manager must not touch it even though `ROLE_PERMISSIONS.manager` grants `settings:partial`.
- **Expected**: gate the write procedures (payment config, gateway credentials) with `canManageStoreFinancials` on the server; a non-owner gets `403 FORBIDDEN` and nothing is written. The UI also disables the payment form and its Save button for non-owners so the rejection is not the first feedback the user sees.
- **Acceptance Criteria**:
  - The decision is recorded next to `ROLE_PERMISSIONS` (comment or BRD link).
  - A `manager` calling `updatePaymentMethod` gets `403 FORBIDDEN` and the DB row is unchanged; covered by a test.
  - `settings:partial` keeps working for non-financial settings (store name, timezone, etc.).
  - The payment settings form and Save button are disabled for roles other than `owner` (FE half, may ship as its own PR).
- **Gate**: `bun run verify` (Exit 0) + RBAC test for the confirmed rule.
- **Verification Evidence (2026-11-13, BE Dev)**:
  - Server: `updatePaymentMethod` now runs on `requireStoreFinancialsWrite` (`src/orpc/procedure.ts`), which calls `canManageStoreFinancials(context.staff.role)`; the manager rejection is `FORBIDDEN` before the handler, so nothing is written. `listMethods`/`getConfig` stay on `requireModule("settings")`, and their lazy default-provider seeding is now owner-only too (reading must not create a row).
  - `settings:partial` unchanged: every other `settings` procedure (shipping, tax) keeps `requireModule("settings")`; a manager still writes a shipping zone in the db test.
  - FE: `PaymentProviders` takes a `readOnly` prop derived from the same predicate (`canManageStoreFinancials(useStaff().role)`); every input, the enabled switch, the sandbox switch and the Save button are disabled for a non-owner, with an explanatory note (`settings.payment_owner_only`, vi + en). The IPN copy button stays usable.
  - Tests: `src/orpc/__test__/payment-procedures.test.ts` (manager/fulfillment/marketing rejected, no `db.insert`; manager read does not seed), `src/orpc/__test__/payment-rbac.db.test.ts` (real PostgreSQL: owner writes, manager gets 403 with the row byte-identical, manager reads, manager still renames a shipping zone, unauthenticated call still 401), `payment-providers.test.tsx` + `settings.test.tsx` (read-only wiring).
  - Gate measured in the worktree: `prettier --check` clean, `eslint` 0 errors (1 pre-existing warning in `src/features/orders/__test__/model.test.ts`), `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED (284 files), `vitest run` 1351 passed / 2 failed only in `src/test/timezone.test.ts` (`spawnSync bun ENOENT` — bun is not installed in this container), db suite 5/5 passed against a throwaway Postgres (`QC_TEST_DATABASE_URL`).

### [x] TASK-15.11: Pages without an `h1` (QC BUG-06) [COMPLETED 2026-11-13]

- **Owner**: Frontend
- **Severity**: Low (accessibility)
- **Route**: `/admin/products`, `/admin/products/new`, `/admin/products/$id`, `/admin/collections/new`, `/admin/collections/$id`, `/admin/products?q=…`, `/admin/settings`
- **Repro**: load each route at 1440x900 and 390x844 (vi and en) and count headings — `document.querySelectorAll("h1").length === 0`; the page title is rendered as a non-heading element. Screen-reader users get no page heading, and the document outline is flat.
- **Expected**: each page exposes exactly one `h1` naming the screen (list title, "New product", product title, "Settings", …).
- **Acceptance Criteria**:
  - All 19 admin routes have exactly one visible `h1` in both locales.
  - Existing visual style is preserved (the heading may be styled down, but must remain an `h1`).
- **Gate**: `bun run verify` (Exit 0) + a sweep assertion `h1 === 1` per route.
- **Verification Evidence (2026-11-13, FE Dev)**:
  - Screens fixed: `/admin/products` (+ `?q=…`), `/admin/products/new`, `/admin/products/$id`, `/admin/collections/new`, `/admin/collections/$id`, `/admin/settings` now render a real `h1` (products title / "New product" / saved product title / "New collection" / saved collection title / "Settings"); new copy keys `products.title`, `products.new_title`, `collections.new_title`, `settings.title` exist in both `vi` and `en`. The other 14 admin routes already had an `h1`; style is unchanged (the heading is styled down, not restyled).
  - Sweep: `e2e/headings.spec.ts` counts `h1` in the live DOM with the same visibility filter as QC (`rect > 0`, not `display:none`/`visibility:hidden`) on a throwaway Postgres + `e2e/fixtures/seed-real-data.sql`; **4/4 passed** for 17 routes × `vi`/`en` × 1440×900 / 390×844, on the rebased head (after #217). It waits for `domcontentloaded`: the heading is in the SSR document, while a fixture thumbnail from `picsum.photos` stalls `load` when that host is unreachable; the count is unaffected.
  - 2 detail routes outside the fixture: `orders/$id` unit test renders the real `OrderDetailPage` with a row (`h1 === "#1001"`); `discounts/$id` is pinned only through `DiscountEditorForm` in **`mode="create"`**, and QC independently probed **`mode="edit"`** (exactly one `h1`, `discounts.edit_title`). The AC holds, but the edit-mode minute is QC's probe, not an FE test.
  - Tests added: `products.test.tsx` (list), `products/__test__/editor.test.tsx` (create + edit), `collections/__test__/editor.test.tsx` (create + edit), `settings.test.tsx`, `discounts/__test__/editor-form.test.tsx` (create), `orders/__test__/detail.test.tsx` — each asserts exactly one heading level 1.
  - Gate measured on the rebased head in `/tmp/fe-15-11` (bun 1.4.4): `bun run verify` **exit 0** — `prettier --check` clean, `eslint` 0 errors (1 pre-existing warning in `src/features/orders/__test__/model.test.ts`), `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED (284 files), `vitest run` **136 files / 1361 passed / 101 skipped / 0 failed**; sweep re-run after rebase 4/4.
  - `TASK-15.11` flipped `[x]` in this PR; `TASK-15.10` `[x]` from #217 is retained in `TASK.md`.

### [x] TASK-15.12: Settings tab strip overflows at 390px (QC BUG-07) [COMPLETED 2026-11-13]

- **Owner**: Frontend
- **Severity**: Low
- **Route**: `/admin/settings`
- **Repro**: at 390x844, the tab strip (`div.group/tabs-list`) measures **389px** with its last tab ending at **405px**, so the page scrolls horizontally by ~15px (measured `scrollWidth` 405 vs 390). At 1440 there is no overflow.
- **Expected**: tabs fit the viewport — either scroll within the strip or wrap to a second row — without widening the page.
- **Acceptance Criteria**:
  - `scrollWidth === clientWidth` on `/admin/settings` at 390x844.
  - All settings tabs remain reachable by touch and keyboard.
- **Gate**: `bun run verify` (Exit 0) + sweep assertion for `/admin/settings` at 390x844.
- **Verification Evidence (2026-11-13, FE Dev)**:
  - Fix: the settings `TabsList` now caps itself at its parent (`max-w-full`) and scrolls inside itself (`overflow-x-auto`), starting at the first tab (`justify-start`). Centered overflow would push the first tabs out of reach; with `justify-start` they stay scrollable. The shared `TabsList` primitive is untouched, and at desktop the strip keeps its `w-fit` width, so the 1440 layout is unchanged.
  - Root cause: the strip is `inline-flex w-fit` and the six triggers are `whitespace-nowrap`, so at 390px the 405px content stretched the document instead of being clipped by a container.
  - Sweep `e2e/settings-tabs.spec.ts` (opt-in `E2E_REAL_DATA=1`, throwaway Postgres + `seed-real-data.sql`, Playwright in `mcr.microsoft.com/playwright:v1.62.0`): **3/3 passed**. `vi` and `en` at 390×844 assert document `scrollWidth === clientWidth === 390` (was 405 vs 390), the strip is ≤390 and overflows internally (`scrollWidth > clientWidth`), `scrollLeft` can reach the end, all six tabs activate on click, and `ArrowRight` walks tabs 1→6 with the last one inside the viewport. 1440×900 asserts the page fits and the strip does not overflow (`w-fit`, unchanged).
  - Unit: `settings.test.tsx` pins the strip wiring (`max-w-full`/`justify-start`/`overflow-x-auto`) and that all six tabs are rendered. A jsdom keyboard test was dropped: Base UI's roving tabindex needs layout, so the keyboard AC is proven in the browser sweep instead.
  - Gate measured in this worktree: `bun run verify` **exit 0** — `prettier --check` clean, `eslint` 0 errors (1 pre-existing warning in `src/features/orders/__test__/model.test.ts`), `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED, `vitest run` **136 files / 1362 passed / 101 skipped / 0 failed**.
  - `TASK-15.12` flipped `[x]` in this PR; no shared UI primitive changed.

### [x] TASK-15.13: Modal dialogs do not trap focus and do not restore it (QC BUG-08) [COMPLETED 2026-11-13]

- **Owner**: Frontend
- **Severity**: Medium (keyboard / screen-reader accessibility)
- **Route**: any page with a dialog — verified on `/admin/products/new` (image picker), `/admin/discounts/$id` (delete confirm), `/admin/settings` (invite member)
- **Repro**:
  1. Sign in as owner and open the dialog (e.g. product editor → "Thêm ảnh", or a discount → "Xoá").
  2. Press `Tab` repeatedly (12–16 times).
  3. Focus leaves the dialog: the sequence goes `dialog → span → body → nav-item-dashboard → nav-item-orders → nav-item-products …`, i.e. the sidebar behind the overlay becomes reachable and can be activated while the modal is open.
  4. Close the image picker with `Esc`: focus lands on `body` (and after the escape sequence, on `nav-item-products`) instead of returning to the "Thêm ảnh" trigger. The delete confirm does restore focus to its trigger, so the behaviour is inconsistent.
- **Measured (2026-11-12, production build, owner session)**: image picker — 11 of 16 tab presses outside the dialog; delete confirm — 9 of 12; invite dialog — 5 of 12. Only one visible `[role="dialog"]` existed during the measurement, so this is not a probe artefact.
- **Expected**: `Tab`/`Shift+Tab` cycle inside the modal (focus trap), the page behind stays unreachable, and closing the dialog returns focus to the element that opened it.
- **Notes for the fix**: the dialogs use `DialogPrimitive.Root` from `@base-ui/react` without a `modal` prop, and Base UI's documented and installed default is `modal: true` (docs: base-ui.com/react/components/dialog; installed `@base-ui/react/dialog/store/DialogStore.js` sets `modal: true`). So the trap should already be on — investigate what defeats it here (e.g. portal/`inert` interaction, the custom `FocusOnMount`/autoFocus in the picker, or the controlled `open` without `Dialog.Trigger`), then add the missing focus restore for the picker.
- **Acceptance Criteria**:
  - With any of the three dialogs open, 20 `Tab` presses never move focus outside the dialog.
  - `Esc` (and Cancel/Close) returns focus to the trigger; for the image picker that is `image-multi-add` / `image-select-trigger`.
  - Unit or e2e coverage for the trap + restore on at least the image picker.
- **Gate**: `bun run verify` (Exit 0) + a Playwright check asserting focus stays inside `[role="dialog"]` for 20 tabs and returns to the trigger after `Esc`.
- **Verification Evidence (2026-11-13, FE Dev)**:
  - Root cause of the leak: Base UI 1.9.0 traps with visually hidden focus guards, and a guard moves focus back on the **next animation frame**. A fast Tab (key repeat, automation — the way the bug was measured) steps past the guard to `body` and then the sidebar before that frame runs. That is why the same three dialogs all leaked, and why the delete confirm leaked too even though its restore worked.
  - Fix (trap): new `useModalInert` hook in `src/components/ui/use-modal-inert.ts`, used by `DialogContent` and `AlertDialogContent`. It (1) marks every top-level node outside the dialog's own portal as `inert` (ref-counted per element, so stacked dialogs layer: the picker's delete confirm inerts the picker behind it and restoring only un-inerts when the last dialog closes; elements already `inert` are left alone), and (2) adds a capture-phase `Tab` handler that wraps focus at the first/last focusable element synchronously, before the browser can move it. Only the topmost dialog (`[role=dialog]`/`[role=alertdialog]` last in DOM order) listens. The shared `Dialog`/`AlertDialog` API is unchanged, no `modal` prop was added, and Sheet was not touched.
  - Root cause of the lost restore: the picker's custom `FocusOnMount` focused the search input during the mount commit, so Base UI recorded the **input** as the previously focused element; on close that node was gone and focus fell back to `body`. Fix: `ImageSelectDialog` takes the trigger's DOM id (`image-multi-add`'s `id={addId}`, `image-select-trigger`'s `id={triggerId}`) and passes `finalFocus={() => document.getElementById(triggerId)}`, so the return target is explicit instead of inferred. `FocusOnMount` is kept (the input still receives focus on open).
  - Sweep `e2e/dialog-focus.spec.ts` (opt-in `E2E_REAL_DATA=1`, throwaway Postgres + `seed-real-data.sql`, Playwright in `mcr.microsoft.com/playwright:v1.62.0`): **4/4 passed**. For each of the four surfaces — multi picker, single picker, invite dialog, delete confirm — the test presses **Tab ×20 and Shift+Tab ×20 with no delay** and asserts the active element stays inside the dialog every time, then closes with `Esc` and asserts focus returns to `image-multi-add` / `image-select-trigger` / the invite button / `batch-delete`; the multi picker is also closed with Cancel and restores to `image-multi-add`. Delete confirm keeps its existing restore behaviour.
  - Unit: `image-select.test.tsx` + `image-multi-select.test.tsx` each get a restore test (open → `Esc` → trigger is `document.activeElement`); the pre-existing "focuses the search box when the picker opens" test still passes (50 tests in the two files).
  - Gate measured in this worktree: `bun run verify` **exit 0** — `prettier --check` clean, `eslint` 0 errors (1 pre-existing warning in `src/features/orders/__test__/model.test.ts`), `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED, `vitest run` **137 files / 1388 passed / 101 skipped / 0 failed**.
  - `TASK-15.13` flipped `[x]` in this PR. No DB, schema or deploy change.
- **Not a bug (verified, no ticket)**: double-submit is blocked — the discount Save disables while the mutation is pending and two rapid clicks produce exactly **1** request. Failure states behave correctly — a 500 shows "Thay đổi bị từ chối. Chưa có gì được lưu — thử lại." and keeps the form; an aborted connection (net::ERR_CONNECTION_FAILED) shows the same error, re-enables Save and the retry succeeds.

### [x] TASK-15.14: Customer write paths still accept whitespace-only and untrimmed values (QC BUG-09) [COMPLETED 2026-11-13]

- **Owner**: Backend
- **Severity**: Low (data quality; same family as TASK-15.9, reported while fixing it)
- **Procedure**: `updateCustomer`, `addCustomerAddress`, and the nested `address` of `createCustomer` (`src/orpc/router/customers.ts`); schemas `UpdateCustomerInputSchema`, `CreateCustomerAddressInputSchema` (`src/orpc/schema/customer.ts`). There is **no** address-update procedure — `customersRouter` exposes only `addAddress`; both address write paths share `CreateCustomerAddressInputSchema`.
- **Repro (baseline measured by BE Dev on `dev` @ `3519e1b`, schema unchanged)**:
  - `updateCustomer {firstName: "   ", lastName: "  "}` → accepted, stores `"   "`.
  - `updateCustomer {firstName: "  Nguyễn  "}` → stores `"  Nguyễn  "` (padding kept).
  - `addCustomerAddress {addressLine1: "  123 Lê Lợi  "}` → stores the padding verbatim.
  - `addCustomerAddress {addressLine1: "   ", city: "  "}` → **accepted**: `.min(1)` counts spaces, so the two required address fields take whitespace only. Most severe item in this task.
- **Expected**: the TASK-15.9 rule extended to these paths — trim at the schema boundary, persist trimmed values, reject required fields that are empty after trim.
- **Real address fields** (no `label` / `recipientName` exist in the schema or in `customer_addresses`): `firstName`, `lastName`, `company`, `addressLine1`, `addressLine2`, `city`, `province`, `country`, `postalCode`, `phone`.
- **Acceptance Criteria**:
  - **Schema**: `UpdateCustomerInputSchema` trims `firstName`, `lastName`, `phone` (email keeps `.email()`); `CreateCustomerAddressInputSchema` trims every string field listed above; `addressLine1` and `city` reject a value that is empty **after** trim (`400 BAD_REQUEST`, path on the field). Optional fields trimmed to `""` are stored as `null`, matching TASK-15.9.
  - **Handler, not schema** (the rule depends on the stored row): `updateCustomer` merges the input over the loaded `existing` row and re-runs `hasCustomerIdentifier()` from TASK-15.9; if the result has no name, email or phone it returns `400 BAD_REQUEST` and writes nothing. Clearing the name of a customer who still has an email or phone is **allowed**.
  - Duplicate-email `409` on `updateCustomer` is unchanged (`conflict-mapping.db.test.ts` stays green).
  - Tests: unit tests for the schema trim/reject cases; DB tests asserting the **persisted** values (`"  Nguyễn  "` → `Nguyễn`, `"  123 Lê Lợi  "` → `123 Lê Lợi`), the whitespace-only `addressLine1`/`city` rejection creating no row, and the identifier-loss rejection leaving the row unchanged. Each new test must fail on `3519e1b` and pass on the PR head.
- **Dependencies**: TASK-15.9 (PR #208) merged first — same files; rebase onto it, do not branch in parallel.
- **Gate**: `bun run verify` (Exit 0) + `bun run test:db` (new DB tests green) + QC re-runs the 4 baseline repros above against the PR head and gets the expected results.

---

### [x] TASK-15.15: Opt-in Playwright specs are stale/flaky against the SSR-prefetch architecture [COMPLETED 2026-11-14]

- **Owner**: QC
- **Severity**: Low (test contract, not product behaviour)
- **Files**: `e2e/real-data.spec.ts`, `e2e/customers.spec.ts`, `e2e/discounts.spec.ts`, `e2e/orders.spec.ts`, `e2e/inventory.spec.ts`, `e2e/menu-actions.spec.ts`
- **Repro** (2026-11-14, QC on `dev` `79c020a`, fresh Postgres 16 + `seed-real-data.sql`, warm dev server, `E2E_REAL_DATA=1`, Playwright `v1.62.0`):
  - `real-data.spec.ts` → fails `expect(rpc).toContain("200 collections/listCollections")`: after the Phase 14 SSR loader prefetch, `/admin/collections` renders from the server-prefetched query and the client never issues that RPC. The rows assertion passes; only the trace expectation is stale.
  - `customers` / `discounts` / `orders` / `inventory` / `menu-actions` → assertions made immediately after `fill()` or `goto()` fail with the URL/dialog unchanged (e.g. `toHaveURL(/tag=VIP/)` stayed `/admin/customers`), i.e. the input was filled before React hydrated. The default suite is unaffected (15 passed / 59 skipped).
- **Expected**: each opt-in spec passes on a fresh fixture in this harness, using the hydration-wait pattern already adopted by the newer specs (`headings`, `settings-tabs`, `dialog-focus`, `mobile-gallery`).
- **Acceptance Criteria**:
  - `real-data.spec.ts` asserts the SSR-prefetched render (row visible) and proves client RPC on a **client-side navigation**, not on a full `goto`.
  - The five flow specs wait for hydration before interacting (open/close a dialog or assert a handler-driven effect), and pass sequentially on a clean fixture.
  - All opt-in specs pass in one `--workers=1` run against a freshly seeded database.
- **Gate**: `bun run verify` (Exit 0) + the opt-in suite green.
- **Verification Evidence (2026-11-14, QC)**:
  - `real-data.spec.ts`: a full `goto` now asserts the **SSR-prefetched render** (list rows visible) and no longer demands a client `collections/listCollections`; the client RPC is proven on a **client-side navigation** (fresh `/admin`, click the sidebar link, then assert the RPC appeared after that point). The smart-editor assertions (`getCollection`, `previewCollectionRule`) are proven the same way, by opening the row from the list instead of a full load.
  - Hydration: the five flow specs route every admin navigation through `gotoAdmin`, which waits for a React-managed node (`__reactFiber$…` on the shell) — a side-effect-free "handlers are live" signal — and dismisses a transient Vite HMR overlay so it cannot swallow clicks. No assertion was weakened: the same rows/dialogs/URLs are checked, just after hydration.
  - Stale expectations updated to the current product: the discounts list accepts the empty state (a fresh fixture has no discounts); the scoped-discount test now proves the target picker is available and that saving a scoped discount with no targets is refused by the validator (`discount-scope-error`) with no row written; `orders/create` gets a shipping zone + flat rate in the fixture (it refuses a destination with no rate, `no_rate`); the menu-archive test resets the shared product to `active` first; the discount instant test pins the browser to `Asia/Ho_Chi_Minh`, the zone the `datetime-local` conversion assumes.
  - `orders`/`customers` detail specs assert no per-card fan-out (the payload still carries the cards) instead of a client `…/get` that the SSR prefetch no longer issues.
  - Full opt-in suite, one `--workers=1` run on a freshly migrated + seeded PostgreSQL 16 (12 spec files): **50 passed, exit 0**.
  - `bun run verify` exit 0 (see PR).

### [x] TASK-15.16: Flaky unit test — `target-picker` `findByText` under full-suite load [COMPLETED 2026-11-14]

- **Owner**: Frontend (test flake, filed by QC; band 7)
- **Severity**: Low (test flake; `bun run verify` is not reliably green)
- **File**: `src/features/discounts/__test__/target-picker.test.tsx:79`
- **Repro** (2026-11-14, `dev` `79c020a`): `bun run verify` failed once with `TestingLibraryElementError: Unable to find an element with the text: Mùa hè` (assertion took ~2 s, `findByText` default timeout 1 s) while 156 test files ran across 4 workers. The same file passes 3/3 in isolation, and a full `vitest run` rerun passed 1411 tests.
- **Expected**: the test does not depend on wall-clock headroom under parallel load — give the async query a realistic timeout or assert with `findBy`/`waitFor` plus an explicit timeout, then assert content.
- **Acceptance Criteria**:
  - The test keeps proving the same thing (procedure rows rendered).
  - 5 consecutive full `vitest run` executions are green.
- **Gate**: `bun run verify` (Exit 0) ×5 consecutive runs.
- **Verification Evidence (2026-11-14, FE Dev)**:
  - Root cause: nothing in `TargetPicker` is timed — rows arrive from TanStack Query and are published through `useDeferredValue` — so the failure was the assertion's **budget**, not the component. Testing Library's `findBy*` defaults to 1 s, and on a 4-worker run that already saturates the CPU the deferred commit took ~2 s, so the row was correct but late.
  - Fix (`src/features/discounts/__test__/target-picker.test.tsx`): one `FIND_OPTIONS = { timeout: 5_000 }` is applied to **all four** async `findBy*` calls in the file (the collections row, both checkbox clicks, the product row), so every interaction in this concrete test has the same headroom instead of only fixing the one line QC saw. No `skip`, no retry loop, no swallowed rejection: the assertions are unchanged (row text, product count, checkbox → `onChange`) and still fail on a wrong or missing row.
  - Gate: **5 consecutive** `bun run verify` runs on this worktree — **all exit 0**, each `138 files / 1411 passed / 102 skipped / 0 failed`, plus a sixth run after this `TASK.md` flip (also exit 0) — logs kept locally as `/tmp/verify-1516-1..6.log`. The earlier flake needed several full runs to reproduce, so five green runs is the evidence this task asks for.
  - No source change, no test skipped and no other file touched; `TASK-15.16` flipped `[x]` in this PR.

### [x] TASK-15.17: Opt-in `inventory` spec assumes a dataset smaller than the UI page size [COMPLETED 2026-11-14]

- **Owner**: QC
- **Severity**: Low (the spec couples to the dataset; `bun run verify` is unaffected because the spec is opt-in)
- **File**: `e2e/inventory.spec.ts` (the `limit: 50` query and the row-count assertions around it)
- **Repro** (2026-11-14, `dev` `50a49c9`, filed during the PR #230 review): the spec asks `inventory.list` for `limit: 50` and then asserts the grid row count equals that payload length, but the UI defaults to `pageSize: 20` (`src/features/inventory/schema.ts:53`). On the fixture-only dataset used by the suite (4 stock rows) both sides are under 20, so it passes; on a dataset that also ran `bun run db:seed` (more than 20 levels) the grid renders 20 rows while the API returns 40 — measured `expected 40 / received 20`. Nothing in the product is wrong: the spec compares two different page sizes.
- **Expected**: the spec proves the in-place refresh and the rejected adjustment without depending on how many rows the dataset happens to hold.
- **Acceptance Criteria**:
  - The expectation matches the page size the grid actually renders (derive it from the effective `pageSize`, or issue the API call with the same `limit` the UI uses).
  - Green on both datasets: fixture-only (`seed-real-data.sql`) and fixture + `bun run db:seed`.
  - No `waitForTimeout`, no dataset-specific skip, and the two behaviours the spec exists for stay asserted.
- **Gate**: `bun run verify` (Exit 0) + `e2e/inventory.spec.ts` green with `E2E_REAL_DATA=1` and `--workers=1` on both datasets.
- **Verification Evidence (2026-11-14, QC — rescue run on `fix/15-17-inventory-spec`; the first two bullets are the Dev one shot fix, re-measured here)**:
  - The spec no longer asks for a wider window than the grid renders: `PAGE_SIZE` is imported from the URL contract (`INVENTORY_SEARCH_DEFAULTS.pageSize`, `src/features/inventory/schema.ts:53`) and one `listLevels()` helper sends every comparison as page 1 + `limit: PAGE_SIZE` + the same server-side filter, so a future default change cannot quietly reintroduce the mismatch.
  - The `low`/`out` counts now come from **filtered** API calls instead of filtering page 1 of an unfiltered 50-row slice (that derivation was wrong on any dataset larger than one page); the adjustment test reads the same page window, so `targetIndex` indexes the row the grid actually shows; the footer `inventory-total` is asserted against the API's `total` as an independent filter/count check; the leftover `waitForTimeout(800)` is replaced by a real URL + empty-state assertion. No `skip`, no dataset-specific branch, no relaxed assertion.
  - Finished from the abandoned worktree: the adjustment test now locates its row by **content** (`sku` + location) instead of by index — the grid sorts by `updatedAt desc`, so after an adjustment the row jumps to the top and an index points elsewhere. It also snapshots the row's real `quantity` from Postgres before mutating and restores it in `finally`; the half-finished version only stored the value (never restored it) and stored the derived `available` number instead of `quantity`. Without the restore a seeded dataset drifts, because `resetStock` only knows the four rows `seed-real-data.sql` ships.
  - Measured with `E2E_REAL_DATA=1 --workers=1` in `mcr.microsoft.com/playwright:v1.62.0-noble` against a scratch PostgreSQL 16, server warm: **fixture-only (4 stock rows) 3/3 passed**; **fixture + `bun run db:seed` (40 stock rows) 3/3 passed**, run twice on the same database. The whole `inventory_levels` snapshot (`sku|location|quantity`, 40 rows) is **identical before and after each run**, so the restore returns the dataset to its starting numbers.
  - Negative control: the pre-fix spec (from `origin/dev`) on that same seeded dataset fails exactly `expect(locator).toHaveCount(expected) failed — Expected: 40 / Received: 20` (**1 of 3 failed**), so the assertion this task changed is the one that was wrong.
  - Both behaviours the file exists for stay asserted: in-place refresh (+3 reached the row, zero main-frame navigations) and the refused `-5` (`/không đủ tồn kho/` in the dialog that stays open).
  - Gate: `bun run verify` **EXIT 0** — 138 files / **1411 passed** / 102 skipped; `prettier --check` clean, `eslint` clean on the spec, `tsc --noEmit` clean.

### [x] TASK-15.18: Stray vertical divider in the admin header [COMPLETED 2026-11-16]

- **Owner**: Frontend (fixed by Dev one shot)
- **Severity**: Low (cosmetic, but visible on every admin screen)
- **Route**: all admin routes — `src/features/shell/components/header.tsx:113`
- **Repro** (2026-11-16, user report "có 1 đường dọc đang nằm lệch, không biết border hay divider thừa"): at 1440x900, the header draws a 1×24px `bg-border` line at `x=268, y=0` — 12px inside the content column with nothing on its left, hanging from the header's top border. It is the `Separator` that exists to divide the mobile hamburger from the breadcrumb trail, rendered with `hidden h-6 md:block`: shown exactly where `SidebarTrigger` is hidden (`md:hidden`). Below `md` the line was hidden, so mobile had no divider at all, and on desktop it was a stray tick.
- **Expected**: the divider appears only beside the hamburger (below `md`), 24px tall and vertically centred in the 56px header; desktop draws none, matching spec §3.2 (Left: mobile toggle + breadcrumb trail, no divider) and `01-layout-shell.svg` (breadcrumbs start at the sidebar border + padding).
- **Acceptance Criteria**:
  - At 1440x900 the header renders no `[data-slot="separator"]` (computed `display: none`).
  - At 390x844 the divider is 1×24px, lies between the trigger and the breadcrumb trail, and its centre is within 1px of the header's centre.
- **Gate**: `bun run verify` (Exit 0) + `e2e/header-divider.spec.ts` green under `bun run e2e:stubbed`.
- **Verification Evidence (2026-11-16, Dev one shot, branch `fix/header-stray-divider`)**:
  - Fix: `className="hidden h-6 md:block"` → `"my-auto h-6 md:hidden"`. The breakpoint now matches the trigger it divides, and auto block margins replace the primitive's `data-vertical:self-stretch` (which pinned the 24px line to the top border; `self-center` cannot override that variant, auto margins do).
  - Measured in Chromium (Playwright 1.62.0, deviceScaleFactor 2) against the dev server: **desktop** `display: none`, breadcrumbs start at `x=268`; **mobile** box `{x:48, y:16, w:1, h:24}` inside a 56px header — centred, between trigger (`right=40`) and trail (`left=57`). Before the fix the same probe measured `{x:268, y:0, w:1, h:24}` on desktop and no divider on mobile.
  - Guard: new `e2e/header-divider.spec.ts` (2 cases, geometry in the live DOM). **2/2 passed** on the fix; **2/2 failed** on the pre-fix class (`Expected: hidden / Received: visible` on desktop, `Expected: visible / Received: hidden` on mobile), so the spec pins the bug rather than the implementation.
  - Gate: `bun run verify` **EXIT 0** — 138 files / 1411 passed / 102 skipped (the new guard is Playwright, so the Vitest count is unchanged); `prettier --check` clean, `eslint` clean (only the known pre-existing `orders/__test__/model.test.ts:439` `no-shadow` warning), `tsc --noEmit` clean, build ok, `scan-secrets` PASSED.

## Pre-release QA Sweep — Per-page E2E [IN PROGRESS 2026-11-20]

> Release gate set by the user on 2026-11-20: nothing is released and the team does not move on to the next project until every admin page has been QA'd end to end and every defect found is fixed and re-verified. Task numbers continue Phase 15 (`TASK-15.19`, `15.20`) because these are the findings of that sweep; they live in their own section so the completed Phase 15 block is not rewritten.

- **Sweep evidence (2026-11-20, QC, `dev` `176c883`)**: `e2e/pages.spec.ts` loads all **19 admin routes** at **1440×900 and 390×844 in vi and en** (76 page loads) against a scratch PostgreSQL 16 seeded by `e2e/fixtures/seed-real-data.sql` + `bun run db:seed` (7 products, 3 collections, 3 customers, 40 stock rows), plus one discount and one order that the seeds do not ship (the spec provisions those and removes them again). Every load is checked for: not bounced to `/sign-in`, no `auth-required`/`backend-error` card, exactly one visible non-empty `h1`, the route's key surface mounted, `scrollWidth === clientWidth`, no loading surface still up after 15 s, no console error / `pageerror` / failed request, and the page's own interaction (list → create → `/new`, the four inventory stock tabs, the six settings tabs, the orders search).
  - Result: **74 of 76 loads pass**; **2 fail**, both `/admin/orders/$orderId` at 390 (vi `scrollWidth 479`, en `486`, against 390) — filed as `TASK-15.19`. Every other route holds at both viewports and both locales. Screenshots: `playwright-shots/{vi,en}-{1440,390}-<route>.png` (76 files), plus a browser-MCP capture of the failing screen.
  - One console message was **not** counted as a page defect: React's dev-build "tree hydrated but some attributes … didn't match" on the product and discount editors. It only appears inside the full 76-load sweep — a targeted probe over the same list → editor sequences (six attempts, with and without `fullPage` screenshots) never reproduced it, and the production bundle never runs that warning. It is allowlisted in the spec with that reasoning written next to it, so it stays visible when someone picks it up.

- **Verification Evidence — band 11 release re-verify (2026-11-20, QC, `dev` `c2a820a`)**: both fixes and the fixture are merged (`TASK-15.19` → `f350e0f`, `TASK-15.20` → `c2a820a`); everything below was re-run from a fresh worktree and a fresh database, not carried over from the PRs.
  - Dataset rebuilt from scratch on PostgreSQL 16: `db:migrate` → sign-up `qc-review@filixer.test` + `probe-menu@filixer.test` → `seed-real-data.sql` (now shipping 1 order with 2 items + 1 discount) → `bun run db:seed`. Result: 7 products, 1 order / 2 items, 1 discount, 40 stock rows, 1 staff member. A second `pages.spec.ts` provisioning pass is no longer needed — the spec finds those rows and creates nothing.
  - `bun run verify` **EXIT 0** — 138 files / **1412 passed** / 102 skipped (the +1 over the 1411 recorded before band 10 is the new `min-w-0` unit guard).
  - `bun run test:db` (`QC_TEST_DATABASE_URL`, separate scratch database) **EXIT 0** — 22 files / **108 tests**.
  - Default `bun run e2e` (no opt-in env) **EXIT 0** — **15 passed / 67 skipped** in 41 s; the opt-in specs gate themselves off, as designed.
  - Opt-in run, one `--workers=1` pass over the three release specs (`playwright:v1.62.0-noble`, warm server): **12/12 passed (2.8 m)** — `pages.spec.ts` **4/4** (76 page loads, all 19 routes × 1440/390 × vi/en), `mobile-overflow.spec.ts` **4/4** (product editor, order detail, discount editor at 390, desktop layout), `headings.spec.ts` **4/4** (19 routes, both locales, both viewports).
  - **The defect is closed end to end**: the `mobile-overflow` order-detail assertion that failed at `expected 390 / received 536` on the same dataset before the fix now passes; measured again in a real browser on `dev` at 390×844 — document `scrollWidth === clientWidth === 390`, the three cards are **310px**, the items table wrapper is **278px** with `scrollWidth 493` and `scrollLeft` reaching **120** (the table scrolls inside its card, not the page), and the grid item carries `min-w-0`. Screenshot: `playwright-shots/band11-order-detail-390-fixed.png`.
  - Remaining release blocker is not code: `TASK-16.1` stays `[~]` until the four Coolify keys (`VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`, `STOREFRONT_API_KEY`) are set and the app redeployed. _(Updated 2026-11-26: `STOREFRONT_API_KEY` set + redeploy + §4 PASS → `TASK-16.1` `[x]`; the 3 VNPay keys were deferred by the user on 2026-11-25.)_

- **Full-suite verification (2026-11-21, QC, `dev` `89dbbd3`)** — the last gate before release, run per flag group on a fresh PostgreSQL 16 (`db:migrate` → 2 users → `seed-real-data.sql` → `seed-menu-actions.sql` → `db:seed` → 3 `product_media` rows for product 501):
  - default `bun run e2e`: **15 passed / 67 skipped**, 43 s.
  - `E2E_REAL_DATA=1 --workers=1` (whole suite, clean database): **69 passed / 13 skipped, 0 failed**, 6.8 m. The 13 skips are each declared by their own flag (`E2E_BACKEND_ERROR` 1, `E2E_STAFF_STUB` 2 header-divider, `E2E_MEDIA` 5, `E2E_FIXTURE` 5).
  - `E2E_BACKEND_ERROR=1`: **1/1 passed**; `E2E_MEDIA=1`: **5/5 passed** after the fix below; `E2E_FIXTURE=1`: **1 passed / 4 skipped**.
  - Two spec defects surfaced and are fixed in the same PR (no application code touched): **(1)** every `E2E_MEDIA=1` test failed waiting for `image-picker` / `banner-add` because the spec clicked SSR markup before React hydrated — adding the `TASK-15.15` hydration signal made **5/5** pass (probe: without it the picker never opens, with it 7.5 s green); **(2)** `pages.spec.ts` reported `Failed to load resource: … 404` as a page console error, but that message carries no URL — the filter now checks `message.location().url` and ignores failed image/font assets while still reporting failed API calls.
  - **Dataset hygiene matters**: a first full pass ran on a database already touched by `E2E_MEDIA`/`E2E_REAL_DATA` specs and produced 7 failures that were not product defects (the media spec's gallery test had removed one of product 501's three media rows, so `mobile-gallery` saw 2 tiles). Re-run on a clean database: 0 failures. Treat the groups as separate pipelines.
  - **Not caused by 15.19/15.20, filed as `TASK-15.21`**: the staff-stub group (`E2E_STAFF_STUB=owner`) cannot render the shell at all, because `GET /admin/*` without a session now answers **307 → /sign-in** from the route guard while the stub only applies client-side. This is pre-existing (the spec dates from #49) and covers screenshot/header-divider specs, not product behaviour.

### [x] TASK-15.21: Staff-stub e2e specs cannot run — `/admin` redirects on the server [COMPLETED 2026-11-21]

- **Owner**: QC
- **Severity**: Low (test infrastructure; no product impact, but 6 tests are unrunnable)
- **Files**: `e2e/header-divider.spec.ts`, `e2e/phase-3-shots.spec.ts`, `src/features/shell/staff-stub.ts`
- **Repro** (2026-11-21, `dev` `89dbbd3`): start the dev server with `VITE_STAFF_STUB=owner` (or run Playwright with `E2E_STAFF_STUB=owner`) and request `/admin/collections` with no session cookie → **307 → `/sign-in`**, so `collections-table` / `collection-editor` never render and the four phase-3 owner shots fail at `toBeVisible`. `header-divider.spec.ts` skips its two tests for the same reason (`E2E_STAFF_STUB !== "owner"` can never be satisfied usefully).
- **Expected**: a decision either way — (a) give the stub specs a real session (sign in as the seeded owner and drop the stub requirement), or (b) add a server-side stub behind `import.meta.env.DEV` + the env flag so the guard renders the shell, or (c) retire those specs and say what replaces their coverage.
- **Acceptance Criteria**:
  - `E2E_STAFF_STUB=owner` run renders the admin shell without a session (or the specs are removed with a note in `e2e/README.md`).
  - The four phase-3 owner shots and the two header-divider tests either pass or are explicitly retired — no silent skip.
- **Gate**: `bun run verify` + the affected specs green (or removed with the replacement coverage named).
- **Verification Evidence (2026-11-21, QC, branch `qc/15-21-stub`)**:
  - **Decision (a) with a documented (c) for the two shots that cannot work**: every affected spec now signs in as the seeded owner like the other opt-in specs. No server-side stub was added — the app change would be bigger than the problem, and a stub would weaken the auth path the suite exercises.
  - `e2e/header-divider.spec.ts`: the `E2E_STAFF_STUB` skip is gone, replaced by the opt-in `E2E_REAL_DATA=1` + `DATABASE_URL` gate, and both tests sign in first. **2/2 pass** on the seeded database (desktop: no separator when the hamburger is hidden; mobile: 1×24px separator between the trigger and the breadcrumb trail, centred in the 56px bar).
  - `e2e/phase-3-shots.spec.ts`: the curated `page.route` fixtures and the stub dependency are gone — after the Phase 14 prefetch a client intercept can never decide what the screenshot shows anyway. The three shots now run against the seeded records and assert real content: **3/3 pass** — `collections-list.png` (both seeded collections), `collection-editor-smart.png` (`Hàng mới về` with its `price > 500000` rule and a live `rule-preview` count), `collection-editor-manual-picker.png` (`Bộ sưu tập Thu Đông` + product picker showing `Áo thun Cotton`). Images now land in `e2e/screenshots/phase-3/`; the retired `phase-3-stubbed/` set and the orphaned `collections-real-error-state.png` are deleted.
  - **Retired on purpose, written in the spec**: the "honest error state" shot (it documented the unreachable Coolify `DATABASE_URL`; the three guard states live in `e2e/smoke.spec.ts`) and the marketing read-only shot (it needs a marketing-role session; role gating is covered by the RBAC unit tests and `TASK-15.10`'s server `403` test). So 3 of the 4 owner shots run, 1 owner shot and 1 marketing shot are retired with named replacement coverage — no silent skip.
  - `src/features/shell/staff-stub.ts` **stays**: `src/routes/_authed.tsx` still calls `readStaffStubRole()`, so deleting it is not part of this task. What changed is that no spec depends on it any more.
  - Residual (out of this task's AC, noted so it does not surprise anyone): `package.json`'s `bun run e2e:stubbed` and `smoke.spec.ts`'s stub screenshot mode still rely on the same dead stub path; they are screenshot modes, not gates, and would need either a seeded session or retirement if anyone wants them back. `e2e/README.md` now says the stub is not a supported e2e mode and documents how to run the converted specs.
  - Gate: `bun run verify` **EXIT 0** — 138 files / **1412 passed** / 102 skipped; prettier/eslint/`tsc --noEmit` clean. Both specs measured with `E2E_REAL_DATA=1 --workers=1` in `mcr.microsoft.com/playwright:v1.62.0-noble` on a scratch PostgreSQL 16 (`seed-real-data.sql` + `db:seed`).
  - No application code changed.

### [x] TASK-15.19: Order detail overflows horizontally at 390px (QC sweep) [COMPLETED 2026-11-20]

- **Owner**: Frontend
- **Severity**: High (unusable on a phone — content is cut off; the release gate is "every page complete")
- **Route**: `/admin/orders/$orderId`
- **Repro** (2026-11-20, `dev` `176c883`; PostgreSQL 16 + `seed-real-data.sql` + `db:seed`; the fixture ships **no order**, so create one first — `e2e/pages.spec.ts` provisions it):
  1. Sign in as owner and open any order that has items at 390×844.
  2. `document.documentElement.scrollWidth` is **478–486px** against a 390px viewport: the page scrolls horizontally and the right edge of every card is cut off.
  3. Widest boxes measured: `div.flex.flex-col.gap-4.lg:col-span-2` **438px**, the "Mặt hàng" card **438px**, its header title **406px**, and the table wrapper `div.relative.w-full.overflow-x-auto` **406px** — the wrapper's `overflow-x-auto` never becomes the scroller because the grid item above it is sized to the table's min-content.
- **Expected**: no page-level horizontal scroll at 390 (`scrollWidth === clientWidth`); the items table scrolls inside its card (or its columns wrap), and the header actions stay inside the viewport.
- **Acceptance Criteria**:
  - `/admin/orders/$id` at 390×844 reports `scrollWidth === clientWidth` (±1px) with an order that has items.
  - The items table stays readable: horizontal scrolling happens inside the card, not on the page.
  - No regression at 1440×900.
  - `e2e/pages.spec.ts` order-detail case passes at 390 in vi and en.
- **Suspected cause** (a hint for the fixer, not a prescription): the grid item is missing `min-w-0`, so `min-width: auto` sizes it to the table's min-content and the inner `overflow-x-auto` cannot shrink.
- **Gate**: `bun run verify` (Exit 0) + `e2e/pages.spec.ts` green (both viewports, vi + en) on a dataset that includes an order.
- **Evidence**: `playwright-shots/vi-390-order-detail.png`, `en-390-order-detail.png`, and the browser-MCP full-page capture `qc-t1519-order-detail-390-overflow.png` (478×966).
- **Verification Evidence (2026-11-20, FE Dev, branch `fix/fe-15-19`)**:
  - Root cause confirmed on a scratch PostgreSQL 16 (`seed-real-data.sql` + `db:seed`) with a real 2-item order: the grid item `div.flex.flex-col.gap-4.lg:col-span-2` kept the default `min-width: auto`, so it sized to the items table's min-content — **524.8px** at a 390px viewport — and the page reported `document.documentElement.scrollWidth 565` vs `clientWidth 390`. The table wrapper did have `overflow-x: auto`, but it was already 492.8px wide inside that oversized column, so it could never become the scroller.
  - Fix (one class in `src/features/orders/detail.tsx`): `flex flex-col gap-4 lg:col-span-2` → `flex min-w-0 flex-col gap-4 lg:col-span-2`. No change to the `Table` primitive or the card.
  - Measured after, 390×844 with the order open: document `scrollWidth === clientWidth === 390` in vi and en; the column and both cards are **310px** (the page content width); the table wrapper is **278px** with `scrollWidth 493` (vi) / **503** (en), so the table scrolls inside the card (a probe set `scrollLeft` to 120); the header actions end at **x=339** (< 390) and the h1 at **x=229**.
  - At 1440×900: document `1440/1440`, the grid stays `352px 352px 352px`, the items column is **720px** and the table fits (wrapper `688/688`), so the desktop layout is unchanged.
  - Unit guard: `detail.test.tsx` now asserts the items column carries `min-w-0` (jsdom cannot measure layout, so the 390px geometry guard stays in `e2e/pages.spec.ts`).
  - Gate: `e2e/pages.spec.ts` **4/4 passed (2.5m, 76 page loads)** on the same dataset — order detail holds at 1440 and 390 in vi and en. `bun run verify` **EXIT 0** — 138 files / **1412 passed** / 102 skipped; prettier/eslint/`tsc`/build/`scan-secrets` clean (the +1 over 1411 is the new unit guard).
  - Screenshots: `playwright-shots/fe-1519-order-detail-390-vi.png` (390×1017), `-390-en.png` (390×985), `-1440-vi.png` (1440×900).

### [x] TASK-15.20: The detail screens are only ever swept in their empty state [COMPLETED 2026-11-20]

- **Owner**: QC
- **Severity**: Low (coverage gap — it is how `TASK-15.19` escaped the earlier sweeps)
- **Files**: `e2e/fixtures/seed-real-data.sql`, `e2e/mobile-overflow.spec.ts`, `e2e/headings.spec.ts`
- **Repro** (2026-11-20): the fixture ships no order and no discount, so `headings.spec.ts` (`TASK-15.11`) loaded `/admin/orders/$id` and `/admin/discounts/$id` into their **empty** states — and `mobile-overflow.spec.ts` (`TASK-15.6`/`15.12`) only covered the product editor, so no spec rendered the order-detail items table at all. That table is the widest surface of the page, which is why its 390px overflow passed every sweep that claimed "all 19 routes". (Corrected 2026-11-20: an earlier version of this task said `mobile-overflow.spec.ts` swept those two routes; it did not.)
- **Expected**: every spec that claims to cover the 19 admin routes sees a row on the detail screens.
- **Acceptance Criteria**:
  - `seed-real-data.sql` ships one order (with two items) and one discount, so `/admin/orders/$id` and `/admin/discounts/$id` render data as soon as the seed is applied.
  - `mobile-overflow.spec.ts` and `headings.spec.ts` cover those two screens with the seeded rows — no skip, no empty-state-only path.
  - `e2e/pages.spec.ts` keeps provisioning its own rows so it does not depend on spec order.
- **Gate**: `bun run verify` + both specs green on the seeded dataset.
- **Verification Evidence (2026-11-20, QC)**:
  - `e2e/fixtures/seed-real-data.sql` now ships the two missing rows with fixed ids: order `72000000-0000-4000-a000-000000000701` (customer An Phạm, VND 1,720,000, `cod`, two items — `AT-001-S` ×2 @550,000 and `AT-001-M` ×1 @620,000) and discount `74000000-0000-4000-a000-000000000701` (`SEED-SUMMER-10`, 10 %). Every insert is guarded on its id, so applying the fixture twice is a no-op — measured: the second run reports `INSERT 0 0` for all three blocks and the counts stay 1 order / 2 items / 1 discount.
  - `e2e/headings.spec.ts` runs all **19** routes now (the two detail routes were added, and the docblock explaining why they were excluded is gone): **4/4 pass** (vi/en × 1440/390), each `h1` present and non-empty on the seeded order and discount.
  - `e2e/mobile-overflow.spec.ts` gained the two detail screens at 390. The **discount editor passes**; the **order detail fails exactly as `TASK-15.19` describes** — `expect(scrollWidth).toBe(clientWidth)` → expected 390, received **536** on this dataset — so the new assertion is the regression guard for that fix and goes green with it. The three pre-existing mobile-overflow tests still pass.
  - Measured with `E2E_REAL_DATA=1 --workers=1` in `mcr.microsoft.com/playwright:v1.62.0-noble` against a scratch PostgreSQL 16 seeded by this fixture; the dev server ran on its own port (4342) because another slot held 4340.
  - Gate: `bun run verify` **EXIT 0** — 138 files / **1411 passed** / 102 skipped; prettier/eslint/`tsc --noEmit` clean.
  - **Merge note**: this PR's order-detail assertion is red until `TASK-15.19` lands. Merge order: 15.19 first, then this one — the sweep goes green without touching this spec.

## Phase 16: Production Readiness, Migration & Launch Verification [IN PROGRESS 2026-11-14]

> **Working agreement (2026-11-12)**: Production release is controlled exclusively by the User merging PR #188.

### [x] TASK-16.1: Production Environment & Secret Configuration Audit [COMPLETED 2026-11-26]

- **Owner**: DevOps
- **Size**: S (1 slot)
- **Dependencies**: Phase 15 completed
- **Files**: `devops/coolify-deploy.md`, `.env.example`
- **Description**:
  Audit and confirm all required production secrets and environment variables in Coolify project `Shop` (application `shop-admin`):
  1. Mandatory boot: `DATABASE_URL`, `BETTER_AUTH_SECRET` (≥32 chars), `BETTER_AUTH_URL` (custom production domain).
  2. Storage: `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
  3. Gateways & APIs: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`, `STOREFRONT_API_KEY`.
  4. Buildpack controls: `NIXPACKS_NODE_VERSION=22`.
- **Acceptance Criteria**:
  - DevOps checklist confirms 100% required production env keys set on Coolify without crash-loop risks.
  - Storage connectivity and bucket permissions (`s3:ListBucket`, `s3:PutObject`, `s3:DeleteObject`) verified on live bucket.
- **Gate**: Pre-deploy env checklist sign-off in `devops/coolify-deploy.md`.
- **Status 2026-11-14 (band 9, DevOps)**: `[~]` — audit chạy thật trên Coolify 4.7.5 / app `shop-admin`
  (`38domklpfqz7uvz1raveqvxk`, `running:healthy`, restart 0). Deliverable đã có:
  `devops/coolify-deploy.md` (checklist + evidence) và `.env.example` parity (`NIXPACKS_NODE_VERSION`).
  - **PASS**: 4 boot-critical (đo `BETTER_AUTH_SECRET len>=32=true`, `BETTER_AUTH_URL` = `https://shop-admin.filixer.uk`),
    5 key `S3_*` + quyền bucket thật đo bằng probe `_env-audit/` (`ListBucket`, `PutObject`, `HeadObject`,
    `DeleteObject` đều PASS, object probe đã xoá — HEAD lại 404).
  - **BLOCKED**: thiếu `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`, `STOREFRONT_API_KEY`.
    Production đo được: `POST /api/rpc/storefront/catalog/list` → 401 "Storefront API key is not configured
    on server" (route sống, không phải 405), và `assertVnpayEnv()` sẽ ném lỗi ở IPN thanh toán.
    ⇒ AC "100% required keys" chưa đạt.
  - **Ghi chú buildpack**: app dùng `railpack`, nên `NIXPACKS_NODE_VERSION=22` là no-op; node 22 đến từ
    `engines.node >=22.12.0` (đo trong container: v22.23.4). Muốn pin cứng thì thêm `RAILPACK_NODE_VERSION=22`.
  - **Điều kiện lật `[x]`**: user thêm 4 key ở trên (STOREFRONT_API_KEY ≥32 ký tự) + deploy lại + chạy lại
    §4 trong `devops/coolify-deploy.md`. Sau đó `TASK-16.2` mới có thể smoke test storefront.
  - **Scope change 2026-11-25 (user decision)**: the VNPAY leg is **temporarily dropped** — `VNPAY_TMN_CODE`,
    `VNPAY_HASH_SECRET` and `VNPAY_URL` are deferred and no longer block this task. Recorded honestly:
    `assertVnpayEnv()` still throws, so the VNPay payment IPN answers 500 and VNPay checkout cannot be used
    until those keys are added; that is accepted for now (the runbook §3 already covers "not enabling VNPay
    this release"). The only key left blocking `[x]` is `STOREFRONT_API_KEY` (≥32 characters) + redeploy +
    re-running §4.
- **Verification Evidence — 2026-11-26 (DevOps, §4 re-run after the key landed)**: `[x]` signed off on the live app
  (`shop-admin`, container `…-20261126T021739`, `running:healthy`, `restart_count=0`, redeploy 02:17Z at `ddbc551`).
  All measurements are value-free: key **names** and boolean **flags** only, nothing printed.
  - **Keys (10 runtime + 1 buildtime, đo trong container)**: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`,
    `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `PORT`,
    **`STOREFRONT_API_KEY`** = 10 runtime key, cộng `NIXPACKS_NODE_VERSION` là biến **buildtime** (đo trong runtime
    container = `MISSING`, đúng thiết kế — build pack `railpack` không đưa nó vào runtime).
    `BETTER_AUTH_SECRET`: `len>=32=true`, `len>=64=true`; `STOREFRONT_API_KEY`: `len>=32=true`;
    `BETTER_AUTH_URL` = `https://shop-admin.filixer.uk`. `VNPAY_*` = MISSING (deferred, xem scope change ở trên).
  - **Bucket thật (Neon S3-compatible, bucket `uploads`)** — probe `_env-audit/probe-<ts>.txt`, object đã xoá:
    `ListBucket` **PASS** (200), `PutObject` **PASS** (200), `HeadObject` sau PUT **PASS** (200),
    `DeleteObject` **PASS**, HEAD lại sau DELETE **PASS** (`NotFound:404`).
  - **Storefront key leg (đo trong container, chỉ lấy status)**: key đúng → **200** (`items=0,total=0` — catalog prod rỗng);
    không header → **401 `Missing x-storefront-key header`**; key sai → **401 `Invalid x-storefront-key`**.
    Bản ngoài production khớp: không key → 401 `Missing x-storefront-key header` (hết hẳn "not configured").
  - **App ngoài**: `/` 307 → `/sign-in`; `/sign-in` 200; `/api` 200; `/api/spec.json` 161 path
    (157 `sessionCookie` + 4 `storefrontKey`), title "Shop Admin API".
  - **Ghi chú**: `NIXPACKS_NODE_VERSION` vẫn là no-op (build pack `railpack`, node 22 đến từ `engines.node`).
    Keyed storefront **data** assertions và `/api/swagger` thuộc smoke của `TASK-16.2`, không phải AC của task này.

### [~] TASK-16.2: Master Release Execution, Database Migration & Live Smoke Test [PARTIAL 2026-11-24]

- **Owner**: Chief & User
- **Size**: M (1 slot)
- **Dependencies**: TASK-16.1, PR #188
- **Files**: none (Release & Verification)
- **Description**:
  1. User merges release PR #188 (`dev` → `master`).
  2. Run database migrations: `bun run db:migrate` against the production `DATABASE_URL`.
  3. Trigger deployment in Coolify console for `shop-admin`.
  4. Perform post-deployment smoke test across core workflows: auth sign-in, product catalog listing with images, SSR HTML rendering, and storefront API health.
- **Acceptance Criteria**:
  - PR #188 merged cleanly into `master`.
  - Migrations complete with 0 errors.
  - Production URL responds HTTP 200 with live database content.
- **Gate**: Production smoke test checklist passed (HTTP 200 on `/` and `/sign-in`; a real **POST** to `/api/rpc` returns a result rather than 405; the storefront endpoint answers with the API key).

- **Status 2026-11-24 (partial — everything except the storefront leg)**:
  - Two releases landed: `#188` (2026-11-23, `master` `1336cb3`) and the follow-up `#252` (merged 2026-11-24T13:36Z, `master` `ddbc551`) carrying TASK-16.3/16.4/16.5.
  - Deployed on Coolify: deployment `eijtg9frfzaak7pnqxstqpsy`, commit **`ddbc551`** (matches `master`), finished **20:05:24Z**, container `running:healthy`, **restart_count 0**, log only `Listening on: http://localhost:4333/`; the previous image `1336cb3` stayed available for rollback.
  - **Smoke on production, measured independently (DevOps and Chief)**: `/api/spec.json` **200** — OpenAPI 3.1.1, title "Shop Admin API", **161 paths**, **157 operations `sessionCookie` + 4 `storefrontKey`**, no top-level `security`, no `bearerAuth` (the pre-release build served 163 paths with a top-level `bearerAuth` and 0 per-operation security); `/api` **200**; `/sign-in` **200**; `/` **307** → sign-in; `POST /api/rpc/products/listProducts` without a session → **401 "Authentication required"** (not 405/500).
  - No migration in the `#252` range, so `db:migrate` is a no-op for this deploy; `TASK-16.1`'s missing keys are unchanged.
  - **Still open**: `POST /api/rpc/storefront/catalog/list` answers **401 "Storefront API key is not configured on server"**. The storefront leg — and therefore this task — closes only after `TASK-16.1` supplies `STOREFRONT_API_KEY` and the keyed calls pass. The VNPAY keys were deferred by the user on 2026-11-25, so they no longer gate this leg.

### [x] TASK-16.3: oRPC OpenAPI + Scalar API reference, production-correct [COMPLETED 2026-11-23]

- **Owner**: Backend (Frontend only if a docs link is added)
- **Size**: S (1 slot)
- **Dependencies**: none
- **Files**:
  - Modify: `src/routes/api.$.ts`
  - Create: `src/orpc/__test__/openapi.test.ts`
- **Description**:
  1. The route already wires `OpenAPIHandler` + `OpenAPIReferencePlugin` (`@orpc/openapi`) with `prefix: "/api"`; the plugin defaults to `docsProvider: "scalar"`, `docsPath: "/"`, `specPath: "/spec.json"`, so the reference should already render at `/api` with the spec at `/api/spec.json`. Verify that first in dev **and** in a production build — do not add a second docs route if the existing one works.
  2. Replace the template leftovers in `specGenerateOptions`: title `"TanStack ORPC Playground"` → `"Shop Admin API"`, version from `package.json`, a real description, and `servers` for the dev and production origins. Drop `TodoSchema`/`UndefinedError` from `commonSchemas` (the app has no Todo).
  3. Make the documented security match the real auth: admin procedures authenticate with the better-auth **session cookie**; storefront procedures require the **`x-storefront-key`** header. Remove the dummy `bearerAuth` token `"default-token"` (and its `docsConfig.authentication` block) or replace it with the real schemes, and say in each scheme's description which procedure groups it covers.
  4. Keep `/api/rpc` (the RPC catch-all) untouched; the OpenAPI handler must keep returning 404 for unknown non-API paths.
  5. Leave the reference publicly reachable at `/api` (as today) unless the user asks to protect it — it exposes no secrets.
- **Acceptance Criteria**:
  - `GET /api` returns HTTP 200 HTML that renders Scalar with the title "Shop Admin API".
  - `GET /api/spec.json` returns valid OpenAPI 3.1 JSON: expected procedure paths present, both security schemes documented, and no "Playground"/"Todo"/"default-token" leftovers.
  - `/api/rpc` keeps working (existing unit tests + a real POST probe).
  - The same two endpoints answer on the production build (`bun run build` + preview server), not just the dev server.
  - `bun run verify` (Exit 0) + the new route test green.
- **Gate**: `bun run verify` (Exit 0) + `openapi.test.ts` + curl probes (`/api` 200, `/api/spec.json` valid JSON) on the production build.
- **Verification Evidence (2026-11-23, BE Dev)**:
  - Route kept as-is: `src/routes/api.$.ts` still wires `OpenAPIHandler` + `OpenAPIReferencePlugin` (plugin defaults: `docsProvider: "scalar"`, `docsPath: "/"`, `specPath: "/spec.json"`), so the existing `/api` + `/api/spec.json` pair is used — no second docs route. `specPath`/`docsPath` left at their defaults.
  - `specGenerateOptions`: `info.title` "Shop Admin API", `info.version` from `package.json` (**that file had no `version` field — added `"version": "1.0.0"`**, and the test asserts it stays a real semver), a real description (what the API covers, that every procedure is also callable at `POST /api/rpc`, and the one-scheme-per-path auth rule), and `servers` for `http://localhost:3000/api` (dev) + `https://shop-admin.filixer.uk/api` (production).
  - Security now matches the code: `sessionCookie` (`apiKey`, `in: cookie`, `name: better-auth.session_token`) covering the admin groups (`staff`, `products`, `media`, `collections`, `inventory`, `customers`, `discounts`, `campaigns`, `orders`, `shipping`, `tax`, `payments`, `dashboard`, `audit`) and `storefrontKey` (`apiKey`, `in: header`, `name: x-storefront-key`) covering the four `storefront.*` procedures; each scheme's description says the other side's scheme is not accepted, and `security` is the OR of the two (superseded by `TASK-16.4`, which moved the scheme onto each operation). The dummy `bearerAuth` ("default-token") and its `docsConfig.authentication` block are gone; `TodoSchema`/`UndefinedError` are gone from `commonSchemas`.
  - Template `todos` router is still mounted on `/api/rpc` but is filtered out of the document (`filter`: `listTodos`/`addTodo`) — removing it from the router is a router change, so the docs simply stop advertising an API this product does not have. `docsTitle` is set so the Scalar page itself reads "Shop Admin API".
  - Test: `src/orpc/__test__/openapi.test.ts` (7 tests, generated from the route's exported `openApiSpecGenerateOptions` + the real router, so it cannot drift from what is served): OpenAPI 3.1 + title/version/description · dev + production servers under `/api` · exactly the two real schemes with their coverage text and the OR `security` array · expected paths present (`/products/list`, `/collections/list`, `/orders/list`, `/staff/me`, both storefront groups) · `/listTodos` and `/addTodo` absent · no `Playground`/`Todo`/`UndefinedError`/`default-token`/`bearerAuth` in the serialized document · `/api` + `/api/spec.json` 200 on the route handler, `/api/nope` 404, `/api/rpc/*` left to its own catch-all which still dispatches.
  - Production build probe (`bun run build`, then `node .output/server/index.mjs` on `:3100`): `GET /api` → **200**, HTML **300,529 bytes**, contains "Shop Admin API" and the `@scalar/api-reference` script; `GET /api/spec.json` → **200**, OpenAPI **3.1.1**, **161 paths**, title/version correct, schemes `sessionCookie` + `storefrontKey`, both servers, all 4 storefront paths, zero leftover strings; `POST /api/rpc/listTodos {"json":{}}` → **200** with data (bad body → 400 validation), `GET /api/nope` and `/api/not-a-procedure` → **404**.
  - Gate: `bun run verify` **exit 0** — prettier clean, eslint 0 errors, `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED, **139 files / 1419 tests passed** (21 db files skipped without `QC_TEST_DATABASE_URL`). No database code touched, so `test:db` is unchanged.
- **Reference**: https://orpc.dev/docs/openapi/scalar (`@orpc/openapi` `^1.13.6` → **1.15.0** per `bun.lock`; `docsProvider` defaults to `scalar`; the UI bundle loads from the jsDelivr CDN unless `docsScriptUrl` is set). **Corrected 2026-11-23**: this line said "installed 1.13.6" — that is the semver range in `package.json`; the resolved package is 1.15.0.

- **Follow-up (2026-11-23, band 12 gate)**: `TASK-16.4` — `#245` documents both schemes and the one-scheme-per-path rule in prose, but every operation inherits the top-level OR, so Scalar preselects `sessionCookie` on storefront paths.

### [x] TASK-16.4: Per-path OpenAPI security so Scalar preselects the right scheme [COMPLETED 2026-11-23]

- **Owner**: Backend
- **Size**: S (1 slot)
- **Dependencies**: TASK-16.3 (`#245`, merged 2026-11-23)
- **Files**:
  - Modify: `src/routes/api.$.ts`, `src/orpc/__test__/openapi.test.ts`
  - Modify only if the field belongs there: `src/orpc/router/*`
- **Description**:
  1. The band 12 gate measured that the document's `security` is a single top-level OR (`[{sessionCookie},{storefrontKey}]`) and **0 of 161 operations** declares its own. Scalar therefore preselected `sessionCookie` in the auth panel when QC opened `#POST/storefront/catalog/list`, so a storefront reader following the UI sends a cookie and gets 401 (DOM measurement, screenshot `playwright-shots/qc-163-scalar-storefront-auth.png`).
  2. Declare security per operation. **Corrected 2026-11-23 (band 13 research, verified in the installed bundle)**: there is no per-procedure `spec.security` field, and the version is `^1.13.6` → **1.15.0** (`bun.lock`), not 1.13.6. The two hooks the generator actually reads are:
     - admin (`os`-built procedures): `oo.spec(middleware, { security })` from `@orpc/openapi` wraps a middleware in a proxy carrying extra operation fields; `applyCustomOpenAPIOperation` reads them off `contract["~orpc"].middlewares`, so annotating the one middleware every admin procedure is built from covers all of them.
     - storefront (contract-first, `implement(storefrontContract)`): the generator reads `route.spec` off the **contract** — a `.route()` on the implementation side is ignored — so the four `storefront.*` routes declare `spec: (operation) => ({ ...operation, security: [{ storefrontKey: [] }] })` (function form keeps operationId/parameters/responses; the object form replaces the whole operation).
       Targets: the four `storefront.*` procedures → `[{ storefrontKey: [] }]`; admin procedures → `[{ sessionCookie: [] }]`. A genuinely public procedure declares `[]` instead of inheriting a fallback.
  3. Keep both scheme definitions and their coverage descriptions. Decide from what the generator actually emits whether the top-level OR stays as a fallback or is removed, and state the choice in the PR.
  4. Fix the description nit from the same gate: it names `VALIDATION_FAILED` among the error codes, but a schema failure answers `BAD_REQUEST` (measured on `/api/rpc/listTodos` with a wrong body). List only codes the API really returns.
- **Acceptance Criteria**:
  - `/api/spec.json` from a production build carries per-operation `security`: all four storefront paths `[{storefrontKey: []}]`, admin paths `[{sessionCookie: []}]`, and none of them the OR pair.
  - Scalar at `/api` selects `storefrontKey` in the auth panel for `#POST/storefront/catalog/list` and `sessionCookie` for an admin path (DOM check + two screenshots).
  - The document is still OpenAPI 3.1.x with the same 161 paths, both schemes, both servers, and zero leftover template strings.
  - `openapi.test.ts` asserts per-path security for the four storefront paths and a sample of admin paths, and fails when an operation inherits the OR pair; negative control shown.
  - The description names no error code the API does not return.
  - `bun run verify` exit 0; `/api/rpc` untouched.
- **Gate**: `bun run verify` (Exit 0) + `openapi.test.ts` + production-build curl against `/api/spec.json` + Scalar DOM probe (2 screenshots).
- **Verification Evidence (2026-11-23, BE Dev)**:
  - Files: `src/routes/api.$.ts` (top-level `security` removed, description corrected) and `src/orpc/__test__/openapi.test.ts`, plus the two places the annotation has to live — `src/orpc/procedure.ts` (the shared builder every admin procedure is built from) and `src/orpc/contract/storefront.ts` (the generator reads `route.spec` off the contract). No `src/orpc/router/*` file was edited and none of the 161 procedures changed.
  - Mechanism, measured against the installed package (`@orpc/openapi` **1.15.0**, resolved from `^1.13.6` by `bun.lock`): there is **no** `spec.security` on a procedure. Admin paths are annotated with `oo.spec(staffMembershipMiddleware, { security: [{ sessionCookie: [] }] })`; `customOpenAPIOperation` proxies the middleware and `applyCustomOpenAPIOperation` reads the marker off `contract["~orpc"].middlewares`, so every procedure built from `staffProcedure` is covered (also through `requireModule`/`requireCatalogWrite`/…), and a flattened alias such as `/listOrders` is the same procedure object as its nested `/orders/list`. The staff middleware body was moved into a named constant so it can carry the marker; behaviour is unchanged.
  - Storefront paths cannot use that hook: `implement(storefrontContract)` exposes its chain to the generator only as the base contract, so a middleware marker is invisible there (probe: the chain had 1 middleware carrying the marker, the document still emitted `security: undefined`). They declare `route({ spec: withStorefrontKey })` on the **contract** instead; an implementation-side `.route()` is ignored (probed both ways). Function form keeps operationId/parameters/responses — the object form would replace the whole operation.
  - Merge behaviour, measured with a throwaway probe (top-level OR + one annotated and one unannotated procedure): the annotated operations carried **only** their own array and the unannotated one carried none — an operation's own `security` **replaces** the top-level array for that operation instead of accumulating, while anything undeclared still inherits the fallback.
  - Decision: **top-level `security` removed** from `openApiSpecGenerateOptions`. With all 161 operations declaring their own scheme the OR was dead weight, and as a fallback it would silently let a future unannotated procedure accept either scheme; the invariant test now fails instead, so no fallback is needed for safety.
  - Document (generated from the route's exported options + the real router): **OpenAPI 3.1.1**, **161 paths / 161 operations**, **no** top-level `security`, distribution **157 × `[{sessionCookie:[]}]` + 4 × `[{storefrontKey:[]}]`**, **0** operations without a scheme and **0** carrying the OR pair; the four storefront paths are exactly `/storefront/catalog/list`, `/storefront/catalog/bySlug`, `/storefront/collections/list`, `/storefront/collections/bySlug`; `/listTodos` and `/addTodo` are still filtered out.
  - Test `openapi.test.ts` is now **11 tests**: every operation declares exactly one scheme and never the OR pair (161-operation canary), the four storefront paths → `storefrontKey`, an admin sample (`/staff/me`, `/products/list`, `/orders/list`, `/dashboard/summary`) → `sessionCookie`, no top-level `security`, and the description names `BAD_REQUEST` instead of `VALIDATION_FAILED`. **Negative control: new tests against unmodified code → 5 failed / 6 passed** (invariant, both path groups, description nit); after the change **11/11 pass**.
  - Description nit: a schema failure answers **400 `BAD_REQUEST`** ("Input validation failed", measured on `POST /api/rpc/listTodos` with `{"json":"not-an-object"}`), so the text no longer advertises `VALIDATION_FAILED`. Out of scope, worth a follow-up: `VALIDATION_FAILED` is not in oRPC's `COMMON_ORPC_ERROR_DEFS`, so the two deliberate throws in `src/orpc/router/shipping.ts` fall back to **HTTP 500**.
  - Production build (`bun run build` + `node .output/server/index.mjs` on `:3100`): `GET /api` → **200**, HTML **306,668 bytes**, "Shop Admin API" + `@scalar/api-reference`; `GET /api/spec.json` → **200**, **256,223 bytes**, OpenAPI **3.1.1**, **161 paths**, per-operation `security` as above (157/4, no OR, no top-level), both schemes, both servers, zero leftover strings. Scalar DOM probe (Playwright 1.62.0 / chromium, 1440×900) on the rendered operation cards: `#POST/storefront/catalog/list` → Shell Curl `--header 'x-storefront-key: YOUR_SECRET_TOKEN'` and no `better-auth.session_token`; `#POST/products/list` → `--cookie 'better-auth.session_token=YOUR_SECRET_TOKEN'` and no `x-storefront-key`. Screenshots: `e2e/screenshots/task-16-4/be-164-scalar-storefront-auth.png` and `…/be-164-scalar-admin-auth.png`.
  - `/api/rpc` untouched: `POST /api/rpc/listTodos {"json":{}}` → **200** with data; `GET /api/nope` → **404**.
  - Gate: `bun run verify` **exit 0** — prettier clean, eslint 0 errors (1 pre-existing warning in `src/features/orders/__test__/model.test.ts`), `tsc --noEmit` clean, `vite build` ok, `scan-secrets` PASSED, **139 files / 1423 tests passed** (21 db files skipped without `QC_TEST_DATABASE_URL`). No database code touched, so `test:db` is unchanged.

- **Reference**: https://orpc.dev/docs/openapi/scalar (`@orpc/openapi` `^1.13.6` → 1.15.0 per `bun.lock`; the per-operation hooks are `oo.spec` on a middleware and `route.spec` on a contract — see the corrected description above).

- **Follow-up (2026-11-23, band 13 gate)**: `TASK-16.5` — the two `VALIDATION_FAILED` throws in `src/orpc/router/shipping.ts` answer 500 because that code is missing from oRPC's status table; filed as its own task.

### [x] TASK-16.5: Shipping rate validation answers 500 instead of a 4xx code [COMPLETED 2026-11-23]

- **Owner**: Backend
- **Size**: S (1 slot)
- **Dependencies**: none
- **Files**:
  - Modify: `src/orpc/router/shipping.ts`
  - Modify: `src/orpc/__test__/shipping-tax.db.test.ts` (it already builds `createProcedureClient` against a seeded Postgres store/staff, so both branches can be exercised there)
- **Description**:
  1. `updateShippingRate` throws `ORPCError("VALIDATION_FAILED", ...)` on two user-input branches: a `flat` rate given `minValue`/`maxValue`, and `maxValue < minValue`. oRPC derives the HTTP status as `status ?? defs[code]?.status ?? 500`, and `VALIDATION_FAILED` is not in its status table, so both reach the client as **500 INTERNAL_SERVER_ERROR** with a code the client cannot act on (measured during the `#247` gate on the installed 1.15.0 bundle).
  2. Keep the `VALIDATION_FAILED` code (it is the documented error code) and pass **`status: 400` explicitly** on both throws, the same way the other custom codes in this codebase do (`INVALID_STATE_TRANSITION`, `INSUFFICIENT_STOCK`, `MEDIA_IN_USE` all pass their status). A sweep of `src/` at band 13 found 11 thrown codes, 4 outside oRPC's own table, and **only these two throws omit the status** — this is a two-line fix, not a sweep.
  3. `updateShippingRate` has **no test at all** today (grep), which is why the 500 was invisible. Add the two cases to `shipping-tax.db.test.ts`: flat rate with a threshold, and `maxValue < minValue`; assert the wire `code` **and** `status` rather than only that the call rejects.
  4. Record the rule in the task evidence/PR: a custom code outside oRPC's status table must always carry an explicit `status`, or it silently becomes 500.
- **Acceptance Criteria**:
  - Both branches answer **400** with `code: "VALIDATION_FAILED"` through `/api/rpc`, never 500.
  - The rejection condition and its human message are unchanged.
  - Both new tests fail if the `status` is removed (negative control shown in the PR).
  - `bun run verify` exit 0; `bun run test:db` green with `QC_TEST_DATABASE_URL`.
- **Gate**: `bun run verify` (Exit 0) + `bun run test:db` + a real RPC probe with a signed-in session showing `status: 400` and the code.
- **Verification Evidence (2026-11-23, BE Dev)**:
  - Files: `src/orpc/router/shipping.ts` (the two throws keep the documented `VALIDATION_FAILED` code and message, now with an explicit `status: 400` and a comment saying why) and `src/orpc/__test__/shipping-tax.db.test.ts` (new test, `updateShippingRate` had none). Nothing else touched.
  - The two branches are only reachable when the **merged** state contradicts the stored row, and the test drives exactly that: `UpdateShippingRateInputSchema.refine` already rejects a body that carries both thresholds or `type: "flat"` with thresholds (that path answers `BAD_REQUEST` at input validation), so the handler's checks exist for the state it computes from the existing row. Test setup: a stored `price_based` rate (`minValue: 1000`, `maxValue: 5000`), then (a) `{ type: "flat" }` — payload passes the schema, the handler sees the stored 1000; (b) `{ maxValue: 500 }` — the schema cannot compare the pair, the handler compares with the stored 1000. Both assert `code: "VALIDATION_FAILED"`, `status: 400` and the unchanged human message, and the row is verified untouched afterwards (`price_based`, min 1000, max 5000).
  - **Negative control**: with the two `status: 400` lines removed the new test fails with `"status": 500` (the exact defect this task files); restoring them → 5/5 green in `shipping-tax.db.test.ts`.
  - **Production RPC probe** (`bun run build`, then `node --env-file=<scratch env> .output/server/index.mjs` on `:3104`): database was a **scratch Postgres 16 in Docker** (port 55434) migrated with `bun run db:migrate` (36 tables) — **no production DB was touched**. Signed up a real owner through `POST /api/auth/sign-up/email` (`200`, session `200`) and verified the user row existed **in the scratch DB** before seeding `staff_members` (`role: owner`, `status: active`) for it. Then over `/api/rpc`: `shipping/createZone` `200` → `shipping/createRate` `200` → `shipping/updateRate {"type":"flat"}` → **HTTP 400** `{"code":"VALIDATION_FAILED","status":400,"message":"Flat shipping rate cannot have min or max thresholds"}` → `shipping/updateRate {"maxValue":500}` → **HTTP 400** `{"code":"VALIDATION_FAILED","status":400,"message":"Maximum threshold must be greater than or equal to minimum threshold"}` → positive control (valid rename) `200` → the stored row was still `price_based | min=1000.00 | max=5000.00`. Probe rows removed afterwards.
  - Rule for later work: a custom code that is not in oRPC's `COMMON_ORPC_ERROR_DEFS` must pass `status` explicitly — `status ?? defs[code]?.status ?? 500`, so omitting it silently turns a user-input error into a 500. The other three custom codes in this codebase already do it (`INVALID_STATE_TRANSITION`/`INSUFFICIENT_STOCK` → 400, `MEDIA_IN_USE` → 409).
  - Gate: `bun run verify` **exit 0** — prettier/eslint/tsc/build/scan-secrets clean, **139 files / 1423 tests passed** (103 skipped without `QC_TEST_DATABASE_URL`; the db file's 5 tests skip). `bun run test:db` with `QC_TEST_DATABASE_URL` on the scratch DB: **exit 0 — 22 files / 109 tests passed**, including `shipping-tax.db.test.ts` 5/5.

- **Reference**: QC's band 13 measurement (`status ?? defs[code]?.status ?? 500`) and BE Dev's sweep of all 11 thrown codes, both on `origin/dev` `f089a95`.

## Phase 17: Classic Swagger UI for the Storefront API [COMPLETED 2026-11-25]

> **Requested by the user 2026-11-25**: "tạo 1 phase task dựng 1 bản swagger cổ điển, cho các route storefront" — a classic Swagger UI page for the four public storefront routes, built in a scheduler slot. `/api` keeps the full Scalar reference for all 161 operations; this phase adds a second, storefront-only page.

### [x] TASK-17.1: Classic Swagger UI for the four `storefront.*` operations [COMPLETED 2026-11-25]

- **Owner**: Backend
- **Size**: S (1 slot)
- **Dependencies**: TASK-16.3, TASK-16.4 (merged 2026-11-23 — the document and its per-operation security already exist)
- **Files**:
  - Modify: `src/routes/api.$.ts` (a second `OpenAPIReferencePlugin` on the same handler)
  - Modify: `src/orpc/__test__/openapi.test.ts` (assert the storefront document next to the main one)
- **Description**:
  1. The installed `@orpc/openapi` is **1.15.0** and its reference plugin already supports the classic UI: `OpenAPIReferencePluginOptions.docsProvider?: "scalar" | "swagger"` (measured in `node_modules/@orpc/openapi/dist/plugins/index.d.ts`). **Do not hand-write a Swagger HTML page** and do not add a `swagger-ui` dependency — add a second plugin instance beside the existing Scalar one.
  2. Mount it on the same `OpenAPIHandler` in `src/routes/api.$.ts`: `docsProvider: "swagger"`, `docsPath: "/swagger"` → page at **`/api/swagger`**; `specPath: "/swagger/spec.json"` → document at **`/api/swagger/spec.json`**. The handler prefix stays `/api`, so the REST paths do not move and `/api/storefront/catalog/list` keeps answering exactly as today. Multiple `OpenAPIReferencePlugin` instances are supported: each owns its own generator + `specGenerateOptions`, and the composite runs them in `order`, so only the plugin whose `docsPath`/`specPath` matches answers — verify `/api/swagger` is not swallowed by the Scalar plugin or the RPC dispatch, and that `POST /api/storefront/catalog/list` is unchanged (the docs interceptor only serves **unmatched GET** requests; it runs after `next()` and returns early on a match).
  3. The second document carries **only** the four storefront operations. Export a second generate-options object next to `openApiSpecGenerateOptions` (so the test asserts what the route serves) with `filter: ({ path }) => path[0] === "storefront"` → exactly `/storefront/catalog/list`, `/storefront/catalog/bySlug`, `/storefront/collections/list`, `/storefront/collections/bySlug`. Keep the same `servers` (dev + production, both under `/api`) so "Try it out" resolves to `https://shop-admin.filixer.uk/api/storefront/...`.
  4. Its `components.securitySchemes` carries **only `storefrontKey`** (`apiKey`, `in: header`, `name: x-storefront-key`); drop `sessionCookie`, which this document never uses. The four operations already declare `security: [{ storefrontKey: [] }]` from TASK-16.4 — keep the scheme they reference, or the document is invalid.
  5. Give it its own `info.title` / `info.description` (e.g. "Shop Admin — Storefront API"): server-to-server only, key in the `x-storefront-key` header, session cookie not accepted, and a call without the key answers `401`.
  6. **Pin the UI assets (decision 2026-11-25, Chief).** Use the plugin's native Swagger path with `docsScriptUrl` / `docsCssUrl` pinned to one `swagger-ui-dist` 5.x version served from unpkg — not `latest`, and **not** self-hosted. Rationale: the docs UI already loads from a CDN (Scalar via jsDelivr), the plugin's renderer has no SRI hook, and self-hosting would add a ~1 MB dependency plus asset-serving plumbing for a page that never runs app code. Check the pinned version live at implementation time (the type docs mention 5.17.14 — take a current patched 5.x) and record the exact URL/version in the evidence. If the pinned URL does not serve, **stop and report** — do not silently fall back to an unpinned URL.
  7. Keep everything else as it is: `/api` (Scalar, 161 operations), `/api/spec.json` (161 paths, 157 `sessionCookie` + 4 `storefrontKey`, no top-level `security`), `/api/rpc`, and the 404 for unknown paths.
- **Acceptance Criteria**:
  - `GET /api/swagger` → **200** HTML that boots **Swagger UI** (`SwaggerUIBundle`), titled for the storefront API — not Scalar; the page embeds the document (the Swagger renderer receives the spec inline instead of fetching `specPath`).
  - `GET /api/swagger/spec.json` → **200** OpenAPI 3.1.x with **exactly 4 paths / 4 operations**, all `storefront.*`, each `security: [{ storefrontKey: [] }]`; `securitySchemes` contains `storefrontKey` and **not** `sessionCookie`; no admin path (`/products/list`, `/orders/list`, …) appears.
  - `GET /api` and `GET /api/spec.json` are unchanged in shape: Scalar still renders and the document still has **161 paths** with the 157/4 split.
  - `openapi.test.ts` generates both documents from the route's exported options: the storefront one has exactly the four paths, only `storefrontKey`, and no admin path; the main one still has 161. **Negative control**: removing the `filter` makes the new assertions fail (admin paths appear); restore → green.
  - Production build probe (`bun run build` + `node .output/server/index.mjs`): all four URLs answer, `/api/swagger` HTML embeds the four-path spec, and one Playwright screenshot shows Swagger UI listing the four operations with `x-storefront-key` available in Authorize.
  - `bun run verify` exit 0.
- **Gate**: `bun run verify` (Exit 0) + `openapi.test.ts` + production-build curl on the four URLs + one Swagger UI screenshot.
- **Note (2026-11-25)**: the page and the document are verifiable **without** any secret. "Try it out" only works after `STOREFRONT_API_KEY` exists on the server (`TASK-16.1`); until then the call answers `401 "Storefront API key is not configured on server"` — the expected state, not a defect of this task.
- **Verification Evidence (2026-11-25, BE Dev)**:
  - Files: `src/routes/api.$.ts` (a second `OpenAPIReferencePlugin` plus its exported `storefrontOpenApiSpecGenerateOptions`; the storefront scheme definition was lifted into one const used by both documents so they cannot drift) and `src/orpc/__test__/openapi.test.ts` (11 → **16** tests). Screenshots under `e2e/screenshots/task-17-1/`. No router, schema or dependency change: `swagger-ui` was **not** added to `package.json`.
  - **Pinned assets**: `swagger-ui-dist` **5.36.0** from unpkg — `https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui-bundle.js` and `.../swagger-ui.css`. Checked live at implementation time: both answer `200` (1,806,268 B and 205,828 B). 5.36.0 is the current stable 5.x (published 2026-11-23; 5.35.1 → 5.36.0 adds opt-in OAS 3.1 schema views, relevant because the document is 3.1.1). The plugin's built-in default is unpinned `swagger-ui-dist` (`latest`), so `docsScriptUrl`/`docsCssUrl` are set explicitly rather than inherited.
  - **Second document** (generated from the route's exported options, same router): OpenAPI **3.1.1**, title `Shop Admin — Storefront API`, servers `http://localhost:3000/api` + `https://shop-admin.filixer.uk/api`, **4 paths / 4 operations** — `/storefront/catalog/list`, `/storefront/catalog/bySlug`, `/storefront/collections/list`, `/storefront/collections/bySlug` — each `security: [{ storefrontKey: [] }]`; `components.securitySchemes` = `["storefrontKey"]` only (`apiKey`, `in: header`, `name: x-storefront-key`); no top-level `security`; `filter: ({ path }) => path[0] === "storefront"`.
  - **Main document untouched**: `/api` still Scalar (`Scalar.createApiReference` present, no `SwaggerUIBundle`), `/api/spec.json` still **161 paths / 161 operations**, **157 `[{sessionCookie: []}]` + 4 `[{storefrontKey: []}]`**, top-level `security` undefined, both schemes present.
  - **Tests** (`openapi.test.ts`, 16/16): four new assertions on the storefront document (exactly the four paths and no other; only `storefrontKey`, and the serialized document contains neither `sessionCookie` nor `better-auth.session_token`; own title/description/servers; main document still 161 with both schemes) plus one route-wiring assertion that `GET /api/swagger` and `GET /api/swagger/spec.json` answer `200` on the shared handler. Body assertions stay on the production build: the plugin answers with a `File` body that jsdom cannot consume (measured: `res.text()` yields `"[object File]"`, 13 chars).
  - **Negative control**: with the storefront `filter` removed the suite goes **2 failed / 14 passed** — the document grows to 163 paths (admin operations appear) and `sessionCookie` shows up in it; restoring the filter → **16/16** green, `git status` clean.
  - **Production build probe** (`bun run build` → `node .output/server/index.mjs` on `:3110`): env was a throwaway file with a **non-listening** `DATABASE_URL` (`127.0.0.1:1`) — the docs pages issue no query, so **no database was touched at all** (no production DB, no scratch DB needed). Results: `GET /api` **200 / 306,668 B** HTML (Scalar), `GET /api/spec.json` **200 / 256,223 B** (same bytes as the band 13 gate), `GET /api/swagger` **200 / 8,332 B** HTML, `GET /api/swagger/spec.json` **200 / 7,009 B**, `GET /api/nope` **404**. The Swagger page carries `<script src="https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui-bundle.js">`, the pinned CSS link, `SwaggerUIBundle(...)`, the storefront title, and the document **inline** (`"spec":{...}` — the plugin's `escapeJsonForHtml` writes `/` as `\u002F`, so path matching on the raw HTML has to account for that); it contains no `Scalar.createApiReference` and no `sessionCookie`.
  - **Playwright DOM** on that production build (chromium-1255): page title `Shop Admin — Storefront API`, info block `… 1.0.0 OAS 3.1`, exactly **4** `.opblock` entries with the four storefront paths, and the Authorize dialog lists **only `storefrontKey (apiKey)`** (`Name: x-storefront-key`, `In: header`). Two screenshots: `be-171-swagger-storefront.png`, `be-171-swagger-authorize.png`.
  - **Unchanged behaviour**: `POST /api/storefront/catalog/list` still answers **401** `{"defined":false,"code":"UNAUTHORIZED","status":401,"message":"Storefront API key is not configured on server"}` — the documented pre-`STOREFRONT_API_KEY` state, not a regression of this task.
  - Gate: `bun run verify` **exit 0** — prettier/eslint/tsc/build/scan-secrets clean, **139 files / 1428 tests passed** (103 skipped without `QC_TEST_DATABASE_URL`).

- **Reference**: `@orpc/openapi` 1.15.0 plugin source (`dist/plugins/index.mjs`), verified by BE Dev and Chief on 2026-11-25: the docs/spec interceptor serves only unmatched **GET** requests; `docsPath` / `specPath` default to `/` and `/spec.json`; each plugin instance owns its generator + `specGenerateOptions` and the composite orders them (`order`), so two documents coexist; the generated document's `servers` comes from the prefix unless `specGenerateOptions.servers` overrides it (it does in this route); and the Swagger renderer embeds the document into the page HTML rather than fetching the spec URL.
