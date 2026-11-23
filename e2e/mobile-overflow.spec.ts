import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

/**
 * TASK-15.6 / TASK-15.12 / TASK-15.20 — nothing may scroll horizontally at
 * 390px, on the screens whose widest boxes only exist once a row is loaded.
 *
 * Opt-in like `real-data.spec.ts`: the overflow only exists when the variant
 * matrix, the order items table or a saved discount renders real data, so this
 * needs the same database fixture. The layout numbers are read from the live box
 * model — a class-name assertion would pass while the page still scrolled.
 */

const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const PRODUCT_ID =
  process.env.E2E_PRODUCT_ID ?? "50000000-0000-4000-a000-000000000501";
const ORDER_ID =
  process.env.E2E_ORDER_ID ?? "72000000-0000-4000-a000-000000000701";
const DISCOUNT_ID =
  process.env.E2E_DISCOUNT_ID ?? "74000000-0000-4000-a000-000000000701";

test.skip(
  process.env.E2E_REAL_DATA !== "1",
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

const signIn = async (page: Page): Promise<void> => {
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  await expect(page).toHaveURL(/\/admin$/);
};

const docWidths = async (
  page: Page,
): Promise<{ scrollWidth: number; clientWidth: number }> =>
  page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));

test("no horizontal page scroll on the product editor at 390x844", async ({
  page,
}) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/admin/products/${PRODUCT_ID}`);
  await expect(page.getByTestId("variant-matrix")).toBeVisible();

  const { scrollWidth, clientWidth } = await docWidths(page);
  expect(scrollWidth).toBe(clientWidth);

  // Every box the QC sweep measured as an overflow root: all of them inside the
  // viewport, not merely clipped by the body.
  const roots = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    const selectors = [
      '[data-testid="product-editor"] > div',
      '[data-testid="product-editor"] > div > div',
      '[data-testid="general-section"]',
      '[data-testid="sidebar-cards"]',
      '[data-testid="general-section"] [data-slot="field"]',
      '[data-testid="general-section"] label',
      '[data-testid="general-section"] input',
    ];

    return selectors.map((selector) => {
      const element = document.querySelector(selector);
      if (!element) return { selector, found: false, inside: false };
      const rect = element.getBoundingClientRect();

      return {
        selector,
        found: true,
        inside: rect.left >= -1 && rect.right <= viewport + 1,
      };
    });
  });

  for (const root of roots) {
    expect(root.found, `${root.selector} should render`).toBe(true);
    expect(root.inside, `${root.selector} should stay in the viewport`).toBe(
      true,
    );
  }

  // The matrix is wider than 390px by design; it must scroll inside its own
  // container instead of widening the document.
  const tableContainer = page.getByTestId("variant-matrix").locator("..");
  await expect(tableContainer).toHaveCSS("overflow-x", "auto");
  const containerBox = await tableContainer.boundingBox();
  const containerMetrics = await tableContainer.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));

  expect(containerBox).not.toBeNull();
  expect(containerBox!.x + containerBox!.width).toBeLessThanOrEqual(390);
  expect(containerMetrics.scrollWidth).toBeGreaterThan(
    containerMetrics.clientWidth,
  );
});

/**
 * The order screen's widest surface is the items table, and the fixture used to
 * ship no order at all, so this route was only ever measured in its empty state
 * — which is how its 390px overflow reached three "all 19 routes" sweeps
 * (TASK-15.20, defect filed as TASK-15.19).
 */
test("no horizontal page scroll on the order detail at 390x844", async ({
  page,
}) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/admin/orders/${ORDER_ID}`);
  await expect(page.getByTestId("order-detail")).toBeVisible();
  // The row really has items: an empty state would prove nothing about the table.
  await expect(page.locator('[data-testid="order-detail"] table')).toHaveCount(
    1,
  );

  const { scrollWidth, clientWidth } = await docWidths(page);
  expect(scrollWidth).toBe(clientWidth);

  // The table is allowed to be wider than the phone — inside its own card.
  const wrapper = await page.evaluate(() => {
    const table = document.querySelector('[data-testid="order-detail"] table');
    const scroller = table?.closest(".overflow-x-auto");

    if (!scroller) return null;

    const rect = scroller.getBoundingClientRect();

    return { right: rect.right, left: rect.left };
  });

  expect(wrapper).not.toBeNull();
  expect(wrapper!.left).toBeGreaterThanOrEqual(-1);
  expect(wrapper!.right).toBeLessThanOrEqual(clientWidth + 1);
});

/**
 * Same contract for the discount editor: the editorial form only renders once a
 * discount row exists.
 */
test("no horizontal page scroll on the discount editor at 390x844", async ({
  page,
}) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/admin/discounts/${DISCOUNT_ID}`);
  await expect(page.getByTestId("discount-editor")).toBeVisible();

  const { scrollWidth, clientWidth } = await docWidths(page);
  expect(scrollWidth).toBe(clientWidth);
});

test("desktop two-column layout is unchanged at 1440x900", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/admin/products/${PRODUCT_ID}`);
  await expect(page.getByTestId("variant-matrix")).toBeVisible();

  const { scrollWidth, clientWidth } = await docWidths(page);
  expect(scrollWidth).toBe(clientWidth);

  const layout = await page.evaluate(() => {
    const grid = document.querySelector('[data-testid="product-editor"] > div');
    if (!grid) return null;

    const [left, right] = Array.from(grid.children);
    const leftRect = left.getBoundingClientRect();
    const rightRect = right.getBoundingClientRect();
    const columns = getComputedStyle(grid)
      .gridTemplateColumns.split(" ")
      .map((value) => Number.parseFloat(value));

    return {
      columns,
      leftRight: leftRect.right,
      sidebarLeft: rightRect.left,
      ratio: leftRect.width / (leftRect.width + rightRect.width),
    };
  });

  expect(layout).not.toBeNull();
  expect(layout!.columns).toHaveLength(2);
  // Sidebar beside the main column, not stacked under it.
  expect(layout!.sidebarLeft).toBeGreaterThan(layout!.leftRight);
  expect(layout!.ratio).toBeCloseTo(0.65, 1);
});
