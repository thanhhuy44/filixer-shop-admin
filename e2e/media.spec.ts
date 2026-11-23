import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/**
 * ImageSelect (M4) end-to-end — opt-in, `E2E_MEDIA=1`.
 *
 * Covers the two screens the component was wired into (collection cover, banner
 * desktop/mobile): open the picker, pick an existing image, upload, remove, and
 * the `409 MEDIA_IN_USE` path. Media RPC and the S3 POST are intercepted, so the
 * real bucket is never touched; everything else (auth, pages, forms) is the real
 * app against the scratch Postgres from `e2e/README.md`.
 *
 * The upload tests are the regression guard for the live-`FileList` bug found in
 * QC: clearing `input.value` before copying `files` empties the list, and a
 * mocked FileList in a unit test cannot reproduce it.
 */

const ENABLED = process.env.E2E_MEDIA === "1";
const EMAIL = process.env.E2E_EMAIL ?? "qc-review@filixer.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "QcReview-2026!";
const MANUAL_COLLECTION =
  process.env.E2E_MANUAL_COLLECTION ?? "50000000-0000-4000-a000-000000000602";
const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:4340";

test.skip(
  !ENABLED,
  "opt-in: needs E2E_MEDIA=1 plus the scratch database from e2e/README.md",
);

const UUID = "4f1c2f2e-1111-4222-8333-444455556666";
const IMG = `${BASE_URL}/__qc_img/${UUID}-cover.png`;
const IMG_2 = `${BASE_URL}/__qc_img/${UUID}-cover-2.png`;
/** The first presigned upload of a page; each upload gets its own URL after. */
const UPLOADED = `${BASE_URL}/__qc_img/${UUID}-uploaded-1.png`;

/** 1x1 PNG: enough for compressImageFile + canvas.toBlob("image/webp"). */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

const json = (payload: unknown): string => JSON.stringify({ json: payload });

/**
 * No S3 in CI: the picker lists one fake object, presign points at a local URL
 * and `DeleteObject` returns the real 409 envelope, so the UI has to handle the
 * same shapes the server sends.
 */
const stubMedia = async (page: Page): Promise<void> => {
  await page.route("**/__qc_img/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: PNG }),
  );
  // The presigned POST is stubbed at fetch level: fulfilling a FormData POST
  // through Playwright routing is intermittently aborted (net::ERR_ABORTED),
  // which would leave the row pending. Real S3 CORS is out of scope here.
  await page.addInitScript(() => {
    const realFetch = window.fetch;

    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.includes("/__qc_upload")) {
        return Promise.resolve(new Response(null, { status: 200 }));
      }

      return realFetch(input, init);
    };
  });

  await page.route("**/api/rpc/media/getStorageStatus**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: json({ configured: true, missing: [] }),
    }),
  );

  await page.route("**/api/rpc/media/listObjects**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: json({
        items: [
          {
            key: `collections/general/${UUID}-cover.png`,
            url: IMG,
            name: `${UUID}-cover.png`,
            sizeBytes: 1024,
            lastModified: "2026-11-11T00:00:00.000Z",
          },
          {
            key: `collections/general/${UUID}-cover-2.png`,
            url: IMG_2,
            name: `${UUID}-cover-2.png`,
            sizeBytes: 1024,
            lastModified: "2026-11-11T00:00:00.000Z",
          },
        ],
        nextCursor: null,
      }),
    }),
  );

  let uploadSeq = 0;

  await page.route("**/api/rpc/media/generate*PresignedUrl**", (route) => {
    uploadSeq += 1;
    const uploadedUrl = `${BASE_URL}/__qc_img/${UUID}-uploaded-${uploadSeq}.png`;
    // The browser compresses PNG to WebP before presigning; mirror whatever
    // contentType the client asked for so uploadMedia's equality check passes.
    let contentType = "image/webp";

    try {
      const payload = route.request().postDataJSON() as {
        json?: { contentType?: string };
        contentType?: string;
      };
      contentType =
        payload.json?.contentType ?? payload.contentType ?? contentType;
    } catch {
      // Not JSON: keep the WebP default the compressor produces.
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: json({
        uploadUrl: `${BASE_URL}/__qc_upload`,
        fields: {},
        key: `collections/general/${UUID}-uploaded-${uploadSeq}.png`,
        fileUrl: uploadedUrl,
        contentType,
        expiresInSeconds: 300,
      }),
    });
  });

  await page.route("**/api/rpc/media/deleteObject**", (route) =>
    route.fulfill({
      status: 409,
      contentType: "application/json",
      body: json({
        defined: false,
        code: "MEDIA_IN_USE",
        status: 409,
        message: "Image is still in use",
        data: {
          usage: [
            {
              type: "collection",
              table: "collections",
              field: "image_url",
              id: MANUAL_COLLECTION,
              label: "Bộ sưu tập Thu Đông",
            },
          ],
        },
      }),
    }),
  );
};

