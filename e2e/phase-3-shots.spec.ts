import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * Phase 3 review shots — REAL UI + REAL SEEDED DATA, opt-in only.
 *
 * These shots used to render curated JSON through `page.route` and relied on a
 * **browser-only** staff stub to get past the guard. That cannot work any more,
 * for two independent reasons (TASK-15.21):
 *
 * 1. `/admin/*` without a session answers **307 → /sign-in** from the server
 *    route guard, and a client-side stub only runs after that redirect.
 * 2. Since the Phase 14 SSR loader prefetch, the list/editor markup comes from
 *    the server on the first byte, so a client `page.route` handler can never
 *    decide what the screenshot shows.
 *
 * So the shots now sign in as the seeded owner and capture the real seeded
 * collections. `e2e/fixtures/seed-real-data.sql` ships the same two records the
 * curated fixture imitated — `Hàng mới về` (smart, one `price > 500000` rule)
 * and `Bộ sưu tập Thu Đông` (manual) — so the review images still show what an
 * operator sees, without fabricated payloads.
 *
 * Retired with this change (explicitly, not as silent skips):
 *
 *  - "what the list really does today without fixtures (honest error state)" —
 *    it documented the broken Coolify `DATABASE_URL` that did not resolve from
 *    the review machine. The suite now always runs against a real database, and
 *    the three guard states are covered by `e2e/smoke.spec.ts`.
 *  - "marketing sees the list read-only" — it needed a marketing-role session.
 *    Role gating is covered by the RBAC unit tests and the server-side `403`
 *    assertions of TASK-15.10; bringing the shot back needs a seeded marketing
 *    staff row, not a stub.
 *
 * Run against a seeded database:
 *
 *   E2E_REAL_DATA=1 DATABASE_URL=postgres://…/scratch \
 *     bunx playwright test e2e/phase-3-shots.spec.ts
 */

const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";

/** The two records `seed-real-data.sql` ships for the collection screens. */
const SMART_ID = "50000000-0000-4000-a000-000000000601";
const MANUAL_ID = "50000000-0000-4000-a000-000000000602";

const SHOTS_DIR = join(process.cwd(), "e2e", "screenshots", "phase-3");

test.skip(
  process.env.E2E_REAL_DATA !== "1" || !process.env.DATABASE_URL,
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

const signIn = async (page: Page): Promise<void> => {
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  await expect(page).toHaveURL(/\/admin$/);
};

/**
 * Same signal the flow specs use: React stamps the nodes it owns with a
 * `__reactFiber$<id>` key while hydrating, so waiting for one inside the shell
 * means the handlers are live — a click before that swaps the DOM without
 * opening anything (measured on the manual picker: `product-picker` never
 * appears without this wait).
 */
const waitForHydration = async (page: Page): Promise<void> => {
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
};

const shot = async (page: Page, name: string): Promise<void> => {
  await mkdir(SHOTS_DIR, { recursive: true });
  await page.screenshot({
    path: join(SHOTS_DIR, name),
    fullPage: true,
  });
};

test("collections list with rows", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/collections");
  await waitForHydration(page);

  await expect(page.getByTestId("collections-table")).toBeVisible();
  // Names, not uuids: the reviewer reads the rendered text.
  await expect(page.getByText("Hàng mới về")).toBeVisible();
  await expect(page.getByText("Bộ sưu tập Thu Đông")).toBeVisible();

  await shot(page, "collections-list.png");
});

test("smart collection editor with rule and live preview count", async ({
  page,
}) => {
  await signIn(page);
  await page.goto(`/admin/collections/${SMART_ID}`);
  await waitForHydration(page);

  const editor = page.getByTestId("collection-editor");
  await expect(editor).toBeVisible();
  await expect(editor).toContainText("Hàng mới về");

  // The rule builder renders the seeded `price > 500000` condition and the
  // preview count comes from `collections/previewCollectionRule`.
  const preview = page.getByTestId("rule-preview");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText(/\d/);
  await expect(editor).toContainText(/500[.,]?000/);

  await shot(page, "collection-editor-smart.png");
});

test("manual collection editor with product picker", async ({ page }) => {
  await signIn(page);
  await page.goto(`/admin/collections/${MANUAL_ID}`);
  await waitForHydration(page);

  const editor = page.getByTestId("collection-editor");
  await expect(editor).toBeVisible();
  await expect(editor).toContainText("Bộ sưu tập Thu Đông");

  await page.getByTestId("collection-add-products").click();
  const picker = page.getByTestId("product-picker");
  await expect(picker).toBeVisible();
  await expect(picker).toContainText("Áo thun Cotton");

  await shot(page, "collection-editor-manual-picker.png");
});
