import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { Client } from "pg";

import { INVENTORY_SEARCH_DEFAULTS } from "../src/features/inventory/schema";

/**
 * Phase 4 inventory proof — opt-in, gated on `E2E_REAL_DATA=1` plus a reachable
 * `DATABASE_URL`, exactly like `e2e/real-data.spec.ts`.
 *
 * The fixture-only dataset comes from `e2e/fixtures/seed-real-data.sql`: two
 * locations and four stock rows (two variants x two locations, one of them
 * low). A larger dataset (`bun run db:seed`, more rows than one page) must pass
 * too, so the grid is compared with the API **at the page window the grid
 * renders** — `INVENTORY_SEARCH_DEFAULTS.pageSize` — never a wider `limit`: a
 * `limit: 50` call compared two different page sizes and failed
 * `expected 40 / received 20` on the seeded dataset (TASK-15.17).
 *
 * Two things here can only be proven end to end: the grid refreshes **in place**
 * after a mutation (no reload), and a rejected adjustment tells the user why
 * instead of failing silently. The second one needs the database to disagree
 * with the screen, so the spec talks to Postgres directly — that is the whole
 * point of an opt-in real-data suite.
 */
const DATABASE_URL = process.env.DATABASE_URL;
const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";

/**
 * The grid's first page holds `INVENTORY_SEARCH_DEFAULTS.pageSize` rows, so the
 * API comparison must ask for the same window. Taken from the URL contract
 * instead of a literal here: a page-size default change must not silently turn
 * this spec into the same wrong comparison again.
 */
const PAGE_SIZE = INVENTORY_SEARCH_DEFAULTS.pageSize;

test.skip(
  process.env.E2E_REAL_DATA !== "1" || !DATABASE_URL,
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

/**
 * Available is the last numeric cell: the row shows committed (always 0 in the
 * MVP) then available, and the available cell also carries the stock badge for
 * low/out rows ("3\nSắp hết"), so it is not purely digits.
 */
const lastNumber = (cells: string[]): number => {
  const matches = cells
    .map((text) => text.trim().match(/^(\d+)/))
    .filter((match): match is RegExpMatchArray => match !== null);

  return Number(matches[matches.length - 1][1]);
};

const SEEDED_STOCK = [
  { sku: "AT-001-S", location: "Kho HCM", quantity: 62 },
  { sku: "AT-001-S", location: "Kho Hà Nội", quantity: 3 },
  { sku: "AT-001-M", location: "Kho HCM", quantity: 16 },
  { sku: "AT-001-M", location: "Kho Hà Nội", quantity: 54 },
];

/**
 * Tests mutate stock, so each one starts from the fixture's numbers instead of
 * whatever the previous run left behind — otherwise a failing test poisons the
 * next run (the first version of this file did exactly that).
 */
const resetStock = async (): Promise<void> => {
  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();

  try {
    for (const seeded of SEEDED_STOCK) {
      await sql.query(
        `update inventory_levels set quantity = $3
          where variant_id = (select id from product_variants where sku = $1)
            and location_id = (select id from locations where name = $2)`,
        [seeded.sku, seeded.location, seeded.quantity],
      );
    }
  } finally {
    await sql.end();
  }
};

test.beforeEach(async () => {
  await resetStock();
});

interface InventoryListPayload {
  items: { available: number }[];
  total: number;
}

/**
 * Ask the API exactly what the grid asks for: page 1 at the default page size,
 * with the same server-side filters. The response's `total` is the count of
 * every matching row, while `items` is the page the grid is showing.
 */
const listLevels = async (
  page: Page,
  input: { stockStatus?: "all" | "low" | "out" | "in" } = {},
): Promise<InventoryListPayload> => {
  const response = await page.request.post("/api/rpc/inventory/listLevels", {
    data: { json: { page: 1, limit: PAGE_SIZE, ...input } },
  });
  expect(response.ok()).toBe(true);

  const payload = (await response.json()) as { json: InventoryListPayload };
  return payload.json;
};

const signIn = async (page: Page): Promise<void> => {
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  await expect(page).toHaveURL(/\/admin$/);
};

/**
 * SSR ships the page markup before React hydrates; a fill/click in that window
 * touches the DOM but no handler runs (the URL or dialog stays unchanged).
 * React stamps the nodes it owns with a `__reactFiber$<id>` key while
 * hydrating, so waiting for that key inside the shell is a side-effect-free
 * "handlers are live" signal: there is no probe interaction and no retried
 * click.
 */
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

const gotoAdmin = async (page: Page, path: string): Promise<void> => {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await waitForHydration(page);
};

const quantities = async (page: Page): Promise<number[]> => {
  const rows = page.locator('[data-testid="inventory-table"] tbody tr');
  const count = await rows.count();
  const values: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const cells = await rows.nth(index).locator("td").allInnerTexts();
    values.push(lastNumber(cells));
  }
  return values;
};

