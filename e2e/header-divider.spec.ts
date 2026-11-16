import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

/**
 * TASK-15.18 — the header's vertical divider belongs to the mobile hamburger.
 *
 * The header renders `SidebarTrigger` below `md` and used to render the
 * `Separator` at `md` and up, where the trigger is hidden: a 1x24px line with
 * nothing on its left, floating at the top-left of the content column (the bug
 * the user reported as "một đường dọc đang nằm lệch"). The component's
 * `data-vertical:self-stretch` also pinned that line to the header's top border,
 * so even on mobile it started at y=0 instead of being centred.
 *
 * This asserts geometry in the live DOM — a class-name assertion would not see
 * a line that is 1px wide but visually hangs from the wrong edge.
 *
 * Needs the dev staff stub (`bun run e2e:stubbed`), because the shell only
 * renders with a role and the default run has no database.
 */

test.skip(
  process.env.E2E_STAFF_STUB !== "owner",
  "opt-in: needs the dev staff stub (bun run e2e:stubbed) to render the shell",
);

const boxOf = async (
  page: Page,
  selector: string,
): Promise<{ left: number; right: number; top: number; height: number }> => {
  const box = await page.evaluate((query) => {
    const element = document.querySelector(query);
    if (!element) throw new Error(`missing ${query}`);
    const rect = element.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      height: rect.height,
    };
  }, selector);

  return box;
};

const SEPARATOR = 'header [data-slot="separator"]';

test("desktop header draws no divider where the hamburger is hidden", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin");

  await expect(page.getByTestId("header-menu-trigger")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // `display: none` is the fix: a 1px line with no trigger beside it is stray.
  await expect(page.locator(SEPARATOR)).toBeHidden();
});

test("mobile divider sits between the trigger and the breadcrumbs, centred", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");

  const trigger = page.getByTestId("header-menu-trigger");
  await expect(trigger).toBeVisible();
  await expect(page.locator(SEPARATOR)).toBeVisible();

  const header = await boxOf(page, "header");
  const separator = await boxOf(page, SEPARATOR);
  const triggerBox = await boxOf(page, '[data-testid="header-menu-trigger"]');
  const crumbs = await boxOf(page, "header nav");

  // The divider is 1px wide, 24px tall, after the trigger and before the trail.
  expect(Math.round(separator.right - separator.left)).toBe(1);
  expect(Math.round(separator.height)).toBe(24);
  expect(separator.left).toBeGreaterThanOrEqual(triggerBox.right);
  expect(separator.right).toBeLessThanOrEqual(crumbs.left);

  // Centred in the 56px header, tolerating sub-pixel rendering.
  const separatorCenter = separator.top + separator.height / 2;
  const headerCenter = header.top + header.height / 2;
  expect(Math.abs(separatorCenter - headerCenter)).toBeLessThanOrEqual(1);
});
