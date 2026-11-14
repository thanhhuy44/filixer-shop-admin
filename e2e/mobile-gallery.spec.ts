import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/**
 * TASK-15.4 — mobile (390×844) gallery gestures and the 390px responsive audit.
 *
 * The gallery's touch path is `@dnd-kit/react`'s default PointerSensor: a touch
 * drag starts after a 250ms hold with 5px tolerance, which is what lets a quick
 * swipe still scroll the page. The drag is dispatched as real CDP touch events
 * (not `page.mouse`), because that is the only way to exercise the touch
 * activation constraint.
 *
 * Two things this spec has to respect, both learned the hard way:
 *
 *   1. Wait for hydration before touching the gallery. `toHaveCount(3)` matches
 *      the SSR markup, so a drag in that window hits no dnd-kit listener and
 *      does nothing. `openGallery` opens/closes the picker once as a reliable
 *      "handlers are live" probe.
 *   2. Do not assert the document scroll position during a reorder. `dnd-kit`
 *      autoscrolls while a tile is held near the viewport edge, so `scrollY`
 *      legitimately changes; "native scroll is not hijacked" is covered by the
 *      separate swipe test below instead.
 *
 * Opt-in on the same fixture as `real-data.spec.ts`. `playwright.config.ts` has
 * one `chromium` project, so the spec sets its own mobile viewport.
 */

const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const PRODUCT_ID =
  process.env.E2E_PRODUCT_ID ?? "50000000-0000-4000-a000-000000000501";
const MOBILE = { width: 390, height: 844 } as const;
const LOCALE_COOKIE = "shop_locale";

