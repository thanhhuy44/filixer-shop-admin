import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { Client } from "pg";

/**
 * Phase 5 customers — opt-in, gated on `E2E_REAL_DATA=1` plus a reachable
 * `DATABASE_URL`, exactly like `e2e/inventory.spec.ts`.
 *
 * The dataset comes from `e2e/fixtures/seed-real-data.sql`: three customers
 * chosen for the shapes the screens must survive — four tags (preview + "+2"
 * badge), one tag in a second city, and a bare record with no email, no phone
 * and no address (three em dashes on the list, empty states on detail).
 *
 * The UI is Vietnamese by default, so selectors are test ids and roles rather
 * than translated labels wherever a test id exists.
 */
const DATABASE_URL = process.env.DATABASE_URL;
const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";

const SEEDED_PREFIX = "QC e2e";

test.skip(
  process.env.E2E_REAL_DATA !== "1" || !DATABASE_URL,
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

interface CustomerItem {
  readonly id: string;
  readonly firstName: string | null;
  readonly lastName: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly tags: readonly string[];
  readonly totalOrders: number;
  readonly totalSpent: string;
  readonly defaultAddress: { readonly city: string } | null;
}

interface ListPayload {
  readonly json: {
    readonly items: readonly CustomerItem[];
    readonly total: number;
    readonly totalPages: number;
  };
}

/**
 * The detail spec writes notes and addresses. They are removed before every test
 * so a second run starts from the fixture instead of from the previous run's
 * leftovers — the failure mode `e2e/inventory.spec.ts` hit first time round.
 */
test.beforeEach(async () => {
  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();

  try {
    await sql.query("delete from customer_notes where body like $1", [
      `${SEEDED_PREFIX}%`,
    ]);
    await sql.query(
      "delete from customer_addresses where address_line1 like $1",
      [`${SEEDED_PREFIX}%`],
    );
    // Rows created by the create-screen test; the FK cascade takes their
    // addresses and notes with them.
    await sql.query("delete from customers where email like $1", [
      "qc-new-%@example.test",
    ]);
  } finally {
    await sql.end();
  }
});

/**
 * The first navigation in a cold dev server can lose the sign-in POST while Vite
 * is still compiling, so the flow is retried instead of turning into a flaky red
 * that says nothing about the code.
 */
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

const listFromApi = async (
  page: Page,
  input: { q?: string; tag?: string; page?: number; limit?: number } = {},
): Promise<ListPayload["json"]> => {
  const response = await page.request.post("/api/rpc/customers/list", {
    data: { json: { page: 1, limit: 50, ...input } },
  });

  expect(response.status(), "customers/list must answer 200").toBe(200);

  return ((await response.json()) as ListPayload).json;
};

const gridRows = async (page: Page): Promise<string[][]> => {
  const rows = page.locator('[data-testid="customer-row"]');
  const count = await rows.count();
  const cells: string[][] = [];

  for (let index = 0; index < count; index += 1) {
    cells.push(await rows.nth(index).locator("td").allInnerTexts());
  }

  return cells;
};

/**
 * The three fixture customers are looked up by their fixed ids: the bare record
 * has no email, so filtering by "@example.test" would silently drop exactly the
 * row the em-dash assertions are about.
 */
const SEEDED_IDS = [
  "70000000-0000-4000-a000-000000000701",
  "70000000-0000-4000-a000-000000000702",
  "70000000-0000-4000-a000-000000000703",
] as const;

const seededCustomers = async (page: Page): Promise<CustomerItem[]> => {
  const api = await listFromApi(page);
  const seeded = SEEDED_IDS.map((id) =>
    api.items.find((item) => item.id === id),
  ).filter((item): item is CustomerItem => item !== undefined);

  expect(seeded, "fixture customers must be seeded").toHaveLength(
    SEEDED_IDS.length,
  );

  return seeded;
};

test("directory renders the same rows the API returns, with the right cell shapes", async ({
  page,
}) => {
  await signIn(page);
  await gotoAdmin(page, "/admin/customers");
  await page.waitForSelector('[data-testid="customers-table"]');

  const api = await listFromApi(page);
  const rows = await gridRows(page);

  expect(rows).toHaveLength(api.items.length);

  for (const [index, item] of api.items.entries()) {
    const row = rows[index];
    const name = [item.firstName, item.lastName]
      .filter((part) => part !== null && part !== "")
      .join(" ");

    expect(row[0]).toContain(name);
    expect(row[1]).toBe(item.email ?? "—");
    expect(row[2]).toBe(item.phone ?? "—");
    expect(row[3]).toBe(item.defaultAddress?.city ?? "—");
    // Orders and spent are the MVP placeholders (Phase 7 owns the real numbers).
    expect(row[5]).toBe(String(item.totalOrders));
    expect(row[6]).toContain("0");
  }

  const seeded = await seededCustomers(page);
  const rowOf = (item: CustomerItem): string[] =>
    rows[api.items.findIndex((candidate) => candidate.id === item.id)];

  const bare = seeded.find((item) => item.email === null);
  expect(bare, "one seeded customer must have no email").toBeDefined();
  expect(rowOf(bare!)[1], "missing email renders an em dash").toBe("—");
  expect(rowOf(bare!)[2], "missing phone renders an em dash").toBe("—");
  expect(rowOf(bare!)[3], "missing address renders an em dash").toBe("—");

  const tagged = seeded.find((item) => item.tags.length > 2);
  expect(
    tagged,
    "one seeded customer must carry more than two tags",
  ).toBeDefined();
  expect(rowOf(tagged!)[4]).toContain("+");

  await expect(page.getByTestId("customers-total")).toContainText(
    String(api.total),
  );
});

test("tag and search filters run on the server and are carried in the URL", async ({
  page,
}) => {
  await signIn(page);
  await gotoAdmin(page, "/admin/customers");
  await page.waitForSelector('[data-testid="customers-table"]');

  const filter = page.getByTestId("customer-filter");
  const searchInput = filter.locator("input").nth(0);
  const tagInput = filter.locator("input").nth(1);

  const all = await listFromApi(page);
  const tag = "VIP";
  const byTag = await listFromApi(page, { tag });

  expect(byTag.total, "fixture must have a VIP customer").toBeGreaterThan(0);
  expect(byTag.total).toBeLessThan(all.total);

  await tagInput.fill(tag);
  await expect(page).toHaveURL(new RegExp(`tag=${tag}`));
  await expect(page.locator('[data-testid="customer-row"]')).toHaveCount(
    byTag.items.length,
  );
  // Every visible row really carries the tag: the filter is not just a header.
  for (const row of await gridRows(page)) expect(row[4]).toContain(tag);

  const search = "An Ph";
  const bySearch = await listFromApi(page, { q: search });
  expect(bySearch.total, "fixture must match the search").toBeGreaterThan(0);

  await tagInput.fill("");
  await searchInput.fill(search);
  await expect(page).toHaveURL(/q=An\+Ph/);
  await expect(page.locator('[data-testid="customer-row"]')).toHaveCount(
    bySearch.items.length,
  );
});

test("a search with no match shows the empty state and clearing restores the URL", async ({
  page,
}) => {
  await signIn(page);
  await gotoAdmin(page, "/admin/customers?q=zzz-no-such-customer");

  await expect(page.getByTestId("customers-empty")).toBeVisible();
  await expect(page.locator('[data-testid="customer-row"]')).toHaveCount(0);

  await page.getByTestId("customers-empty").getByRole("button").click();
  await expect(page).toHaveURL(/\/admin\/customers$/);
  await expect(page.locator('[data-testid="customer-row"]')).not.toHaveCount(0);
});

test("a clean visit keeps the URL clean and the console quiet", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await signIn(page);
  await gotoAdmin(page, "/admin/customers");
  await page.waitForSelector('[data-testid="customers-table"]');

  // Defaults resolved by `validateSearch` must not be written into the URL.
  expect(new URL(page.url()).search).toBe("");
  expect(errors, "no console errors on the directory screen").toEqual([]);
});

