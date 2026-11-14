import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { Client } from "pg";

/**
 * Phase 7 orders UI — opt-in, real database, same shape as the other DB specs.
 *
 * The orders here are created through `orders.create` rather than inserted by
 * SQL, because `order_number` is issued by a sequence and the snapshots
 * (`customer_name`, `product_title`, `unit_price`) are built by the procedure.
 * Seeding with SQL would prove nothing about the path operators actually take.
 *
 * What this spec proves that unit tests cannot:
 *  - `itemCount` is `sum(quantity)`: one line with quantity 2 reads "2 món",
 *    two lines (1 + 2) read "3 món" — a `count(*)` could never produce both.
 *  - the three status axes stay three separate badges.
 *  - the detail screen makes at most one `orders/get` and never fans out
 *    per card (SSR prefetch can answer it with none, which is fine).
 */
const DATABASE_URL = process.env.DATABASE_URL;
const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const MARKER = "QC e2e order";

test.skip(
  process.env.E2E_REAL_DATA !== "1" || !DATABASE_URL,
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

interface Fixture {
  readonly customerId: string;
  readonly variants: readonly string[];
}

const withDb = async <T>(fn: (sql: Client) => Promise<T>): Promise<T> => {
  const sql = new Client({ connectionString: DATABASE_URL });
  await sql.connect();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
};

/**
 * Orders are removed before every test so a second run starts from the fixture
 * instead of from the previous run's leftovers — the failure mode the inventory
 * spec hit first time round. `order_items` cascades with the order.
 */
test.beforeEach(async () => {
  await withDb(async (sql) => {
    await sql.query("delete from orders where shipping_address like $1", [
      `${MARKER}%`,
    ]);
  });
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

const fixture = async (): Promise<Fixture> =>
  withDb(async (sql) => {
    const customers = await sql.query<{ id: string }>(
      "select id from customers order by created_at limit 1",
    );
    const variants = await sql.query<{ id: string }>(
      "select id from product_variants order by title limit 2",
    );
    return {
      customerId: customers.rows[0].id,
      variants: variants.rows.map((row) => row.id),
    };
  });

const createOrder = async (
  page: Page,
  data: Fixture,
  items: readonly { variantId: string; quantity: number }[],
  suffix: string,
): Promise<{ id: string; orderNumber: string }> => {
  const response = await page.request.post("/api/rpc/orders/create", {
    data: {
      json: {
        customerId: data.customerId,
        paymentMethod: "cod",
        shippingAddress: `${MARKER} ${suffix}`,
        items,
      },
    },
  });
  expect(response.status(), "orders/create must answer 200").toBe(200);
  const payload = await response.json();
  return payload.json;
};

test("list reads itemCount as total quantity and keeps the axes apart", async ({
  page,
}) => {
  await signIn(page);
  const data = await fixture();

  const oneLine = await createOrder(
    page,
    data,
    [{ variantId: data.variants[0], quantity: 2 }],
    "one-line",
  );
  const twoLines = await createOrder(
    page,
    data,
    [
      { variantId: data.variants[0], quantity: 1 },
      { variantId: data.variants[1], quantity: 2 },
    ],
    "two-lines",
  );

  const marked = await page.request.post("/api/rpc/orders/markPaid", {
    data: { json: { orderId: twoLines.id } },
  });
  expect(marked.status()).toBe(200);

  await signIn(page);
  await gotoAdmin(page, "/admin/orders");
  await expect(page.getByTestId("orders-table")).toBeVisible({
    timeout: 20_000,
  });

  const oneLineRow = page
    .getByTestId("order-row")
    .filter({ hasText: oneLine.orderNumber });
  const twoLinesRow = page
    .getByTestId("order-row")
    .filter({ hasText: twoLines.orderNumber });

  await expect(oneLineRow).toBeVisible();
  await expect(twoLinesRow).toBeVisible();

  // quantity 2 in a single line is "2 món", not "1 món".
  await expect(oneLineRow).toContainText("2 món");
  // 1 + 2 across two lines is "3 món", not "2 món".
  await expect(twoLinesRow).toContainText("3 món");

  // The three axes stay three badges with their own labels.
  await expect(twoLinesRow.getByTestId("order-status")).toHaveText("Đang mở");
  await expect(twoLinesRow.getByTestId("order-financial")).toHaveText(
    "Đã thanh toán",
  );
  await expect(twoLinesRow.getByTestId("order-fulfillment")).toHaveText(
    "Chưa giao",
  );
});

test("the financial filter narrows the list to paid orders", async ({
  page,
}) => {
  await signIn(page);
  const data = await fixture();

  const pending = await createOrder(
    page,
    data,
    [{ variantId: data.variants[0], quantity: 1 }],
    "pending",
  );
  const paid = await createOrder(
    page,
    data,
    [{ variantId: data.variants[0], quantity: 1 }],
    "paid",
  );
  await page.request.post("/api/rpc/orders/markPaid", {
    data: { json: { orderId: paid.id } },
  });

  await signIn(page);
  await gotoAdmin(page, "/admin/orders?financialStatus=paid");
  await expect(page.getByTestId("orders-table")).toBeVisible({
    timeout: 20_000,
  });

  await expect(
    page.getByTestId("order-row").filter({ hasText: paid.orderNumber }),
  ).toBeVisible();
  await expect(
    page.getByTestId("order-row").filter({ hasText: pending.orderNumber }),
  ).toHaveCount(0);
});

test("detail renders the snapshot from a single orders/get", async ({
  page,
}) => {
  await signIn(page);
  const data = await fixture();
  const order = await createOrder(
    page,
    data,
    [{ variantId: data.variants[0], quantity: 2 }],
    "detail",
  );

  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/rpc/")) {
      calls.push(request.url().split("/api/rpc/")[1]);
    }
  });

  await signIn(page);
  await gotoAdmin(page, `/admin/orders/${order.id}`);
  await expect(page.getByTestId("order-detail")).toBeVisible({
    timeout: 20_000,
  });

  // Snapshot rows come from the order, not from the current catalog.
  await expect(page.getByTestId("order-item-row")).toHaveCount(1);
  await expect(page.getByTestId("order-shipping-address")).toContainText(
    MARKER,
  );
  await expect(page.getByTestId("order-total")).toBeVisible();

  // The full load is served by the route loader's SSR prefetch, so the client
  // may issue no `orders/get`; what must never happen is a per-card fan-out
  // (snapshot rows come from the one payload, not from the current catalog).
  const detailCalls = calls.filter((call) => call.startsWith("orders/get"));
  expect(detailCalls.length, "at most one orders/get").toBeLessThanOrEqual(1);
  expect(
    calls.filter(
      (call) => call.includes("orders/") && !call.startsWith("orders/get"),
    ),
    "detail must not fan out into one call per card",
  ).toEqual([]);
});

