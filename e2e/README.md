# E2E harness

Default runs need no database: `bun run e2e` passes with an unreachable
`DATABASE_URL`, because the app is supposed to show an honest guard state
instead of a blank page.

The **dev staff stub is not a supported e2e mode** (`TASK-15.21`): it lives in
the browser bundle, while `/admin/*` without a session answers `307 → /sign-in`
from the server route guard, so the shell never renders and `bun run e2e:stubbed`
cannot produce its screenshots. Specs that need the shell sign in as the seeded
owner instead (`E2E_REAL_DATA=1` + a reachable `DATABASE_URL`).

Every run below is **opt-in** for the same reason: it needs something the
default environment does not have. Each is skipped unless its flag is set, so it
can never make the default suite depend on a database.

## `real-data.spec.ts` — the full stack, real database

Proves browser → oRPC → session → Postgres → rendered rows, which no other spec
can prove. Needs a reachable database with the fixture data.

```bash
# 1. throwaway Postgres (nothing persists after `docker rm -f`)
docker run -d --name qc-pg-test -e POSTGRES_PASSWORD=qcpass \
  -e POSTGRES_DB=shop_admin -p 127.0.0.1:55432:5432 postgres:18-alpine

# 2. schema + fixture data
DATABASE_URL=postgres://postgres:qcpass@127.0.0.1:55432/shop_admin bun run db:migrate
# bootstrap initial owner account via seeder:
DATABASE_URL=postgres://postgres:qcpass@127.0.0.1:55432/shop_admin \
  OWNER_EMAIL="qc-review@filixer.test" OWNER_PASSWORD="QcReview-2026!" bun run db:seed
psql "postgres://postgres:qcpass@127.0.0.1:55432/shop_admin" -f e2e/fixtures/seed-real-data.sql

# 3. run
E2E_REAL_DATA=1 DATABASE_URL=postgres://postgres:qcpass@127.0.0.1:55432/shop_admin \
  bunx playwright test e2e/real-data.spec.ts
```

The spec asserts the RPC trace (`200 staff/me`, `200 collections/listCollections`,
`200 collections/previewCollectionRule`) and that no `401` appears — a page can
look right from cache, an RPC trace cannot.

## `mobile-overflow.spec.ts` — TASK-15.6 mobile layout guard

Regression guard for the product editor at 390x844: it asserts
`scrollWidth === clientWidth`, that every box the QC sweep measured stays inside
the viewport, and that the variant matrix scrolls in its own container. A second
case pins the 1440x900 two-column layout (65/35, sidebar beside the main column)
so the mobile fix cannot flatten the desktop one.

It needs real rows in the matrix, so it shares the `real-data.spec.ts` fixture
and gate:

```bash
E2E_REAL_DATA=1 DATABASE_URL=postgres://postgres:qcpass@127.0.0.1:55432/shop_admin \
  bunx playwright test e2e/mobile-overflow.spec.ts
```

## `backend-error.spec.ts` — outage card and retry

A dead database is **not** enough to reach this state: `auth.api.getSession` fails
closed to "no session", so the app shows `auth-required` (measured 2026-10-31 with
a session cookie and an unreachable `DATABASE_URL`). The outage has to happen
after auth, so this spec injects a 500 oRPC envelope on `staff/me` and then clicks
the real retry button, asserting a second request is actually issued.

```bash
E2E_BACKEND_ERROR=1 bunx playwright test e2e/backend-error.spec.ts
```

No database required.

## Database Integration Tests (`test:db`)

`bun run test:db` executes real PostgreSQL tests across procedures using `QC_TEST_DATABASE_URL`. The suite runs with `--no-file-parallelism` (tuần tự) because database test files share the database connection and fixtures.

## `media.spec.ts` — ImageSelect flows (opt-in)

Needs the same scratch database as `real-data.spec.ts` (migrations + seeded
owner + `seed-real-data.sql`). The media RPC and the presigned S3 POST are
intercepted, so no bucket credentials or objects are touched.

```bash
E2E_MEDIA=1 DATABASE_URL=postgres://postgres:qcpass@127.0.0.1:55432/shop_admin \
  bunx playwright test e2e/media.spec.ts
```

Covers collection cover and banner desktop/mobile: open the picker, pick an
existing image, upload, remove/undo, and the `409 MEDIA_IN_USE` path. The two
upload cases are the regression guard for the live-`FileList` bug (clearing
`input.value` before copying `files` empties the list; a mocked FileList in a
unit test cannot reproduce it).

## `header-divider.spec.ts` and `phase-3-shots.spec.ts` — shell + review shots

Both need a rendered admin shell, so both sign in as the seeded owner
(`TASK-15.21`; the old browser-only staff stub cannot get past the server
guard) and run on the same scratch database as `real-data.spec.ts`:

```bash
E2E_REAL_DATA=1 DATABASE_URL=postgres://postgres:qcpass@127.0.0.1:55432/shop_admin \
  bunx playwright test e2e/header-divider.spec.ts e2e/phase-3-shots.spec.ts
```

`header-divider` asserts the header geometry (the separator belongs to the
mobile hamburger, and it is centred in the 56px bar). `phase-3-shots` writes the
three collection review images into `e2e/screenshots/phase-3/` from the seeded
records — `Hàng mới về` (smart, one rule) and `Bộ sưu tập Thu Đông` (manual).
Two former shots are retired in that file with the reason written next to them:
the "honest error state" (it documented a broken `DATABASE_URL`; guard states are
`smoke.spec.ts`) and the marketing read-only shot (needs a seeded marketing staff
row; role gating is covered by the RBAC unit tests and TASK-15.10's 403 test).