test("detail renders profile, address book and timeline from one payload", async ({
  page,
}) => {
  await signIn(page);
  const seeded = await seededCustomers(page);
  const tagged = seeded.find((item) => item.tags.length > 2)!;

  // `customers.get` already carries addresses[] and notes[], so the page must
  // not fan out into extra RPC calls for the two cards.
  const detailCalls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/rpc/customers/")) {
      detailCalls.push(request.url().split("/api/rpc/")[1]);
    }
  });

  await gotoAdmin(page, `/admin/customers/${tagged.id}`);
  await page.waitForSelector('[data-testid="customer-detail"]');

  const name = [tagged.firstName, tagged.lastName].join(" ");
  const detail = page.getByTestId("customer-detail");
  await expect(detail).toContainText(name);
  await expect(detail).toContainText(tagged.email!);
  // Every tag is listed on detail even though the list only previews two.
  for (const tag of tagged.tags) await expect(detail).toContainText(tag);

  const addresses = page.getByTestId("address-item");
  await expect(addresses).toHaveCount(1);
  await expect(addresses.first()).toContainText(tagged.defaultAddress!.city);
  await expect(addresses.first()).toContainText("Mặc định");

  // The full load is served by the route loader's SSR prefetch, so the client
  // may issue no call at all — but it must never fan out into per-card calls
  // (the payload already carries addresses[] and notes[]).
  expect(
    detailCalls.filter((call) => call !== "customers/get"),
    "detail must not fan out into one call per card",
  ).toEqual([]);
});

