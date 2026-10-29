import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * Smoke spec — iteration 2, two modes.
 *
 * Mode A (default, no stub): the real guard. `DATABASE_URL` points at a
 * Coolify-internal Docker host that is unreachable from this machine, so
 * `staff.me` fails and the app must show one of three HONEST states — never a
 * blank page: `auth-required` (no session), `backend-error` (outage, retry
 * button) or `forbidden-card` (role lacks the module). A route that renders
 * none of them is a real defect, not an environment artifact.
 *
 * Mode B (`E2E_STAFF_STUB=owner`): dev-only staff stub, used to produce
 * screenshots a human can review — sidebar with all modules, product table with
 * rows. The stub is gated on `import.meta.env.DEV` inside the app, so this mode
 * cannot exist in a production build.
 *
 * Not covered, deliberately: login and create-product against a real database.
 * They need `shop_admin` + a live session; stubbing them would prove nothing.
 */

const STUB_MODE = process.env.E2E_STAFF_STUB === "owner";

const SHOTS_DIR = join(
  process.cwd(),
  "e2e",
  "screenshots",
  STUB_MODE ? "phase-2-stubbed" : "phase-2",
);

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

const GUARD_STATES = [
  '[data-testid="auth-required"]',
  '[data-testid="backend-error"]',
  '[data-testid="forbidden-card"]',
] as const;

/** Noise from the known-unreachable DB host, not from the UI. */
const EXPECTED_CONSOLE_NOISE: readonly RegExp[] = [
  /Failed to fetch/i,
  /net::ERR_/i,
  /Failed to load resource/i,
  /status of 5\d\d/i,
  /Unable to connect/i,
  /ECONNREFUSED/i,
  /getaddrinfo/i,
  /\[better-auth\] Base URL/i,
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

/** Which honest guard state is on screen, or "none". */
const visibleGuardState = async (page: Page): Promise<string> => {
  for (const selector of GUARD_STATES) {
    if (await page.locator(selector).first().isVisible()) {
      return selector.replace(/\[data-testid="(.*)"\]/, "$1");
    }
  }
  return "none";
};

test(
  `/ redirects to ${STUB_MODE ? "the dashboard" : "sign-in"}`,
  { tag: "@shots" },
  async ({ page }) => {
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(response?.status() ?? 200).toBeLessThan(500);

    if (STUB_MODE) {
      // `/` is a session decision point and the stub only replaces the guard,
      // not the session check, so the stubbed run enters through `/admin`.
      await page.goto("/admin", { waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("admin-sidebar")).toBeVisible();
      await shoot(page, "admin-entry");
    } else {
      await expect(page).toHaveURL(/\/sign-in/, { timeout: 20_000 });
      await expect(page.getByTestId("auth-required")).toBeVisible();
    }

    await shoot(page, "home-redirect");
  },
);

for (const route of ADMIN_ROUTES) {
  test(
    `${route.path} renders ${STUB_MODE ? "the admin shell" : "an honest guard state"}`,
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

      if (STUB_MODE) {
        await expect(
          page.getByTestId("admin-sidebar"),
          `${route.path} must render the shell when stubbed`,
        ).toBeVisible({ timeout: 20_000 });
        await expect(page.locator('[data-testid^="nav-item-"]')).toHaveCount(
          10,
        );
      } else {
        await expect
          .poll(() => visibleGuardState(page), {
            timeout: 25_000,
            message: `${route.path} must show one of auth-required / backend-error / forbidden-card`,
          })
          .not.toBe("none");
        console.log(
          `[e2e] ${route.path} state=${await visibleGuardState(page)}`,
        );
      }

      const bodyText = (await page.locator("body").innerText()).trim();
      expect(
        bodyText.length,
        `${route.path} must not be blank`,
      ).toBeGreaterThan(20);
      expect(errors, `unexpected console errors on ${route.path}`).toEqual([]);

      await shoot(page, route.slug);
    },
  );
}

test("run mode is reported with its expected surface", async ({ page }) => {
  await page.goto("/admin/products", { waitUntil: "domcontentloaded" });

  if (STUB_MODE) {
    await expect(page.getByTestId("admin-sidebar")).toBeVisible({
      timeout: 20_000,
    });
    const navCount = await page.locator('[data-testid^="nav-item-"]').count();

    console.log(`[e2e] mode=stubbed navItems=${navCount}`);
    return;
  }

  await expect
    .poll(() => visibleGuardState(page), { timeout: 25_000 })
    .not.toBe("none");

  console.log(
    `[e2e] mode=real /admin/products state=${await visibleGuardState(page)}`,
  );
});
