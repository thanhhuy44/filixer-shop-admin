import { expect, test } from "@playwright/test";

/**
 * Backend-error guard state — opt-in, gated on `E2E_BACKEND_ERROR=1`.
 *
 * Why it needs a dedicated mode: the guard can only show this state when a
 * request fails AFTER the auth layer has been passed. A dead database is NOT
 * enough — `auth.api.getSession` fails closed to "no session", so the app
 * correctly shows `auth-required` (measured on 2026-10-31 with a session cookie
 * and an unreachable `DATABASE_URL`).
 *
 * So this spec simulates the outage at the guard's own probe (`staff/me`) with a
 * 500 oRPC error envelope. The card, the copy and the retry wiring are the real
 * components; only the failure is injected. Nothing in `src/**` is touched and
 * the default `bun run e2e` run never executes this file.
 */

const OUTAGE = {
  defined: false,
  code: "INTERNAL_SERVER_ERROR",
  status: 500,
  message: "database unavailable",
};

test.skip(
  process.env.E2E_BACKEND_ERROR !== "1",
  "opt-in outage simulation: set E2E_BACKEND_ERROR=1",
);

test("outage after auth shows the error card and the retry really retries", async ({
  page,
}) => {
  let calls = 0;

  await page.route("**/api/rpc/staff/me**", async (route) => {
    calls += 1;
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ json: OUTAGE }),
    });
  });

  await page.goto("/admin/collections");

  // Not "no session" and not "no permission": an outage gets its own card.
  await expect(page.getByTestId("backend-error")).toBeVisible();
  await expect(page.getByTestId("backend-error-retry")).toBeVisible();
  await expect(page.getByTestId("auth-required")).toHaveCount(0);

  expect(calls).toBe(1);

  await page.getByTestId("backend-error-retry").click();
  await expect.poll(() => calls, { timeout: 10_000 }).toBe(2);

  // Still an outage, so the card must stay (no flash of an empty shell).
  await expect(page.getByTestId("backend-error")).toBeVisible();
});
