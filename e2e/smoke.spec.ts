import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * Smoke spec — iteration 1.
 *
 * Environment reality this spec is written against: `DATABASE_URL` in
 * `.env.local` points at a Coolify-internal Docker host, so it is unreachable
 * from this machine. The dev server still boots (drizzle opens a lazy pool),
 * but any query fails, so `/admin/*` resolves to the shell plus `ForbiddenCard`
 * or an empty state. Therefore the assertions are "page is alive and honest":
 * no blank document, no 5xx, no unexpected console error — NOT "10 nav items
 * rendered" or "table has rows", which would fail for reasons unrelated to UI.
 *
 * Login and create-product flows are intentionally absent: they need a real
 * `shop_admin` database and a session. A stubbed version would prove nothing.
 */

const SHOTS_DIR = join(process.cwd(), "e2e", "screenshots", "phase-2");

const ADMIN_ROUTES: readonly { path: string; slug: string }[] = [
  { path: "/admin", slug: "admin-dashboard" },
  { path: "/admin/orders", slug: "admin-orders" },
  { path: "/admin/products", slug: "admin-products" },
  { path: "/admin/products/new", slug: "admin-products-new" },
  { path: "/admin/collections", slug: "admin-collections" },
  { path: "/admin/inventory", slug: "admin-inventory" },
  { path: "/admin/customers", slug: "admin-customers" },
  { path: "/admin/discounts", slug: "admin-discounts" },
  { path: "/admin/campaigns", slug: "admin-campaigns" },
  { path: "/admin/settings", slug: "admin-settings" },
  { path: "/admin/audit-logs", slug: "admin-audit-logs" },
];

/** Noise that comes from the known-broken DB host, not from the UI. */
const EXPECTED_CONSOLE_NOISE: readonly RegExp[] = [
  /Failed to fetch/i,
  /net::ERR_/i,
  /Failed to load resource/i,
  /status of 5\d\d/i,
  /Unable to connect/i,
  /ECONNREFUSED/i,
  /getaddrinfo/i,
];

const collectConsoleErrors = (page: Page): string[] => {
  const errors: string[] = [];

  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (EXPECTED_CONSOLE_NOISE.some((pattern) => pattern.test(text))) return;
    errors.push(text);
  });
  page.on("pageerror", (error) => {
    if (EXPECTED_CONSOLE_NOISE.some((pattern) => pattern.test(error.message)))
      return;
    errors.push(error.message);
  });

  return errors;
};

const shoot = async (page: Page, slug: string): Promise<void> => {
  await mkdir(SHOTS_DIR, { recursive: true });
  await page.screenshot({
    path: join(SHOTS_DIR, `${slug}.png`),
    fullPage: true,
  });
};

test(
  "home page renders with a document title",
  { tag: "@shots" },
  async ({ page }) => {
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });

    expect(response?.status(), "home must not return 5xx").toBeLessThan(500);
    await expect(page).toHaveTitle(/./);
    await shoot(page, "home");
  },
);

for (const route of ADMIN_ROUTES) {
  test(
    `${route.path} renders shell or ForbiddenCard without console errors`,
    { tag: "@shots" },
    async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const response = await page.goto(route.path, {
        waitUntil: "domcontentloaded",
      });

      expect(
        response?.status() ?? 200,
        `${route.path} must not return 5xx`,
      ).toBeLessThan(500);

      const body = page.locator("body");
      await expect(body).toBeVisible();

      // Hydration comes first: the admin shell is client-rendered, so waiting
      // for a visible landmark is the real "not blank" assertion. Either the
      // shell (nav/sidebar) or the 403 guard must appear; with the DB
      // unreachable the guard is the expected outcome.
      const shellOrForbidden = page.locator(
        '[data-testid="admin-sidebar"], [data-testid="forbidden-card"], nav',
      );
      await expect(
        shellOrForbidden.first(),
        `${route.path} must render shell or ForbiddenCard`,
      ).toBeVisible({ timeout: 20_000 });

      const text = (await body.innerText()).trim();
      expect(text.length, `${route.path} must not be blank`).toBeGreaterThan(
        20,
      );

      expect(errors, `unexpected console errors on ${route.path}`).toEqual([]);

      await shoot(page, route.slug);
    },
  );
}
