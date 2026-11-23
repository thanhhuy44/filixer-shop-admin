import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { Client } from "pg";

/**
 * Phase 6 discounts UI — opt-in, real database, like the other DB specs.
 *
 * The two things this proves that unit tests cannot: the badge is **derived**
 * from the dates (not read from the payload), and a datetime-local value
 * survives the trip to Postgres as the instant the operator picked.
 */
const DATABASE_URL = process.env.DATABASE_URL;
const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const PREFIX = "QC-E2E";

// The editor turns `datetime-local` wall time into an instant with the runtime
// zone, so pin the browser to the store's zone — otherwise a UTC CI container
// proves UTC semantics and the 23:59-local assertion cannot be deterministic.
test.use({ timezoneId: "Asia/Ho_Chi_Minh" });

test.skip(
  process.env.E2E_REAL_DATA !== "1" || !DATABASE_URL,
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

test.beforeEach(async () => {
  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();
  await sql.query("delete from discounts where code like $1", [`${PREFIX}%`]);
  await sql.end();
});

const signIn = async (page: Page): Promise<void> => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto("/sign-in");
    await page.getByTestId("sign-in-email").fill(EMAIL);
    await page.getByTestId("sign-in-password").fill(PASSWORD);
    await page.getByTestId("sign-in-submit").click();
    try {
      await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
      return;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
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

const listFromApi = async (page: Page, input: Record<string, unknown> = {}) => {
  const response = await page.request.post("/api/rpc/discounts/list", {
    data: { json: { page: 1, limit: 100, ...input } },
  });
  expect(response.status(), "discounts/list must answer 200").toBe(200);
  const payload = await response.json();
  return payload.json;
};

test("list renders the API rows and derives the badge from the dates", async ({
  page,
}) => {
  await signIn(page);

  // Two rows with known windows: one that ended yesterday, one that has no end.
  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();
  const day = 86_400_000;
  const insert = async (
    code: string,
    endOffset: number | null,
    limit: number | null,
  ) => {
    const start = new Date(Date.now() - 2 * day).toISOString();
    const end =
      endOffset === null
        ? null
        : new Date(Date.now() + endOffset).toISOString();
    await sql.query(
      `insert into discounts (title, code, type, value, is_active, start_date, end_date, usage_limit_total)
       values ($1, $2, 'percentage', 10, true, $3, $4, $5)`,
      [`${PREFIX} ${code}`, `${PREFIX}-${code}`, start, end, limit],
    );
  };
  await insert("EXPIRED", -day, 10);
  await insert("OPEN", null, null);
  await sql.end();

  await gotoAdmin(page, "/admin/discounts");
  await page.waitForSelector('[data-testid="discounts-table"]');

  // The table paginates at 50, so the API call must use the same window.
  const api = await listFromApi(page, { page: 1, limit: 50 });
  const rows = page.getByTestId("discount-row");
  await expect(rows).toHaveCount(api.items.length);

  const rowOf = (code: string) =>
    page.getByTestId("discount-row").filter({ hasText: code });

  // Badge is computed from `endDate`, not read from the payload.
  await expect(
    rowOf(`${PREFIX}-EXPIRED`).getByTestId("discount-status"),
  ).toHaveText(/hết hạn|expired/i);
  await expect(
    rowOf(`${PREFIX}-OPEN`).getByTestId("discount-status"),
  ).toHaveText(/đang chạy|active/i);

  // No total limit renders as N / ∞, not as a crash or "0".
  await expect(
    rowOf(`${PREFIX}-OPEN`).getByTestId("discount-used"),
  ).toContainText("∞");
});

test("status filter is carried in the URL and matches the badge", async ({
  page,
}) => {
  await signIn(page);
  await gotoAdmin(page, "/admin/discounts?status=expired");
  await page.waitForSelector(
    '[data-testid="discounts-table"], [data-testid="discounts-empty"]',
  );

  const api = await listFromApi(page, { status: "expired" });
  const rows = page.getByTestId("discount-row");
  if (api.items.length === 0) {
    await expect(page.getByTestId("discounts-empty")).toBeVisible();
    return;
  }

  await expect(rows).toHaveCount(api.items.length);
  const count = await rows.count();
  for (let index = 0; index < count; index += 1) {
    await expect(rows.nth(index).getByTestId("discount-status")).toHaveText(
      /hết hạn|expired/i,
    );
  }
});

test("a discount created in the editor stores the instant the operator picked", async ({
  page,
}) => {
  await signIn(page);
  const stamp = String(Date.now()).slice(-6);
  const code = `${PREFIX}-NEW-${stamp}`;

  await gotoAdmin(page, "/admin/discounts");
  await page.waitForSelector(
    '[data-testid="discounts-table"], [data-testid="discounts-empty"]',
  );
  await page.getByTestId("discounts-create").click();
  await expect(page).toHaveURL(/\/admin\/discounts\/new$/);
  await page.waitForSelector('[data-testid="discount-editor"]');

  await page.getByTestId("discount-title").fill(`${PREFIX} created ${stamp}`);
  await page.getByTestId("discount-code-input").fill(code);
  await page.getByTestId("discount-value").fill("15");

  // 23:59 local on a fixed day: the classic place where a date-only value turns
  // into the wrong instant.
  await page.getByTestId("discount-start").fill("2026-12-01T00:00");
  await page.getByTestId("discount-has-end-toggle").click();
  await page.getByTestId("discount-end").fill("2026-12-05T23:59");

  await page.getByTestId("discount-save").click();
  await expect(page).toHaveURL(/\/admin\/discounts$/, { timeout: 20_000 });

  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();
  const saved = await sql.query("select id from discounts where code = $1", [
    code,
  ]);
  await sql.end();

  expect(saved.rows, "the discount exists").toHaveLength(1);

  // The instant is read through the API, not through a pg client: the column is
  // `timestamp without time zone`, so a plain client parses it in its own zone.
  const detail = await page.request.post("/api/rpc/discounts/get", {
    data: { json: { id: saved.rows[0].id } },
  });
  const detailPayload = await detail.json();
  const item = detailPayload.json;

  // Asia/Ho_Chi_Minh is UTC+7: 2026-12-05 23:59 local is 2026-12-05T16:59Z.
  expect(
    item.endDate,
    `endDate should be the instant the operator picked, got ${item.endDate}`,
  ).toBe("2026-12-05T16:59:00.000Z");
});

test("a scoped discount cannot be saved without targets", async ({ page }) => {
  await signIn(page);
  await gotoAdmin(page, "/admin/discounts/new");
  await page.waitForSelector('[data-testid="discount-editor"]');

  // The target picker exists now, so the two scoped options are selectable. The
  // guard that matters is the draft validator: a scoped discount with no
  // targets must be refused instead of silently applying to every product.
  const products = page.getByTestId("discount-scope-specific_products");
  await expect(products).toBeEnabled();
  await products.click();

  await page.getByTestId("discount-title").fill(`${PREFIX} scope`);
  await page.getByTestId("discount-code-input").fill(`${PREFIX}-SCOPE`);
  await page.getByTestId("discount-value").fill("10");
  await page.getByTestId("discount-save").click();

  await expect(page.getByTestId("discount-scope-error")).toBeVisible({
    timeout: 15_000,
  });

  // Nothing was written for a scoped discount with no targets.
  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();
  const rows = await sql.query(
    "select count(*)::int as n from discounts where code = $1",
    [`${PREFIX}-SCOPE`],
  );
  await sql.end();
  expect(rows.rows[0].n).toBe(0);
});

test("a duplicate code is explained instead of denied", async ({ page }) => {
  await signIn(page);
  const stamp = String(Date.now()).slice(-6);
  const code = `${PREFIX}-DUP-${stamp}`;

  await gotoAdmin(page, "/admin/discounts/new");
  await page.waitForSelector('[data-testid="discount-editor"]');
  await page.getByTestId("discount-title").fill(`${PREFIX} dup ${stamp}`);
  await page.getByTestId("discount-code-input").fill(code);
  await page.getByTestId("discount-value").fill("10");
  await page.getByTestId("discount-save").click();

  // The create leaves the form; the sticky footer and the dirty guard must not
  // keep the operator on a screen whose write already succeeded.
  await expect(page).toHaveURL(/\/admin\/discounts$/, { timeout: 20_000 });

  await gotoAdmin(page, "/admin/discounts/new");
  await page.waitForSelector('[data-testid="discount-editor"]');
  await page.getByTestId("discount-title").fill(`${PREFIX} dup again ${stamp}`);
  await page.getByTestId("discount-code-input").fill(code.toLowerCase());
  await page.getByTestId("discount-value").fill("10");
  await page.getByTestId("discount-save").click();

  const error = page.getByTestId("discount-save-error");
  await expect(error).toBeVisible({ timeout: 15_000 });
  await expect(error).toContainText(/đã tồn tại/i);
  // The generic copy claims nothing was written, which is false here.
  await expect(error).not.toContainText(/chưa có gì được lưu/i);
});