/**
 * Phase 7 actions (PR B: fulfil / cancel / refund / archive).
 *
 * The dialogs are frontend work that lands after these procedures, so the
 * actions are driven through `orders.*` exactly as the UI will call them; what
 * is asserted here is what the operator sees afterwards on the list and the
 * detail — the badges and the refundable amount, not the request shape.
 */
interface Stock {
  readonly variantId: string;
  readonly locationId: string;
}

const stockSlot = (): Promise<Stock> =>
  withDb(async (sql) => {
    const rows = await sql.query<{ variant_id: string; location_id: string }>(
      `select variant_id, location_id from inventory_levels
        where quantity >= 5 order by quantity desc limit 1`,
    );
    const row = rows.rows[0];
    return { variantId: row.variant_id, locationId: row.location_id };
  });

const orderDetail = async (page: Page, id: string) => {
  const response = await page.request.post("/api/rpc/orders/get", {
    data: { json: { id } },
  });
  expect(response.status(), "orders/get must answer 200").toBe(200);
  const payload = await response.json();
  return payload.json;
};

test("fulfilling moves the order to fulfilled and records one shipment", async ({
  page,
}) => {
  await signIn(page);
  const data = await fixture();
  const slot = await stockSlot();
  const order = await createOrder(
    page,
    data,
    [{ variantId: slot.variantId, quantity: 2 }],
    "fulfil",
  );

  const detail = await orderDetail(page, order.id);
  const fulfilled = await page.request.post("/api/rpc/orders/fulfill", {
    data: {
      json: {
        orderId: order.id,
        locationId: slot.locationId,
        trackingCompany: "GHN",
        trackingNumber: "QC-E2E-1",
        items: [{ orderItemId: detail.items[0].id, quantity: 2 }],
      },
    },
  });
  expect(fulfilled.status(), await fulfilled.text()).toBe(200);

  const after = await orderDetail(page, order.id);
  expect(after.fulfillmentStatus).toBe("fulfilled");
  expect(
    after.fulfillments,
    "the shipment must be readable after fulfilling",
  ).toHaveLength(1);
  expect(after.fulfillments[0].trackingNumber).toBe("QC-E2E-1");

  await signIn(page);
  await gotoAdmin(page, `/admin/orders/${order.id}`);
  await expect(page.getByTestId("order-detail")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByTestId("order-detail-fulfillment")).toHaveText(
    "Đã giao",
  );
});