test.skip(
  process.env.E2E_REAL_DATA !== "1",
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

test.use({
  viewport: MOBILE,
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

const signIn = async (page: Page): Promise<void> => {
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 });
};

const tileSources = (page: Page): Promise<string[]> =>
  page
    .locator('[data-testid^="image-multi-tile-"] img')
    .evaluateAll((images) =>
      images.map((image) => image.getAttribute("src") ?? ""),
    );

const centreOf = async (
  locator: Locator,
): Promise<{ readonly x: number; readonly y: number }> => {
  const box = await locator.boundingBox();

  if (box === null) throw new Error("element has no bounding box");

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/**
 * SSR renders the tiles before React hydrates, so `toHaveCount(3)` alone does
 * not mean the dnd-kit listener exists. Opening the picker once is a reliable
 * "handlers are live" probe: the first click can land pre-hydration (focus
 * only), so retry until the dialog exists, then close it again.
 */
const waitForHydration = async (page: Page): Promise<void> => {
  const add = page.getByTestId("image-multi-add");
  await add.scrollIntoViewIfNeeded();

  for (let attempt = 0; attempt < 8; attempt += 1) {
    if ((await page.getByTestId("image-picker").count()) > 0) break;
    await add.click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(400);
  }

  await expect(page.getByTestId("image-picker")).toBeVisible({
    timeout: 20_000,
  });
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("image-picker")).toHaveCount(0);
};

const openGallery = async (page: Page): Promise<void> => {
  await page.goto(`/admin/products/${PRODUCT_ID}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator('[data-testid^="image-multi-tile-"]')).toHaveCount(
    3,
    { timeout: 30_000 },
  );
  await waitForHydration(page);
};

/**
 * The real touch path: hold the drag handle past the 250ms activation delay with
 * CDP touch events, drag over the last tile, and let the sortable commit.
 * dnd-kit autoscrolls while the tile is held, so the document may scroll here —
 * that is expected and asserted separately by the swipe test below.
 */
test("long-press touch drag reorders the gallery at 390px", async ({
  context,
  page,
}) => {
  await context.addCookies([
    { name: LOCALE_COOKIE, value: "en", domain: "localhost", path: "/" },
  ]);
  await signIn(page);
  await openGallery(page);

  await page.evaluate(() => {
    (window as unknown as { __qcPointerCancel: number }).__qcPointerCancel = 0;
    document.addEventListener(
      "pointercancel",
      () => {
        (
          window as unknown as { __qcPointerCancel: number }
        ).__qcPointerCancel += 1;
      },
      true,
    );
  });

  const before = await tileSources(page);
  const handle = page.getByTestId("image-multi-drag-0");
  await handle.scrollIntoViewIfNeeded();
  const from = await centreOf(handle);
  const to = await centreOf(page.getByTestId("image-multi-tile-2"));

  const client = await context.newCDPSession(page);
  const point = (x: number, y: number) => [{ x, y, id: 1 }];

  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: point(from.x, from.y),
  });
  // Past the 250ms long-press window, with no moves that reset the delay.
  await page.waitForTimeout(450);
  for (let step = 1; step <= 12; step += 1) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point(
        from.x + ((to.x - from.x) * step) / 12,
        from.y + ((to.y - from.y) * step) / 12,
      ),
    });
    await page.waitForTimeout(25);
  }
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await client.detach();

  await expect
    .poll(async () => (await tileSources(page))[0], { timeout: 15_000 })
    .toBe(before[1]);

  const after = await tileSources(page);
  console.log(
    `[touch-reorder] before=${JSON.stringify(before)} after=${JSON.stringify(after)}`,
  );
  expect(after).toEqual([before[1], before[2], before[0]]);

  const cancelled = await page.evaluate(
    () =>
      (window as unknown as { __qcPointerCancel: number }).__qcPointerCancel,
  );
  expect(cancelled, "pointercancel must not abort the touch drag").toBe(0);
});

test("a quick touch swipe scrolls the page and does not reorder the gallery", async ({
  context,
  page,
}) => {
  await context.addCookies([
    { name: LOCALE_COOKIE, value: "en", domain: "localhost", path: "/" },
  ]);
  await signIn(page);
  await openGallery(page);

  const before = await tileSources(page);
  const grid = page.getByTestId("image-multi-select");
  await grid.scrollIntoViewIfNeeded();
  const box = await grid.boundingBox();
  expect(box).not.toBeNull();

  const scrollBefore = await page.evaluate(() => window.scrollY);
  const client = await context.newCDPSession(page);
  const point = (x: number, y: number) => [{ x, y, id: 1 }];
  const startX = 195;
  const startY = Math.min(MOBILE.height - 80, box!.y + box!.height - 20);
  const endY = startY - 260;

  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: point(startX, startY),
  });
  for (let step = 1; step <= 8; step += 1) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point(startX, startY + ((endY - startY) * step) / 8),
    });
    await page.waitForTimeout(16);
  }
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await client.detach();

  // The swipe is a scroll gesture, not a drag: the order must not change.
  await expect
    .poll(async () => page.evaluate(() => window.scrollY), { timeout: 5_000 })
    .toBeGreaterThan(scrollBefore);
  expect(await tileSources(page)).toEqual(before);
});

test("19 admin routes load at 390px with no horizontal overflow", async ({
  context,
  page,
}) => {
  test.setTimeout(240_000);

  await context.addCookies([
    { name: LOCALE_COOKIE, value: "en", domain: "localhost", path: "/" },
  ]);
  await signIn(page);

  const ADMIN_ROUTES: readonly string[] = [
    "/admin",
    "/admin/products",
    "/admin/products/new",
    `/admin/products/${PRODUCT_ID}`,
    "/admin/collections",
    "/admin/collections/new",
    "/admin/collections/50000000-0000-4000-a000-000000000602",
    "/admin/customers",
    "/admin/customers/new",
    "/admin/customers/70000000-0000-4000-a000-000000000701",
    "/admin/inventory",
    "/admin/orders",
    "/admin/orders/00000000-0000-4000-a000-000000000999",
    "/admin/discounts",
    "/admin/discounts/new",
    "/admin/discounts/00000000-0000-4000-a000-000000000999",
    "/admin/campaigns",
    "/admin/audit-logs",
    "/admin/settings",
  ];

  const overflows: { route: string; scroll: number; client: number }[] = [];
  const clipped: string[] = [];

  for (const route of ADMIN_ROUTES) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(150);

    const width = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));

    if (width.scroll !== MOBILE.width || width.client !== MOBILE.width) {
      overflows.push({
        route,
        scroll: width.scroll,
        client: width.client,
      });
    }

    const controls = await page.evaluate((viewportWidth) => {
      const clippedControls: string[] = [];
      const scrollableAncestor = (element: HTMLElement): boolean => {
        let node: HTMLElement | null = element.parentElement;

        while (node !== null && node !== document.body) {
          const style = getComputedStyle(node);
          const scrollable =
            style.overflowX === "auto" || style.overflowX === "scroll";

          if (scrollable && node.scrollWidth > node.clientWidth) return true;
          node = node.parentElement;
        }

        return false;
      };

      for (const control of Array.from(
        document.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea, [role="button"]',
        ),
      )) {
        const rect = control.getBoundingClientRect();
        const style = getComputedStyle(control);

        if (rect.width === 0 || rect.height === 0) continue;
        if (style.visibility === "hidden" || style.display === "none") continue;
        if (scrollableAncestor(control)) continue;

        if (rect.left < -1 || rect.right > viewportWidth + 1) {
          clippedControls.push(
            `${control.tagName.toLowerCase()}:${control.textContent.trim().slice(0, 24) || control.getAttribute("data-testid") || "?"}`,
          );
        }
      }

      return clippedControls;
    }, MOBILE.width);

    for (const control of controls) clipped.push(`${route} → ${control}`);
  }

  console.log(`[routes] ${ADMIN_ROUTES.length} swept at 390px`);
  console.log(`[overflow] ${JSON.stringify(overflows)}`);
  console.log(`[clipped] ${JSON.stringify(clipped)}`);

  expect(overflows, "routes widening the document at 390px").toEqual([]);
  expect(clipped, "controls clipped by the 390px viewport").toEqual([]);
});

test("the media picker stays inside the 390px viewport", async ({
  context,
  page,
}) => {
  await context.addCookies([
    { name: LOCALE_COOKIE, value: "en", domain: "localhost", path: "/" },
  ]);
  await signIn(page);
  await openGallery(page);

  const add = page.getByTestId("image-multi-add");
  await add.scrollIntoViewIfNeeded();
  await expect(add).toBeVisible();

  // A first click can land before hydration; check for the dialog before
  // clicking again so an open backdrop is never clicked twice.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if ((await page.getByTestId("image-picker").count()) > 0) break;
    await add.click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(700);
  }

  const picker = page.getByTestId("image-picker");
  await expect(picker).toBeVisible({ timeout: 30_000 });

  const box = await picker.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
  expect(box!.height).toBeLessThanOrEqual(MOBILE.height + 1);

  const close = page.getByTestId("image-picker-cancel");
  await expect(close).toBeVisible();
  await close.click();
  await expect(picker).toHaveCount(0);
});