test("writing a note appends it to the timeline without leaving the page", async ({
  page,
}) => {
  await signIn(page);
  const seeded = await seededCustomers(page);
  const customer = seeded.find((item) => item.email !== null)!;

  await gotoAdmin(page, `/admin/customers/${customer.id}`);
  await page.waitForSelector('[data-testid="customer-detail"]');

  const notes = page.getByTestId("note-item");
  const before = await notes.count();
  const body = `${SEEDED_PREFIX} note ${Date.now()}`;

  let navigations = 0;
  page.on("framenavigated", () => {
    navigations += 1;
  });

  await page.getByTestId("note-input").fill(body);
  await page.getByTestId("note-save").click();

  await expect(notes).toHaveCount(before + 1);
  const written = notes.filter({ hasText: body });
  await expect(written).toHaveCount(1);
  // The author comes from the server payload, not from the session on the client.
  await expect(written).toContainText("QC");
  await expect(page.getByTestId("note-empty")).toHaveCount(0);
  expect(navigations, "the timeline refreshes in place").toBe(0);

  // A reload proves it was persisted, not just held in the query cache.
  await page.reload();
  await page.waitForSelector('[data-testid="customer-detail"]');
  await expect(
    page.getByTestId("note-item").filter({ hasText: body }),
  ).toHaveCount(1);
});

test("adding an address appends it to the book in place and closes the dialog", async ({
  page,
}) => {
  await signIn(page);
  const seeded = await seededCustomers(page);
  // The bare customer has no address, so the first one added becomes the default.
  const customer = seeded.find((item) => item.defaultAddress === null)!;

  await gotoAdmin(page, `/admin/customers/${customer.id}`);
  await page.waitForSelector('[data-testid="customer-detail"]');
  await expect(page.getByTestId("addresses-empty")).toBeVisible();

  let navigations = 0;
  page.on("framenavigated", () => {
    navigations += 1;
  });

  await page.getByTestId("address-open").click();
  await expect(page.getByTestId("address-dialog")).toBeVisible();

  await page.getByTestId("address-line1").fill(`${SEEDED_PREFIX} 99 Lê Lợi`);
  await page.getByTestId("address-city").fill("Đà Nẵng");
  await page.getByTestId("address-save").click();

  const addresses = page.getByTestId("address-item");
  await expect(addresses).toHaveCount(1);
  await expect(addresses.first()).toContainText("Đà Nẵng");
  await expect(page.getByTestId("address-dialog")).toHaveCount(0);
  await expect(page.getByTestId("addresses-empty")).toHaveCount(0);
  expect(navigations, "the address book refreshes in place").toBe(0);

  await page.reload();
  await page.waitForSelector('[data-testid="customer-detail"]');
  await expect(page.getByTestId("address-item")).toHaveCount(1);
  await expect(page.getByTestId("address-item").first()).toContainText(
    "Đà Nẵng",
  );
});

test("a refused address keeps the dialog open and explains why", async ({
  page,
}) => {
  await signIn(page);
  const seeded = await seededCustomers(page);
  const customer = seeded.find((item) => item.defaultAddress === null)!;

  await gotoAdmin(page, `/admin/customers/${customer.id}`);
  await page.waitForSelector('[data-testid="customer-detail"]');

  // A refusal is injected at the RPC boundary: the dialog, the mapper and the
  // copy are the real ones, only the answer is not.
  await page.route("**/api/rpc/customers/addAddress**", (route) =>
    route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({
        json: {
          defined: false,
          code: "FORBIDDEN",
          status: 403,
          message: "role cannot edit customers",
        },
      }),
    }),
  );

  await page.getByTestId("address-open").click();
  await page.getByTestId("address-line1").fill(`${SEEDED_PREFIX} refused`);
  await page.getByTestId("address-city").fill("Huế");
  await page.getByTestId("address-save").click();

  // Silent failure is the bug this replaces: the user must be told, and the
  // dialog must stay open so the retry is one click away.
  await expect(page.getByTestId("address-error")).toBeVisible();
  await expect(page.getByTestId("address-error")).toContainText(
    "Vai trò của bạn không được sửa hồ sơ khách hàng",
  );
  await expect(page.getByTestId("address-dialog")).toBeVisible();
  await expect(page.getByTestId("address-item")).toHaveCount(0);
});

