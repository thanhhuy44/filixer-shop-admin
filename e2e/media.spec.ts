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
const UPLOADED = `${BASE_URL}/__qc_img/9a9a9a9a-2222-4333-8444-555566667777-uploaded.png`;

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
        ],
        nextCursor: null,
      }),
    }),
  );

  await page.route("**/api/rpc/media/generate*PresignedUrl**", (route) => {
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
        key: `collections/general/${UUID}-uploaded.png`,
        fileUrl: UPLOADED,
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
  await page.getByTestId("image-picker-tab-upload").click();
  await page.getByTestId("image-upload-input").setInputFiles({
    name: "qc-cover.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  // The upload tab is replaced by the library tab as soon as the upload lands,
  // so the row itself is not observable reliably. The uploaded object appearing
  // in the grid + confirm becoming enabled is the same signal — and it stays
  // disabled when the live FileList bug drops the file.
  await expect(page.locator(`img[src="${UPLOADED}"]`)).toBeVisible({
    timeout: 30_000,
  });
  const confirm = page.getByTestId("image-picker-confirm");
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(picker(page)).toHaveCount(0);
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
  await page.getByRole("tab", { name: "Banner" }).click();
  await page.getByTestId("banner-add").first().click();
  await expect(page.getByTestId("banner-dialog")).toBeVisible();

  const desktop = page.locator("#banner-desktop");
  await openPicker(page, desktop);
  await upload(page);
  await expect(desktop.locator("img")).toHaveAttribute("src", UPLOADED);
});
