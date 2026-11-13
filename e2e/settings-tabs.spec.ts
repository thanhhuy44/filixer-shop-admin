import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

/**
 * TASK-15.12 — the settings tab strip must not widen the page at 390px.
 *
 * QC measured `div.group/tabs-list` at 389px with its last tab ending at 405px,
 * so the document scrolled sideways by ~15px. The fix caps the strip at its
 * parent and lets it scroll inside itself, so the assertions are about the
 * document, not just the strip: `scrollWidth === clientWidth` on the root, a
 * strip that is narrower than the viewport but overflows internally, and six
 * tabs that stay reachable by touch (scroll end) and keyboard (arrow keys).
 *
 * Opt-in on the same fixture as `real-data.spec.ts`.
 */

const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const LOCALE_COOKIE = "shop_locale";
const VIEWPORT_390 = { width: 390, height: 844 };
const VIEWPORT_1440 = { width: 1440, height: 900 };

test.skip(
  process.env.E2E_REAL_DATA !== "1",
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

const signIn = async (page: Page): Promise<void> => {
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  // Cold start compiles the auth stack on first use (~10s+), so this cannot
  // rely on the default 10s expect timeout.
  await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 });
};

const documentWidths = async (
  page: Page,
): Promise<{ scroll: number; client: number }> =>
  page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));

for (const locale of ["vi", "en"] as const) {
  test(`settings tab strip keeps the page inside 390px — ${locale}`, async ({
    context,
    page,
  }) => {
    await context.addCookies([
      { name: LOCALE_COOKIE, value: locale, domain: "localhost", path: "/" },
    ]);
    await page.setViewportSize(VIEWPORT_390);
    await signIn(page);

    // `domcontentloaded`: the strip is in the SSR document, while a seeded
    // thumbnail from an external host can stall `load` on this network.
    await page.goto("/admin/settings", { waitUntil: "domcontentloaded" });

    const tabs = page.getByRole("tablist");

    await expect(tabs).toBeVisible();
    await expect(tabs.getByRole("tab")).toHaveCount(6);

    // 1. The page itself must not scroll sideways (the reported bug was 405 > 390).
    expect(await documentWidths(page)).toEqual(
      expect.objectContaining({ scroll: 390, client: 390 }),
    );

    // 2. The strip fits the viewport but overflows inside itself, i.e. it scrolls.
    const box = await tabs.boundingBox();

    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(VIEWPORT_390.width);

    const stripWidths = await tabs.evaluate((element) => ({
      scroll: element.scrollWidth,
      client: element.clientWidth,
    }));

    expect(stripWidths.scroll).toBeGreaterThan(stripWidths.client);

    // 3. Touch: the strip scrolls all the way to the last tab, and every tab is
    //    tappable. The `poll` retries the click because the SSR markup can be
    //    clicked before Base UI hydrates: the click focuses the tab then, but it
    //    does not select it, so only a post-hydration click proves the tap.
    const touched = await tabs.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;

      return element.scrollLeft;
    });

    expect(touched).toBeGreaterThan(0);

    const triggers = tabs.getByRole("tab");

    const activate = async (index: number): Promise<void> => {
      await expect
        .poll(
          async () => {
            await triggers.nth(index).click();

            return triggers.nth(index).getAttribute("aria-selected");
          },
          { timeout: 30_000, message: `tab ${index} did not activate` },
        )
        .toBe("true");
    };

    for (let index = 0; index < 6; index += 1) {
      await activate(index);
    }

    // 4. Keyboard: arrow keys walk all six tabs, and the browser brings the last
    //    one into view instead of leaving it past the right edge. Clicking the
    //    first tab mirrors a real user entering the composite widget (Base UI's
    //    roving tabindex starts at the selected tab, so `.focus()` alone would
    //    leave the composite's active item elsewhere).
    await activate(0);

    const isActiveElement = async (index: number): Promise<boolean> =>
      triggers
        .nth(index)
        .evaluate((element) => element === document.activeElement);

    for (let index = 1; index < 6; index += 1) {
      await page.keyboard.press("ArrowRight");
      await expect.poll(() => isActiveElement(index)).toBe(true);
    }

    const lastBox = await triggers.last().boundingBox();

    expect(lastBox).not.toBeNull();
    expect(lastBox!.x).toBeGreaterThanOrEqual(0);
    expect(lastBox!.x + lastBox!.width).toBeLessThanOrEqual(VIEWPORT_390.width);

    // Moving focus inside the strip must not widen the page either.
    expect(await documentWidths(page)).toEqual(
      expect.objectContaining({ scroll: 390, client: 390 }),
    );
  });
}

test("settings tab strip is unchanged at 1440px", async ({ page }) => {
  await page.setViewportSize(VIEWPORT_1440);
  await signIn(page);
  await page.goto("/admin/settings", { waitUntil: "domcontentloaded" });

  expect(await documentWidths(page)).toEqual(
    expect.objectContaining({ scroll: 1440, client: 1440 }),
  );

  // `w-fit` at desktop: the strip is exactly as wide as its content.
  const stripWidths = await page.getByRole("tablist").evaluate((element) => ({
    scroll: element.scrollWidth,
    client: element.clientWidth,
  }));

  expect(stripWidths.scroll).toBe(stripWidths.client);
});