test("inventory overview renders what the API returned and filters server-side", async ({
  page,
}) => {
  await signIn(page);
  await gotoAdmin(page, "/admin/inventory");
  await page.waitForSelector('[data-testid="inventory-table"]');

  // Compare the grid to the server's own answer instead of to hard-coded
  // numbers: the point of the screen is that it renders the database, so a
  // neighbour suite mutating stock must not turn this into a red herring.
  // Same page window as the grid (default `pageSize`); a wider `limit` here
  // compared two different page sizes (TASK-15.17).
  const firstPage = await listLevels(page);
  const fromApi = firstPage.items.map((item) => item.available);

  const rows = page.locator('[data-testid="inventory-table"] tbody tr');
  await expect(rows).toHaveCount(fromApi.length);
  expect(await quantities(page)).toEqual(fromApi);

  // The footer counts every row matching the filter, not just the page window,
  // so it is an independent check that the API and the grid share filters.
  await expect(page.getByTestId("inventory-total")).toHaveText(
    new RegExp(`:\\s*${firstPage.total}$`),
  );

  const low = await listLevels(page, { stockStatus: "low" });
  await page.getByText("Sắp hết hàng", { exact: true }).first().click();
  await expect(page).toHaveURL(/stockStatus=low/);
  await expect(rows).toHaveCount(low.items.length);

  const out = await listLevels(page, { stockStatus: "out" });
  await page.getByText("Hết hàng", { exact: true }).first().click();
  await expect(page).toHaveURL(/stockStatus=out/);
  await expect(rows).toHaveCount(out.items.length);

  // A search that matches nothing must show the empty state, not an empty grid.
  await gotoAdmin(page, "/admin/inventory?q=zzz-no-such-sku");
  await expect(page).toHaveURL(/q=zzz-no-such-sku/);
  await expect(page.getByTestId("inventory-empty")).toBeVisible();
});

