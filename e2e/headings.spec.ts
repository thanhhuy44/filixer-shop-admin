import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

/**
 * TASK-15.11 — every admin page exposes exactly one `h1`.
 *
 * The check is the count in the live DOM (what a screen reader walks), not a
 * grep for `<h1` in the JSX: a heading rendered behind a loading branch or
 * twice through a nested layout is exactly the kind of thing a source scan
 * cannot see.
 *
 * Opt-in on the same fixture as `real-data.spec.ts`, because most of these
 * routes only render their heading once the row they load exists. That used to
 * exclude `/admin/orders/$orderId` and `/admin/discounts/$discountId` — the
 * fixture shipped no order and no discount, so both screens were only ever
 * checked in their empty state (TASK-15.20). The fixture now ships one of each,
 * so every one of the 19 admin routes is swept with real data.
 */

const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const PRODUCT_ID =
  process.env.E2E_PRODUCT_ID ?? "50000000-0000-4000-a000-000000000501";
const COLLECTION_ID =
  process.env.E2E_COLLECTION_ID ?? "50000000-0000-4000-a000-000000000602";
const CUSTOMER_ID =
  process.env.E2E_CUSTOMER_ID ?? "70000000-0000-4000-a000-000000000701";
const ORDER_ID =
  process.env.E2E_ORDER_ID ?? "72000000-0000-4000-a000-000000000701";
const DISCOUNT_ID =
  process.env.E2E_DISCOUNT_ID ?? "74000000-0000-4000-a000-000000000701";
const LOCALE_COOKIE = "shop_locale";

test.skip(
  process.env.E2E_REAL_DATA !== "1",
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

const ROUTES: readonly { readonly path: string; readonly screen: string }[] = [
  { path: "/admin", screen: "dashboard" },
  { path: "/admin/products", screen: "products list" },
  { path: "/admin/products/new", screen: "new product" },
  { path: `/admin/products/${PRODUCT_ID}`, screen: "product editor" },
  { path: "/admin/collections", screen: "collections list" },
  { path: "/admin/collections/new", screen: "new collection" },
  { path: `/admin/collections/${COLLECTION_ID}`, screen: "collection editor" },
  { path: "/admin/customers", screen: "customers list" },
  { path: "/admin/customers/new", screen: "new customer" },
  { path: `/admin/customers/${CUSTOMER_ID}`, screen: "customer detail" },
  { path: "/admin/inventory", screen: "inventory" },
  { path: "/admin/orders", screen: "orders list" },
  { path: `/admin/orders/${ORDER_ID}`, screen: "order detail" },
  { path: "/admin/discounts", screen: "discounts list" },
  { path: "/admin/discounts/new", screen: "new discount" },
  { path: `/admin/discounts/${DISCOUNT_ID}`, screen: "discount editor" },
  { path: "/admin/campaigns", screen: "campaigns" },
  { path: "/admin/audit-logs", screen: "audit log" },
  { path: "/admin/settings", screen: "settings" },
];

const signIn = async (page: Page): Promise<void> => {
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  await expect(page).toHaveURL(/\/admin$/);
};

const setLocale = async (
  context: BrowserContext,
  locale: "vi" | "en",
): Promise<void> => {
  await context.addCookies([
    { name: LOCALE_COOKIE, value: locale, domain: "localhost", path: "/" },
  ]);
};

const headings = async (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll("h1"))
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);

        return (
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      })
      .map((element) => element.textContent.trim()),
  );

for (const locale of ["vi", "en"] as const) {
  for (const viewport of [
    { width: 1440, height: 900, label: "1440" },
    { width: 390, height: 844, label: "390" },
  ]) {
    test(`one h1 per admin page — ${locale} @ ${viewport.label}`, async ({
      context,
      page,
    }) => {
      await setLocale(context, locale);
      await signIn(page);
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      for (const route of ROUTES) {
        // `domcontentloaded`, not `load`: the heading is already in the SSR
        // document, while a product thumbnail from an external host (the
        // fixture seeds `picsum.photos` URLs) stalls `load` for minutes on a
        // network that cannot reach it, without saying anything about `h1`.
        await page.goto(route.path, { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

        const found = await headings(page);
        expect(found, `${route.path} (${route.screen})`).toHaveLength(1);
        expect(found[0], `${route.path} has an empty h1`).not.toBe("");
      }
    });
  }
}
