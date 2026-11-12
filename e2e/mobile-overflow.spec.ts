import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

/**
 * TASK-15.6 — the product editor must not scroll horizontally at 390px.
 *
 * Opt-in like `real-data.spec.ts`: the overflow only exists when the variant
 * matrix renders real rows, so this needs the same database fixture. The
 * layout numbers are read from the live box model — a class-name assertion would
 * pass while the page still scrolled.
 */

const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const PRODUCT_ID =
  process.env.E2E_PRODUCT_ID ?? "50000000-0000-4000-a000-000000000501";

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
