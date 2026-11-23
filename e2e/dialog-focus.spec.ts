import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/**
 * TASK-15.13 — modal dialogs trap Tab and return focus to their trigger.
 *
 * QC measured focus escaping to the sidebar on `Tab` (11/16 for the image
 * picker, 9/12 for the delete confirm, 5/12 for the invite dialog before the
 * fix) and the picker dropping focus on `body` after `Esc`. The checks below
 * press Tab fast (no delay), which is what made Base UI's focus guard — it only
 * moves focus back on the next animation frame — leak in the first place.
 *
 * Opt-in on the same fixture as `real-data.spec.ts`.
 */

const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const COLLECTION_ID =
  process.env.E2E_COLLECTION_ID ?? "50000000-0000-4000-a000-000000000602";
const TAB_PRESSES = 20;

test.skip(
  process.env.E2E_REAL_DATA !== "1",
  "opt-in: needs E2E_REAL_DATA=1 and a reachable DATABASE_URL",
);

const signIn = async (page: Page): Promise<void> => {
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email").fill(EMAIL);
  await page.getByTestId("sign-in-password").fill(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  // Cold start compiles the auth stack on first use; do not use the 10s default.
  await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 });
};

const focusSnapshot = (page: Page) =>
  page.evaluate(() => {
    const dialog = document.querySelector(
      '[role="dialog"], [role="alertdialog"]',
    );
    const active = document.activeElement;

    return {
      testId: active?.getAttribute("data-testid"),
      tag: active?.tagName,
      text:
        active instanceof HTMLElement
          ? active.textContent.trim().slice(0, 32)
          : "",
      inDialog: dialog === null ? false : dialog.contains(active),
    };
  });

/** Presses Tab (or Shift+Tab) and returns every press that left the dialog. */
const escapes = async (page: Page, key: "Tab" | "Shift+Tab" = "Tab") => {
  const outside: string[] = [];

  for (let index = 1; index <= TAB_PRESSES; index += 1) {
    await page.keyboard.press(key);

    const snapshot = await focusSnapshot(page);

    if (!snapshot.inDialog) {
      outside.push(`${index}:${snapshot.testId ?? snapshot.tag}`);
    }
  }

  return outside;
};

/**
 * The first click on an SSR page can land before hydration, where it only
 * focuses the button and nothing opens. Retry until the dialog exists; the
 * poll stops on the first successful click.
 */
const openDialog = async (trigger: Locator, dialog: Locator): Promise<void> => {
  await expect
    .poll(
      async () => {
        await trigger.click();

        return dialog.count();
      },
      { timeout: 30_000 },
    )
    .toBe(1);

  await expect(dialog).toBeVisible();
};

const expectFocus = async (page: Page, testId: string): Promise<void> => {
  await expect
    .poll(async () => (await focusSnapshot(page)).testId)
    .toBe(testId);
};

test("image picker traps Tab and restores the add button (TASK-15.13)", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/products/new", { waitUntil: "domcontentloaded" });

  const add = page.getByTestId("image-multi-add");

  await openDialog(add, page.getByTestId("image-picker"));

  expect(await escapes(page)).toEqual([]);
  expect(await escapes(page, "Shift+Tab")).toEqual([]);

  await page.keyboard.press("Escape");

  await expect(page.getByTestId("image-picker")).toHaveCount(0);
  await expectFocus(page, "image-multi-add");

  // Cancel must restore too, not just Escape.
  await openDialog(add, page.getByTestId("image-picker"));
  await page.getByTestId("image-picker-cancel").click();

  await expect(page.getByTestId("image-picker")).toHaveCount(0);
  await expectFocus(page, "image-multi-add");
});

test("single image picker restores image-select-trigger (TASK-15.13)", async ({
  page,
}) => {
  await signIn(page);
  await page.goto(`/admin/collections/${COLLECTION_ID}`, {
    waitUntil: "domcontentloaded",
  });

  const trigger = page.getByTestId("image-select-trigger").first();

  await openDialog(trigger, page.getByTestId("image-picker"));

  expect(await escapes(page)).toEqual([]);

  await page.keyboard.press("Escape");

  await expect(page.getByTestId("image-picker")).toHaveCount(0);
  await expectFocus(page, "image-select-trigger");
});

test("invite member dialog traps Tab and restores its trigger (TASK-15.13)", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/settings", { waitUntil: "domcontentloaded" });

  const trigger = page.getByRole("button", {
    name: /Mời thành viên|Invite member/i,
  });

  await openDialog(trigger, page.getByRole("dialog"));

  expect(await escapes(page)).toEqual([]);

  await page.keyboard.press("Escape");

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(async () => (await focusSnapshot(page)).text)
    .toContain("Mời thành viên");
});

test("delete confirm traps Tab and keeps its current restore (TASK-15.13)", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/products", { waitUntil: "domcontentloaded" });

  // Select the first data row, then open the two-step destructive confirm.
  const rows = page.getByRole("checkbox");
  const batchDelete = page.getByTestId("batch-delete");

  await expect
    .poll(
      async () => {
        await rows.nth(1).click();

        return batchDelete.count();
      },
      { timeout: 30_000 },
    )
    .toBe(1);

  await openDialog(batchDelete, page.getByTestId("destructive-confirm"));

  expect(await escapes(page)).toEqual([]);

  await page.keyboard.press("Escape");

  await expect(page.getByTestId("destructive-confirm")).toHaveCount(0);
  await expectFocus(page, "batch-delete");
});