const signIn = async (page: Page): Promise<void> => {
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  const emailInput = page.getByTestId("sign-in-email");
  const passwordInput = page.getByTestId("sign-in-password");

  await emailInput.fill(EMAIL);
  await passwordInput.fill(PASSWORD);
  await expect(emailInput).toHaveValue(EMAIL);
  await expect(passwordInput).toHaveValue(PASSWORD);
  await page.getByTestId("sign-in-submit").click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 });
};

const picker = (page: Page): Locator => page.getByTestId("image-picker");

/**
 * TASK-15.15 pattern, applied here after the full-suite re-run: the picker
 * trigger is in the SSR markup long before React hydrates, so a click in that
 * window touches the DOM without opening anything. Waiting for React's
 * `__reactFiber$<id>` key inside the shell is a side-effect-free "handlers are
 * live" signal — measured: without it all five picker tests fail on
 * `image-picker` / `banner-add`, with it they pass.
 */
const waitForHydration = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => {
      const nodes = Array.from(
        document.querySelectorAll("main, [data-testid='admin-sidebar']"),
      );

      return nodes.some((node) =>
        Object.keys(node).some((key) => key.startsWith("__reactFiber$")),
      );
    },
    null,
    { timeout: 30_000 },
  );
};

const openPicker = async (page: Page, trigger: Locator): Promise<void> => {
  await trigger.click();
  await expect(picker(page)).toBeVisible();
  await expect(page.getByTestId("image-picker-tile-0")).toBeVisible();
};

const chooseTile = async (page: Page): Promise<void> => {
  await page.getByTestId("image-picker-tile-0").click();
  await page.getByTestId("image-picker-confirm").click();
  await expect(picker(page)).toHaveCount(0);
};

