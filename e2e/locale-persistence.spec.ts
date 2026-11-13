import { expect, test } from "@playwright/test";
import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";

/**
 * Locale persistence (TASK-15.7 / TASK-15.8).
 *
 * Two things are checked against the **server-rendered HTML**, not only the live
 * DOM: `<html lang>` must follow the stored preference on the first byte, and the
 * EN choice must still be there after a reload (cookie, not React state).
 */

const LOCALE_COOKIE = "shop_locale";

const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";

const setLocaleCookie = async (
  context: BrowserContext,
  value: string,
): Promise<void> => {
  await context.addCookies([
    { name: LOCALE_COOKIE, value, domain: "localhost", path: "/" },
  ]);
};

/** The attribute straight out of the response body, before React runs. */
const serverLang = async (
  request: APIRequestContext,
  cookieHeader?: string,
): Promise<string | undefined> => {
  // The header is explicit: the assertion is about what the server does with the
  // preference, not about Playwright's cookie-jar plumbing.
  const response = await request.get("/sign-in", {
    headers: cookieHeader ? { cookie: cookieHeader } : {},
  });
  expect(response.status()).toBe(200);

  const match = /<html[^>]*\slang="([a-z]+)"/i.exec(await response.text());

  return match?.[1];
};

const documentLang = async (page: Page): Promise<string> =>
  page.evaluate(() => document.documentElement.lang);

test("server renders the default language when no preference is stored", async ({
  page,
  request,
}) => {
  expect(await serverLang(request)).toBe("vi");

  await page.goto("/sign-in");
  expect(await documentLang(page)).toBe("vi");
});

test("server renders the stored language before any JavaScript runs", async ({
  context,
  page,
  request,
}) => {
  await setLocaleCookie(context, "en");

  expect(await serverLang(request, `${LOCALE_COOKIE}=en`)).toBe("en");

  await page.goto("/sign-in");
  expect(await documentLang(page)).toBe("en");
});

test("toggle survives a reload and keeps the document language", async ({
  page,
}) => {
  test.skip(
    process.env.E2E_REAL_DATA !== "1",
    "opt-in: the language pill lives behind the guard",
  );

  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  await expect(page).toHaveURL(/\/admin$/);

  const languageGroup = page.getByRole("group", { name: /language|ngôn ngữ/i });
  await languageGroup.getByRole("button", { name: "en" }).click();

  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const cookie = (await page.context().cookies()).find(
    (item) => item.name === LOCALE_COOKIE,
  );
  expect(cookie?.value).toBe("en");

  // A full navigation, not a client-side route change: this is the case that
  // used to reset to Vietnamese.
  await page.reload();
  expect(await documentLang(page)).toBe("en");
  await expect(
    languageGroup.getByRole("button", { name: "en" }),
  ).toHaveAttribute("aria-pressed", "true");
  // English copy on the first render, not after a client-side switch.
  await expect(page.getByRole("link", { name: "Products" })).toBeVisible();
});