test("the create screen writes contact, first address and first note in one submit", async ({
  page,
}) => {
  await signIn(page);
  const stamp = Date.now();
  const email = `qc-new-${stamp}@example.test`;

  await gotoAdmin(page, "/admin/customers");
  await page.waitForSelector('[data-testid="customers-table"]');
  await page.getByTestId("customers-create").click();
  await expect(page).toHaveURL(/\/admin\/customers\/new$/);
  await page.waitForSelector('[data-testid="customer-new"]');

  // One submit must be one create call: the procedure already writes the
  // customer, the first address and the first note in a single transaction.
  const creates: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/rpc/customers/create")) {
      creates.push(request.url());
    }
  });

  await page.getByTestId("customer-first-name").fill("QC");
  await page.getByTestId("customer-last-name").fill(`New ${stamp}`);
  await page.getByTestId("customer-email").fill(email);
  // The first address is opt-in on this screen: the section only renders after
  // the switch is on.
  await page.getByTestId("customer-address-toggle").click();
  await page
    .getByTestId("customer-address-line1")
    .fill(`${SEEDED_PREFIX} 12 Trần Phú`);
  await page.getByTestId("customer-address-city").fill("Huế");
  await page
    .getByTestId("customer-note")
    .fill(`${SEEDED_PREFIX} note on create`);
  await page.getByTestId("customer-save").click();

  await expect(page).toHaveURL(/\/admin\/customers\/[0-9a-f-]{36}$/);
  await page.waitForSelector('[data-testid="customer-detail"]');
  await expect(page.getByTestId("customer-detail")).toContainText(email);
  expect(creates, "one submit = one create call").toHaveLength(1);

  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();
  const rows = await sql.query(
    `select
       (select count(*) from customers where lower(email) = lower($1)) as customers,
       (select count(*) from customer_addresses a
          join customers c on c.id = a.customer_id
         where lower(c.email) = lower($1)) as addresses,
       (select count(*) from customer_notes n
          join customers c on c.id = n.customer_id
         where lower(c.email) = lower($1)) as notes`,
    [email],
  );
  await sql.end();

  expect(Number(rows.rows[0].customers), "one customer").toBe(1);
  expect(Number(rows.rows[0].addresses), "one address").toBe(1);
  expect(Number(rows.rows[0].notes), "one note").toBe(1);
});

test("the row menu writes a note from the directory without leaving the page", async ({
  page,
}) => {
  await signIn(page);
  const seeded = await seededCustomers(page);
  const customer = seeded.find((item) => item.email !== null)!;

  await gotoAdmin(page, "/admin/customers");
  await page.waitForSelector('[data-testid="customers-table"]');

  const row = page
    .getByTestId("customer-row")
    .filter({ hasText: customer.email! });
  await row
    .getByRole("button", { name: "Thao tác với khách hàng này" })
    .click();
  await page.getByRole("menuitem", { name: "Ghi chú nội bộ" }).click();

  await expect(page.getByTestId("note-dialog")).toBeVisible();
  const body = `${SEEDED_PREFIX} row note ${Date.now()}`;
  await page.getByTestId("note-dialog-body").fill(body);
  await page.getByTestId("note-dialog-save").click();

  // The dialog closes only after the write resolves, and the URL does not move.
  await expect(page.getByTestId("note-dialog")).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/admin/customers");

  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();
  const rows = await sql.query(
    `select count(*)::int as written from customer_notes
      where customer_id = $1 and body = $2`,
    [customer.id, body],
  );
  await sql.end();

  expect(rows.rows[0].written, "the note is in the database").toBe(1);
});

test("screenshots: customers directory and detail", async ({ page }) => {
  await signIn(page);
  await gotoAdmin(page, "/admin/customers");
  await page.waitForSelector('[data-testid="customers-table"]');
  await page.screenshot({
    path: "e2e/screenshots/phase-5/01-customers-directory.png",
    fullPage: false,
  });

  const seeded = await seededCustomers(page);
  const tagged = seeded.find((item) => item.tags.length > 2)!;

  await gotoAdmin(page, `/admin/customers/${tagged.id}`);
  await page.waitForSelector('[data-testid="customer-detail"]');
  await page.screenshot({
    path: "e2e/screenshots/phase-5/02-customer-detail.png",
    fullPage: false,
  });
});