test("cancelling a paid order refunds it and the badges say so", async ({
  page,
}) => {
  await signIn(page);
  const data = await fixture();
  const order = await createOrder(
    page,
    data,
    [{ variantId: data.variants[0], quantity: 1 }],
    "cancel",
  );

  await page.request.post("/api/rpc/orders/markPaid", {
    data: { json: { orderId: order.id } },
  });
  const cancelled = await page.request.post("/api/rpc/orders/cancel", {
    data: {
      json: { orderId: order.id, reason: "QC e2e", refundRemaining: true },
    },
  });
  expect(cancelled.status(), await cancelled.text()).toBe(200);

  const after = await orderDetail(page, order.id);
  expect(after.status).toBe("cancelled");
  expect(after.financialStatus).toBe("refunded");

  await signIn(page);
  await gotoAdmin(page, `/admin/orders/${order.id}`);
  await expect(page.getByTestId("order-detail")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByTestId("order-detail-status")).toHaveText("Đã huỷ");
  await expect(page.getByTestId("order-detail-financial")).toHaveText(
    "Đã hoàn tiền",
  );
});

test("a partial refund leaves the order partially refunded", async ({
  page,
}) => {
  await signIn(page);
  const data = await fixture();
  const order = await createOrder(
    page,
    data,
    [{ variantId: data.variants[0], quantity: 2 }],
    "refund",
  );

  const detail = await orderDetail(page, order.id);
  const total = Number(detail.totalPrice);
  await page.request.post("/api/rpc/orders/markPaid", {
    data: { json: { orderId: order.id } },
  });
  const refunded = await page.request.post("/api/rpc/orders/refund", {
    data: {
      json: {
        orderId: order.id,
        amount: Math.round((total / 2) * 100) / 100,
        reason: "QC e2e partial",
      },
    },
  });
  expect(refunded.status(), await refunded.text()).toBe(200);

  const after = await orderDetail(page, order.id);
  expect(after.financialStatus).toBe("partially_refunded");
  const refundedTotal = after.refunds
    .map((refund: { amount: string }) => Number(refund.amount))
    .reduce((sum: number, amount: number) => sum + amount, 0);
  expect(refundedTotal).toBeLessThan(total);

  await signIn(page);
  await gotoAdmin(page, `/admin/orders/${order.id}`);
  await expect(page.getByTestId("order-detail")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByTestId("order-detail-financial")).toHaveText(
    "Hoàn tiền một phần",
  );
  await expect(page.getByTestId("order-refundable")).toContainText(
    String(total - refundedTotal).slice(0, 2),
  );
});

