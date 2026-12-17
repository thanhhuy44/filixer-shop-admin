# filixer-shop-admin

A Shopify-style e-commerce admin built end to end on **TanStack Start** — catalog, collections, multi-warehouse inventory, orders, campaigns, discounts, customers, audit logs, dashboard and settings — with typed oRPC APIs, Drizzle ORM migrations on PostgreSQL, better-auth sessions and a full verification gate.

> Production-style portfolio project. This is the source repository, not a hosted store.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | TanStack Start (SSR, file-based routing), TanStack Router, TanStack Query |
| Language | TypeScript, React 19 |
| API | oRPC with Zod v4 input/output schemas |
| Database | PostgreSQL + Drizzle ORM / drizzle-kit migrations |
| Auth | better-auth (owner bootstrap, sessions, role-aware admin access) |
| UI | shadcn/ui on Base UI, Tailwind CSS v4, Lucide icons |
| Payments | VNPay redirect + signed IPN callback route |
| Tests | Vitest + Testing Library, Playwright e2e, sequential DB tests |
| Runtime | Bun |

## Feature domains

- **Products** — CRUD, variants, pricing, media uploads and gallery.
- **Collections** — curated groupings, product assignment and ordering.
- **Inventory** — stock levels across multiple warehouse locations, adjustments and concurrency-aware updates.
- **Orders** — order list, detail, status transitions and fulfilment flow.
- **Campaigns** — marketing campaigns with scheduling and storefront placement.
- **Discounts** — discount rules, conditions, usage limits and scheduling.
- **Customers** — customer records and order history.
- **Audit logs** — a traceable record of admin actions.
- **Dashboard** — store overview and metrics.
- **Settings** — store configuration and staff/access settings.
- **Storefront API** — server-to-server catalog endpoints authenticated with a storefront API key.

## Architecture

```text
Browser (TanStack Router routes, feature contexts, modals)
   │  TanStack Query cache
   ▼
oRPC procedures (typed contracts, Zod validation)
   │
   ├─ better-auth sessions / access
   ├─ Drizzle ORM schema + migrations
   ▼
PostgreSQL

VNPay redirect ──▶ /api/payments/vnpay/ipn (signed callback route)
```

Source layout: `src/features/<domain>/` (context, components, modals, tests), `src/routes/` (file-based TanStack Router), `src/orpc/` (typed procedures), `src/db/` (Drizzle schema, migrations, seeds).

## Getting started

Requirements: Bun, PostgreSQL.

```bash
bun install
cp .env.example .env.local
```

Fill in at least:

- `DATABASE_URL` — PostgreSQL connection string
- `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`
- `OWNER_EMAIL`, `OWNER_PASSWORD` — initial owner account for seeding
- `S3_*`, `VNPAY_*`, `STOREFRONT_API_KEY` — needed from the related features onward

Then migrate and bootstrap the first owner:

```bash
bun run db:migrate
OWNER_EMAIL="owner@example.com" OWNER_PASSWORD="<your-password>" bun run db:seed
bun dev
```

Open `http://localhost:4333` and sign in at `/sign-in`. Optional demo catalog (50 products, 10 collections, 100 orders, 3 warehouses, idempotent):

```bash
bun run db:seed --parity
```

## Scripts

| Script | Purpose |
|---|---|
| `bun dev` | Dev server (port 4333) |
| `bun run build` / `bun run start` | Production build / start |
| `bun run test` | Vitest unit and UI tests |
| `bun run ui:gate` | Feature UI tests |
| `bun run test:db` | Sequential database tests (needs `QC_TEST_DATABASE_URL`) |
| `bun run e2e` | Playwright e2e |
| `bun run verify` | Format check, eslint, `tsc --noEmit`, build, secret scan, Vitest |
| `bun run scan:secrets` | Repository secret scan |
| `bun run db:generate` / `db:migrate` / `db:studio` | Drizzle migrations / studio |

## Quality

- **160 Vitest test files** across features and procedures, plus **68 Playwright e2e files**.
- Sequential database tests for inventory concurrency, conflict mapping and address handling.
- `bun run verify` is the single quality gate: format → lint → typecheck → build → secret scan → tests.

## License

No license file is included in this repository; all rights reserved by the author unless stated otherwise.
