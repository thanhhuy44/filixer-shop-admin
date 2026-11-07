import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { Client } from "pg";

/**
 * Menu items must reach the database — the `onSelect` regression, proven in a
 * browser.
 *
 * Base UI 1.9.0 `Menu.Item` only has `onClick` (`onSelect` is not a prop) and
 * `Menu.GroupLabel` throws "MenuGroupContext is missing" outside a group, so
 * these menus were dead in two different ways. A unit test that renders the
 * component and inspects props cannot see either.
 *
 * Opt-in, like `real-data.spec.ts`:
 *
 *   E2E_REAL_DATA=1 DATABASE_URL=postgres://…/clone \
 *     bunx playwright test e2e/menu-actions.spec.ts
 *
 * Prerequisite: migrations applied, a user created through
 * `POST /api/auth/sign-up/email`, and the store/staff/product rows from
 * `e2e/fixtures/seed-menu-actions.sql`.
 */

const EMAIL = process.env.E2E_EMAIL ?? "probe-menu@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "ProbeMenu-2026!";
const PRODUCT_ID = "50000000-0000-4000-a000-000000000701";

test.skip(
  process.env.E2E_REAL_DATA !== "1",
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

const signIn = async (page: Page): Promise<void> => {
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  await expect(page).toHaveURL(/\/admin/);
};

const productStatus = async (): Promise<string | undefined> => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    const { rows } = await client.query<{ status: string }>(
      "select status from products where id = $1",
      [PRODUCT_ID],
    );

    return rows[0]?.status;
  } finally {
    await client.end();
  }
};

test("the products row menu archives the product in the database", async ({
  page,
}) => {
  const rpc: string[] = [];

  page.on("response", (response) => {
    const url = response.url();

    if (url.includes("/api/rpc/")) {
      rpc.push(
        `${response.status()} ${url.split("/api/rpc/")[1]?.split("?")[0]}`,
      );
    }
  });

  await signIn(page);

  // The fixture is active before the click, so "archived" afterwards can only
  // come from this action.
  expect(await productStatus()).toBe("active");

  await page.goto("/admin/products");
  const row = page.getByText("Probe Archive Tee").locator("xpath=ancestor::tr");
  await expect(row).toBeVisible();

  await row.getByLabel("Thao tác sản phẩm").click();
  await page.getByRole("menu").getByText("Lưu trữ").click();

  await expect.poll(productStatus, { timeout: 10_000 }).toBe("archived");
  expect(rpc.some((call) => call.startsWith("200 products/archive"))).toBe(
    true,
  );
});

test("signing out from the account menu really ends the session", async ({
  page,
  context,
}) => {
  await signIn(page);

  await page.getByLabel("Tài khoản").click();
  // Before the fix this click threw "Base UI: MenuGroupContext is missing" and
  // the menu never rendered.
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();

  await menu.getByText("Đăng xuất").click();

  await expect(page).toHaveURL(/\/sign-in/);
  const cookies = await context.cookies();
  expect(cookies.filter((cookie) => cookie.name.includes("session"))).toEqual(
    [],
  );

  // The guard rejects the old session: the admin area is not reachable again.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/sign-in/);
});
