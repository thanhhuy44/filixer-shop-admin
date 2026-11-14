import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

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

const waitForHydration = async (page: Page): Promise<void> => {
  // SSR markup is in the document before React hydrates, and a fill/click in
  // that window only touches the DOM (no handler runs). React stamps the nodes
  // it manages with a `__reactFiber$<id>` key during hydration, so waiting for
  // one inside the shell is a side-effect-free "handlers are live" signal.
  await page.waitForFunction(
    () => {
      const nodes = Array.from(
        document.querySelectorAll("main, [data-testid='admin-sidebar']"),
      );

      return nodes.some((node) =>
        Object.keys(node).some((key) => key.startsWith("__reactFiber$")),
      );
    },
    null,
    { timeout: 30_000 },
  );

  // A dev-server HMR error overlay (transient "aborted" socket) would swallow
  // clicks; the specs are a browser contract, not an HMR test.
  await page.evaluate(() => {
    document.querySelector("vite-error-overlay")?.remove();
  });
};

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

  // 2. A full page load is served by the route loader's SSR prefetch: the rows
  //    are in the document before any client RPC can run (Phase 14). Assert the
  //    render here, not the trace.
  await page.goto("/admin/collections", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("collections-page")).toBeVisible();
  const rows = page.locator("[data-testid^='collection-row-']");
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(0);

  expect(rpc).toContain("200 staff/me");
  // No auth failure anywhere: with the header-forwarding fix this is the line
  // that regresses first if the RPC context stops receiving request headers.
  expect(rpc.filter((call) => call.startsWith("401"))).toEqual([]);

  // 3. Client-side navigation runs the loader in the browser, so the RPC trace
  //    is the proof that the database answered (and not a cached render). The
  //    dashboard is loaded fresh first: otherwise the list query from step 2 is
  //    still in the client cache and `ensureQueryData` would not call the RPC.
  await page.goto("/admin", { waitUntil: "domcontentloaded" });
  await waitForHydration(page);
  const beforeClientNav = rpc.length;

  await page.getByTestId("nav-item-collections").click();
  await expect(page.getByTestId("collections-page")).toBeVisible();
  await expect(rows.first()).toBeVisible();

  const clientNavCalls = rpc.slice(beforeClientNav);
  expect(
    clientNavCalls.some((call) =>
      call.startsWith("200 collections/listCollections"),
    ),
  ).toBe(true);
  expect(rpc.filter((call) => call.startsWith("401"))).toEqual([]);

  // 4. The smart editor asks the database to count matches for its rules. That
  //    RPC only fires on a client-side entry, so a full load no longer proves
  //    it — open it from the list instead.
  const detailStart = rpc.length;
  await page
    .locator(`[data-testid="collection-row-${SMART_ID}"] button`)
    .first()
    .click();

  const preview = page.getByTestId("rule-preview");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText(/\d/);

  const detailCalls = rpc.slice(detailStart);
  expect(
    detailCalls.some((call) =>
      call.startsWith("200 collections/getCollection"),
    ),
  ).toBe(true);
  expect(
    detailCalls.some((call) =>
      call.startsWith("200 collections/previewCollectionRule"),
    ),
  ).toBe(true);
  expect(rpc.filter((call) => call.startsWith("401"))).toEqual([]);
});