const upload = async (page: Page): Promise<void> => {
  // No tabs any more: the Upload button and the hidden file input live in the
  // toolbar row next to the search field.
  await page.getByTestId("image-upload-input").setInputFiles({
    name: "qc-cover.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  // The upload tab is swapped for the library tab as soon as the upload lands,
  // so the row is not observable reliably (QC ace5cf5). The uploaded object
  // appearing in the grid is the same signal — and it stays absent when the
  // live FileList bug drops the file. Pattern match because every upload gets
  // its own URL in this harness.
  await expect(page.locator('img[src*="-uploaded-"]').first()).toBeVisible({
    timeout: 30_000,
  });
  const confirm = page.getByTestId("image-picker-confirm");
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(picker(page)).toHaveCount(0);
};

/**
 * Pointer drag from a tile's handle onto another tile, the same path a user
 * takes (the handle is the only draggable element).
 */
const dragTile = async (
  page: Page,
  from: number,
  to: number,
): Promise<void> => {
  const handle = page.getByTestId(`image-multi-drag-${from}`);
  const target = page.getByTestId(`image-multi-tile-${to}`);
  const handleBox = await handle.boundingBox();
  const targetBox = await target.boundingBox();

  if (handleBox === null || targetBox === null) {
    throw new Error("drag boxes missing");
  }

  await page.mouse.move(
    handleBox.x + handleBox.width / 2,
    handleBox.y + handleBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height / 2,
    { steps: 12 },
  );
  await page.mouse.up();

  // dnd-kit keeps the drag operation busy until the drop animation finishes
  // (`DragOverlay` defaults to a 250ms ease, see its `dropAnimation` docs), and
  // only then accepts a new keyboard lift: right after `mouse.up()` a Space
  // press on a handle was ignored at 0/100/250ms and worked from 500ms (QC
  // measurement in Chromium). The 500ms is what holds the test; the wait before
  // it is only a readable sync point — ★/✕ are disabled while `dragging`, the
  // handle itself never is, so `enabled` on a tile control means the field
  // finished its drag bookkeeping.
  await expect(page.getByTestId("image-multi-remove-0")).toBeEnabled();
  await page.waitForTimeout(500);
};

/**
 * Keyboard reorder: focus the handle, Space to lift, arrow to move, Space to
 * drop — the KeyboardSensor path that keeps the grid usable without a pointer.
 */
const keyboardMoveRight = async (page: Page, from: number): Promise<void> => {
  await page.getByTestId(`image-multi-drag-${from}`).focus();
  await page.keyboard.press(" ");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press(" ");
};

const expectDeleteBlocked = async (page: Page): Promise<void> => {
  await page.getByTestId("image-picker-tile-delete-0").click();
  await expect(page.getByTestId("image-delete-dialog")).toBeVisible();
  await page.getByTestId("image-delete-confirm").click();
  await expect(page.getByTestId("image-delete-in-use")).toBeVisible();
  await expect(page.getByTestId("image-delete-in-use")).toContainText(
    "Bộ sưu tập Thu Đông",
  );
  await page.getByTestId("image-delete-cancel").click();
  await expect(page.getByTestId("image-delete-dialog")).toHaveCount(0);
};

test("collection cover: pick existing, remove, block delete with 409", async ({
  page,
}) => {
  await stubMedia(page);
  await signIn(page);

  await page.goto(`/admin/collections/${MANUAL_COLLECTION}`);
  await waitForHydration(page);
  const field = page.getByTestId("collection-image");
  const trigger = field.getByTestId("image-select-trigger");

  await expect(trigger).toBeVisible();

  await openPicker(page, trigger);
  await chooseTile(page);
  await expect(field.locator("img")).toHaveAttribute("src", IMG);

  // Remove only clears the value; undo is local and must restore it.
  await field.getByTestId("image-select-remove").click();
  await expect(field.getByTestId("image-select-undo")).toBeVisible();
  await field.getByTestId("image-select-undo-button").click();
  await expect(field.locator("img")).toHaveAttribute("src", IMG);

  await openPicker(page, trigger);
  await expectDeleteBlocked(page);
});

test("banner desktop/mobile: pick both, remove, block delete with 409", async ({
  page,
}) => {
  await stubMedia(page);
  await signIn(page);

  await page.goto("/admin/campaigns");
  await waitForHydration(page);
  await page.getByRole("tab", { name: "Banner" }).click();
  await page.getByTestId("banner-add").first().click();
  await expect(page.getByTestId("banner-dialog")).toBeVisible();

  const desktop = page.locator("#banner-desktop");
  const mobile = page.locator("#banner-mobile");

  await openPicker(page, desktop);
  await chooseTile(page);
  await expect(desktop.locator("img")).toHaveAttribute("src", IMG);

  await openPicker(page, mobile);
  await chooseTile(page);
  await expect(mobile.locator("img")).toHaveAttribute("src", IMG);

  await page
    .locator("#banner-mobile")
    .locator("xpath=..")
    .getByTestId("image-select-remove")
    .click();
  await expect(
    page
      .locator("#banner-mobile")
      .locator("xpath=..")
      .getByTestId("image-select-undo"),
  ).toBeVisible();

  await openPicker(page, desktop);
  await expectDeleteBlocked(page);
});

test("collection upload: live FileList queues and applies the image", async ({
  page,
}) => {
  await stubMedia(page);
  await signIn(page);

  await page.goto(`/admin/collections/${MANUAL_COLLECTION}`);
  await waitForHydration(page);
  const field = page.getByTestId("collection-image");

  await openPicker(page, field.getByTestId("image-select-trigger"));
  await upload(page);
  await expect(field.locator("img")).toHaveAttribute("src", UPLOADED);
});

test("banner upload: live FileList queues and applies the image", async ({
  page,
}) => {
  await stubMedia(page);
  await signIn(page);

  await page.goto("/admin/campaigns");
  await waitForHydration(page);
  await page.getByRole("tab", { name: "Banner" }).click();
  await page.getByTestId("banner-add").first().click();
  await expect(page.getByTestId("banner-dialog")).toBeVisible();

  const desktop = page.locator("#banner-desktop");
  await openPicker(page, desktop);
  await upload(page);
  await expect(desktop.locator("img")).toHaveAttribute("src", UPLOADED);
});

test("product gallery: pick two, move-to-front, remove + undo, positions on save", async ({
  page,
}) => {
  await stubMedia(page);
  await signIn(page);

  const productId =
    process.env.E2E_PRODUCT ?? "50000000-0000-4000-a000-000000000501";

  // The test saves two images onto this fixture product, so a second run on the
  // same scratch DB has to start from an empty gallery. Reset through the real
  // RPC (same session cookie) instead of relying on a fresh database.
  const reset = await page.request.post(`${BASE_URL}/api/rpc/products/update`, {
    data: { json: { id: productId, media: [] } },
  });

  expect(reset.ok()).toBeTruthy();

  await page.goto(`/admin/products/${productId}`);
  await waitForHydration(page);

  const field = page.getByTestId("image-multi-select");
  await expect(field).toBeVisible();

  // First image from the library.
  await field.getByTestId("image-multi-add").click();
  await expect(picker(page)).toBeVisible();
  await page.getByTestId("image-picker-tile-0").click();
  await page.getByTestId("image-picker-confirm").click();
  await expect(picker(page)).toHaveCount(0);
  await expect(field.getByTestId("image-multi-tile-0")).toBeVisible();

  // Second image through the upload tab (live FileList path).
  await field.getByTestId("image-multi-add").click();
  await upload(page);
  await expect(field.getByTestId("image-multi-tile-1")).toBeVisible();

  const firstUrl = await field
    .getByTestId("image-multi-tile-0")
    .locator("img")
    .getAttribute("src");
  const secondUrl = await field
    .getByTestId("image-multi-tile-1")
    .locator("img")
    .getAttribute("src");

  expect(firstUrl).toBe(IMG);
  expect(secondUrl).toBe(UPLOADED);

  // Primary is index 0: starring the second image moves it to the front.
  await field.getByTestId("image-multi-primary-1").click();
  await expect(
    field.getByTestId("image-multi-tile-0").locator("img"),
  ).toHaveAttribute("src", secondUrl ?? "");

  // Drag handle path: drag the primary onto the second slot — the array order
  // follows the drop and index 0 is primary again with no extra state.
  await dragTile(page, 0, 1);
  await expect(
    field.getByTestId("image-multi-tile-0").locator("img"),
  ).toHaveAttribute("src", firstUrl ?? "");

  // Keyboard path: Space lifts from the handle, ArrowRight moves, Space drops.
  await keyboardMoveRight(page, 0);
  await expect(
    field.getByTestId("image-multi-tile-0").locator("img"),
  ).toHaveAttribute("src", secondUrl ?? "");

  // Remove + undo must restore the exact order, not append to the end.
  await field.getByTestId("image-multi-remove-1").click();
  await expect(field.getByTestId("image-multi-tile-1")).toHaveCount(0);
  await field.getByTestId("image-multi-undo-button").click();
  await expect(
    field.getByTestId("image-multi-tile-1").locator("img"),
  ).toHaveAttribute("src", firstUrl ?? "");

  // Save and assert the position column the server would receive.
  let payload: unknown = null;

  await page.route("**/api/rpc/products/update**", async (route) => {
    payload = route.request().postDataJSON();
    await route.continue();
  });

  await page.getByTestId("editor-save").click();
  await expect.poll(() => payload).not.toBeNull();

  const body = payload as {
    json?: { media?: { url: string; position: number }[] };
    media?: { url: string; position: number }[];
  };
  const media = body.json?.media ?? body.media ?? [];

  expect(media.map((entry) => [entry.url, entry.position])).toEqual([
    [secondUrl, 0],
    [firstUrl, 1],
  ]);
});