test("an adjustment refreshes the grid in place and a refused one explains itself", async ({
  page,
}) => {
  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();
  const restore: { sku: string; locationName: string; quantity: number }[] = [];

  try {
    await signIn(page);
    await gotoAdmin(page, "/admin/inventory");
    await page.waitForSelector('[data-testid="inventory-table"]');

    let navigations = 0;
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) navigations += 1;
    });

    // --- the happy path: +3 must show up without a reload -------------------
    // Pick a row with real stock: a refused -5 only reaches the server if the
    // dialog's own check (result >= 0) passes first. Read the same page window
    // the grid shows, so `targetIndex` indexes the rendered row, not a wider
    // API page (TASK-15.17).
    const listing = await listLevels(page);
    const targetIndex = listing.items.findIndex((item) => item.available >= 5);
    expect(targetIndex).toBeGreaterThanOrEqual(0);

    const row = page
      .locator('[data-testid="inventory-table"] tbody tr')
      .nth(targetIndex);
    const cells = await row.locator("td").allInnerTexts();
    const sku = cells[1];
    const locationName = cells[2];
    const before = lastNumber(cells);
    const navigationsBefore = navigations;

    // The grid is ordered by `updatedAt desc`, so the adjusted row jumps to the
    // top and an index would point at a different row afterwards. Locate this
    // row by its content instead, and put its quantity back in `finally` so a
    // second run starts from the same numbers (the seeded dataset has rows
    // outside `SEEDED_STOCK`, which `resetStock` cannot restore).
    const rowOfTarget = (): Locator =>
      page
        .locator('[data-testid="inventory-table"] tbody tr')
        .filter({ hasText: sku })
        .filter({ hasText: locationName })
        .first();

    const quantityOfRow = async (): Promise<number> =>
      lastNumber(await rowOfTarget().locator("td").allInnerTexts());

    // Capture the row's real quantity, not the derived number the grid shows
    // (`available = quantity - committed`), so `finally` can put back exactly
    // what this test takes.
    const started = await sql.query<{ quantity: number }>(
      `select quantity from inventory_levels
        where variant_id = (select id from product_variants where sku = $1)
          and location_id = (select id from locations where name = $2)`,
      [sku, locationName],
    );
    expect(started.rows, "the target row exists in the database").toHaveLength(
      1,
    );
    restore.push({
      sku,
      locationName,
      quantity: started.rows[0].quantity,
    });

    await row.locator("button").last().click();
    await page
      .getByRole("menuitem")
      .filter({ hasText: /điều chỉnh/i })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .locator('input[type="number"], input[inputmode="numeric"]')
      .first()
      .fill("3");
    await expect(dialog).toContainText(`${before} + 3`);
    await dialog.getByRole("button", { name: /Lưu điều chỉnh/i }).click();

    await expect(dialog).toBeHidden();
    await expect.poll(quantityOfRow).toBe(before + 3);
    expect(navigations).toBe(navigationsBefore);

    // --- the refused path: shrink the row underneath, then submit -----------
    // The dialog validated against the number it showed, so only the server can
    // know the stock is gone. It must say so and keep the dialog open.
    await row.locator("button").last().click();
    await page
      .getByRole("menuitem")
      .filter({ hasText: /điều chỉnh/i })
      .click();
    const retry = page.getByRole("dialog");
    await retry
      .locator('input[type="number"], input[inputmode="numeric"]')
      .first()
      .fill("-5");
    await sql.query(
      `update inventory_levels set quantity = 1
        where variant_id = (select id from product_variants where sku = $1)
          and location_id = (select id from locations where name = $2)`,
      [sku, locationName],
    );
    await retry.getByRole("button", { name: /Lưu điều chỉnh/i }).click();

    await expect(retry.getByRole("alert")).toBeVisible();
    await expect(retry).toContainText(/không đủ tồn kho/i);
    await expect(retry).toBeVisible();
  } finally {
    // `resetStock` only knows the four rows `seed-real-data.sql` ships, and the
    // grid sorts by `updatedAt desc`, so on a seeded dataset this test can land
    // on a row of its own — which the refused path then leaves at 1. Put every
    // row this run touched back so the next run starts from the dataset's
    // numbers instead of drifting downwards.
    for (const target of restore) {
      await sql.query(
        `update inventory_levels set quantity = $3
          where variant_id = (select id from product_variants where sku = $1)
            and location_id = (select id from locations where name = $2)`,
        [target.sku, target.locationName, target.quantity],
      );
    }

    await sql.end();
  }
});

test("the transfer dialog keeps the source out of the destination list", async ({
  page,
}) => {
  await signIn(page);
  await gotoAdmin(page, "/admin/inventory");
  await page.waitForSelector('[data-testid="inventory-table"]');

  const row = page.locator('[data-testid="inventory-table"] tbody tr').first();
  const cells = await row.locator("td").allInnerTexts();
  const source = cells.find((text) => /Kho /.test(text))?.trim() ?? "";

  await row.locator("button").last().click();
  await page
    .getByRole("menuitem")
    .filter({ hasText: /chuyển kho/i })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(/Tồn khả dụng/);

  const comboboxes = dialog.getByRole("combobox");
  await comboboxes.last().click();
  await page.waitForSelector('[role="option"]', { timeout: 5000 });
  const options = await page.getByRole("option").allInnerTexts();
  expect(options.length).toBeGreaterThan(0);
  expect(options).not.toContain(source);
});
