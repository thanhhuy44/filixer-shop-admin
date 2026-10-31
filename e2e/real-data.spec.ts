import { expect, test } from "@playwright/test";

/**
 * Real-data proof — opt-in, gated on `E2E_REAL_DATA=1` plus a reachable
 * `DATABASE_URL`. This is the only spec that exercises the whole stack:
 * browser → POST /api/rpc → session → Postgres → rendered rows.
 *
 * It exists because the default suite cannot prove the data layer at all: the
 * configured database host is a Coolify-internal name, so every procedure call
 * either 401s or errors. See `e2e/fixtures/seed-real-data.sql` for the minimal
 * dataset (1 store, 1 owner user is created through sign-up, 4 products, 1 smart
 * and 1 manual collection).
 *
 * Every assertion checks the database actually answered (`200 .../procedure`),
 * not merely that the page rendered — a stale cache or a fixture could make a
 * screenshot look right, an RPC trace cannot.
 */

const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const SMART_ID =
  process.env.E2E_SMART_COLLECTION_ID ?? "50000000-0000-4000-a000-000000000601";

test.skip(
  process.env.E2E_REAL_DATA !== "1",
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

test("sign-in reaches the real data layer and renders database rows", async ({
  page,
}) => {
  const rpc: string[] = [];

  page.on("response", (response) => {
    const url = response.url();

    if (url.includes("/api/rpc/")) {
      rpc.push(
        `${response.status()} ${url.split("/api/rpc/")[1].split("?")[0]}`,
      );
    }
  });

  // 1. A real session: the form posts to better-auth, the guard then calls
  //    staff/me with the session cookie.
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  await expect(page).toHaveURL(/\/admin$/);

  // 2. Collections list is served by the database, not by an empty fallback.
  await page.goto("/admin/collections");
  await expect(page.getByTestId("collections-page")).toBeVisible();
  const rows = page.locator("[data-testid^='collection-row-']");
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(0);

  expect(rpc).toContain("200 staff/me");
  expect(
    rpc.some((call) => call.startsWith("200 collections/listCollections")),
  ).toBe(true);

  // No auth failure anywhere: with the header-forwarding fix this is the line
  // that regresses first if the RPC context stops receiving request headers.
  expect(rpc.filter((call) => call.startsWith("401"))).toEqual([]);

  // 3. The smart editor asks the database to count matches for its rules.
  await page.goto(`/admin/collections/${SMART_ID}`);
  const preview = page.getByTestId("rule-preview");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText(/\d/);

  expect(
    rpc.some((call) => call.startsWith("200 collections/getCollection")),
  ).toBe(true);
  expect(
    rpc.some((call) =>
      call.startsWith("200 collections/previewCollectionRule"),
    ),
  ).toBe(true);
});