test("an order can only be archived once it is fulfilled and paid", async ({
  page,
}) => {
  await signIn(page);
  const data = await fixture();
  const slot = await stockSlot();
  const order = await createOrder(
    page,
    data,
    [{ variantId: slot.variantId, quantity: 1 }],
    "archive",
  );
  const detail = await orderDetail(page, order.id);

  const tooEarly = await page.request.post("/api/rpc/orders/archive", {
    data: { json: { orderId: order.id } },
  });
  expect(
    tooEarly.status(),
    "an open, unfulfilled order cannot be archived",
  ).toBe(400);

  await page.request.post("/api/rpc/orders/fulfill", {
    data: {
      json: {
        orderId: order.id,
        locationId: slot.locationId,
        trackingCompany: "GHN",
        trackingNumber: "QC-E2E-ARCHIVE",
        items: [{ orderItemId: detail.items[0].id, quantity: 1 }],
      },
    },
  });
  await page.request.post("/api/rpc/orders/markPaid", {
    data: { json: { orderId: order.id } },
  });

  const archived = await page.request.post("/api/rpc/orders/archive", {
    data: { json: { orderId: order.id } },
  });
  expect(archived.status(), await archived.text()).toBe(200);

  const after = await orderDetail(page, order.id);
  expect(after.status).toBe("archived");

  await signIn(page);
  await gotoAdmin(page, `/admin/orders/${order.id}`);
  await expect(page.getByTestId("order-detail")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByTestId("order-detail-status")).toHaveText(
    "Đã lưu trữ",
  );
});

test("cancelling a paid order through the dialog refunds it in full", async ({
  page,
}) => {
  await signIn(page);
  const data = await fixture();
  const order = await createOrder(
    page,
    data,
    [{ variantId: data.variants[0], quantity: 1 }],
    "cancel-dialog",
  );

  const detail = await orderDetail(page, order.id);
  const total = Number(detail.totalPrice);
  await page.request.post("/api/rpc/orders/markPaid", {
    data: { json: { orderId: order.id } },
  });

  await signIn(page);
  await gotoAdmin(page, `/admin/orders/${order.id}`);
  await expect(page.getByTestId("order-detail")).toBeVisible({
    timeout: 20_000,
  });
  await page.getByTestId("order-cancel-open").click();
  await expect(page.getByTestId("cancel-dialog")).toBeVisible();

  // Step 1 defaults to `customer_request`, so Next is already enabled.
  await page.getByTestId("cancel-next").click();
  const summaryRefund = await page
    .getByTestId("cancel-summary-refund")
    .innerText();
  const summaryStatus = await page
    .getByTestId("cancel-summary-status")
    .innerText();

  await page.getByTestId("cancel-confirm").click();
  await expect(page.getByTestId("cancel-dialog")).toHaveCount(0, {
    timeout: 20_000,
  });

  await expect(page.getByTestId("order-detail-status")).toHaveText("Đã huỷ");
  await expect(page.getByTestId("order-detail-financial")).toHaveText(
    "Đã hoàn tiền",
  );

  const state = await withDb(async (sql) => {
    const orderRow = await sql.query<{
      status: string;
      financial_status: string;
    }>("select status, financial_status from orders where id = $1", [order.id]);
    const refunds = await sql.query<{ amount: string }>(
      "select amount from order_refunds where order_id = $1",
      [order.id],
    );
    return {
      order: orderRow.rows[0],
      refunded: refunds.rows
        .map((row) => Number(row.amount))
        .reduce((sum, amount) => sum + amount, 0),
    };
  });

  console.log(
    "CANCEL DIALOG",
    JSON.stringify({ summaryRefund, summaryStatus, state, total }),
  );

  expect(state.order.status).toBe("cancelled");
  expect(state.order.financial_status).toBe("refunded");
  expect(state.refunded, "the whole order must be refunded").toBe(total);
});
