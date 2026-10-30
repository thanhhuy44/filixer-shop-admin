import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { StaffMeOutput } from "../src/orpc/schema";
import type {
  CollectionDetail,
  CollectionListItem,
  PreviewCollectionRuleOutput,
} from "../src/orpc/schema/collection";
import type { ListProductsOutput } from "../src/orpc/schema/product";

/**
 * Phase 3 review shots — REAL UI + FIXTURE DATA, opt-in only.
 *
 * Why this exists: `DATABASE_URL` points at a Coolify-internal Docker host
 * (`vpzv5qs3suic787uf7tcmgtt`) that does not resolve from the review machine
 * (`getent hosts` -> DNS_FAIL). Every oRPC query therefore fails, so a run
 * without fixtures can only show guard cards or empty states — useless for
 * reviewing table density, the rule builder or the product picker.
 *
 * What is real: the merged head, the components, routing, permission gating and
 * all copy. What is fixture: the JSON returned by the oRPC procedures, injected
 * with `page.route`. Nothing under `src/**` is modified, and production is
 * untouched — this file only runs when `E2E_FIXTURE=1`.
 *
 * Two modes, because the dev staff stub only knows `owner`:
 *
 *   E2E_FIXTURE=1 E2E_STAFF_STUB=owner bunx playwright test e2e/phase-3-shots.spec.ts
 *     -> list with rows, smart editor with preview count, manual editor with
 *        picker, plus one NON-fixture shot of what the list really does today.
 *
 *   E2E_FIXTURE=1 bunx playwright test e2e/phase-3-shots.spec.ts
 *     -> the marketing read-only shot; `staff.me` itself is intercepted, so no
 *        stub is involved and `src/**` stays untouched.
 *
 * Every shot asserts the traffic it depends on actually happened, so a silent
 * fixture miss cannot produce a pretty-but-wrong image.
 */

const FIXTURE_MODE = process.env.E2E_FIXTURE === "1";
const STUB_MODE = process.env.E2E_STAFF_STUB === "owner";

test.skip(!FIXTURE_MODE, "review shots are opt-in: set E2E_FIXTURE=1");

const FIXTURE_DIR = join(
  process.cwd(),
  "e2e",
  "screenshots",
  "phase-3-stubbed",
);
const REAL_DIR = join(process.cwd(), "e2e", "screenshots", "phase-3");

const SMART_ID = "50000000-0000-4000-a000-000000000101";
const MANUAL_ID = "50000000-0000-4000-a000-000000000102";

const staffMe = (
  role: StaffMeOutput["staff"]["role"],
  permissions: string[],
): StaffMeOutput => ({
  user: {
    id: "user-review",
    email: "review@filixer.test",
    name: "Review Staff",
    image: null,
  },
  staff: {
    id: "50000000-0000-4000-a000-000000000201",
    storeId: "50000000-0000-4000-a000-000000000202",
    role,
    status: "active",
  },
  store: {
    id: "50000000-0000-4000-a000-000000000202",
    name: "Filixer Shop",
    currency: "VND",
    locale: "vi",
    timezone: "Asia/Ho_Chi_Minh",
  },
  permissions,
  accessibleModules:
    role === "marketing"
      ? [
          "dashboard",
          "products",
          "collections",
          "customers",
          "discounts",
          "campaigns",
        ]
      : [
          "dashboard",
          "orders",
          "products",
          "collections",
          "inventory",
          "customers",
          "discounts",
          "campaigns",
          "settings",
          "audit_logs",
        ],
});

const listItem = (
  id: string,
  title: string,
  slug: string,
  type: CollectionListItem["type"],
  isPublished: boolean,
  productCount: number,
  updatedAt: string,
): CollectionListItem => ({
  id,
  title,
  slug,
  description: null,
  type,
  rulesMatchPolicy: "all",
  imageUrl: null,
  isPublished,
  productCount,
  createdAt: "2026-10-28T03:00:00.000Z",
  updatedAt,
});

const LIST: CollectionListItem[] = [
  listItem(
    "50000000-0000-4000-a000-000000000101",
    "Hàng mới về",
    "hang-moi-ve",
    "smart",
    true,
    12,
    "2026-10-30T09:12:00.000Z",
  ),
  listItem(
    "50000000-0000-4000-a000-000000000102",
    "Bộ sưu tập Thu Đông",
    "bo-suu-tap-thu-dong",
    "manual",
    true,
    3,
    "2026-10-30T08:41:00.000Z",
  ),
  listItem(
    "50000000-0000-4000-a000-000000000103",
    "Sale cuối mùa",
    "sale-cuoi-mua",
    "smart",
    false,
    8,
    "2026-10-29T15:05:00.000Z",
  ),
  listItem(
    "50000000-0000-4000-a000-000000000104",
    "Quà tặng doanh nghiệp",
    "qua-tang-doanh-nghiep",
    "manual",
    false,
    0,
    "2026-10-29T11:30:00.000Z",
  ),
];

const productRow = (
  index: number,
  title: string,
  sku: string,
  price: number,
) => ({
  id: `50000000-0000-4000-a000-00000000040${index}`,
  title,
  slug: `san-pham-${index}`,
  sku,
  priceMin: price,
  priceMax: price + 50000,
  thumbnailUrl: null,
  position: index,
});

const SMART_DETAIL: CollectionDetail = {
  id: SMART_ID,
  title: "Hàng mới về",
  slug: "hang-moi-ve",
  description: "Sản phẩm mới trong 30 ngày, giá từ 500.000đ.",
  type: "smart",
  rulesMatchPolicy: "all",
  imageUrl: null,
  isPublished: true,
  productCount: 12,
  createdAt: "2026-10-28T03:00:00.000Z",
  updatedAt: "2026-10-30T09:12:00.000Z",
  rules: [
    {
      id: "50000000-0000-4000-a000-000000000401",
      column: "price",
      relation: "greater_than",
      condition: "500000",
    },
  ],
  products: {
    items: [
      productRow(1, "Áo thun Cotton", "AT-001", 550000),
      productRow(2, "Quần Jean Slim", "QJ-002", 720000),
    ],
    total: 12,
    page: 1,
    limit: 50,
    totalPages: 1,
  },
};

const MANUAL_DETAIL: CollectionDetail = {
  ...SMART_DETAIL,
  id: MANUAL_ID,
  title: "Bộ sưu tập Thu Đông",
  slug: "bo-suu-tap-thu-dong",
  description: "Tuyển chọn thủ công cho mùa Thu Đông.",
  type: "manual",
  isPublished: true,
  productCount: 3,
  rules: [],
  products: {
    items: [
      productRow(1, "Áo khoác Gió", "AK-101", 890000),
      productRow(2, "Khăn len Merino", "KL-102", 320000),
      productRow(3, "Mũ Beanie", "MB-103", 180000),
    ],
    total: 3,
    page: 1,
    limit: 50,
    totalPages: 1,
  },
};

const PREVIEW: PreviewCollectionRuleOutput = { count: 12, sampleProducts: [] };

const PICKER: ListProductsOutput = {
  items: [
    {
      id: "50000000-0000-4000-a000-000000000301",
      title: "Áo thun Cotton",
      slug: "ao-thun-cotton",
      sku: "AT-001",
      status: "active",
      inventory: 42,
      priceMin: 550000,
      priceMax: 600000,
      category: "Áo",
      vendor: null,
      productType: null,
      tags: ["cotton"],
      thumbnailUrl: null,
      updatedAt: "2026-10-30T08:00:00.000Z",
      createdAt: "2026-10-28T03:00:00.000Z",
      variantsCount: 2,
    },
  ],
  total: 1,
  page: 1,
  limit: 20,
  totalPages: 1,
};

const rpcBody = (payload: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify({ json: payload }),
});

const procedureOf = (url: string): string => {
  const path = new URL(url).pathname;

  return path.replace(/^\/api\/rpc\//, "");
};

/** Intercept the procedures this test needs; anything else is a real request. */
const routeRpc = async (
  page: Page,
  handlers: Readonly<Record<string, unknown>>,
  hits: string[],
): Promise<void> => {
  await page.route("**/api/rpc/**", async (route) => {
    const url = route.request().url();
    const procedure = procedureOf(url);
    hits.push(procedure);

    if (Object.hasOwn(handlers, procedure)) {
      await route.fulfill(rpcBody(handlers[procedure]));

      return;
    }

    await route.fallback();
  });
};

test.describe("phase 3 review shots (fixture data, real UI)", () => {
  test.skip(!STUB_MODE, "run with E2E_STAFF_STUB=owner for the shell shots");

  test("collections list with rows", async ({ page }) => {
    const hits: string[] = [];
    await routeRpc(
      page,
      {
        "collections/listCollections": {
          items: LIST,
          total: LIST.length,
          page: 1,
          limit: 50,
          totalPages: 1,
        },
      },
      hits,
    );

    await page.goto("/admin/collections");
    await expect(page.getByTestId("collections-table")).toBeVisible();

    const rows = page.locator("[data-testid^='collection-row-']");
    await expect(rows).toHaveCount(LIST.length);
    await expect(page.getByText("Hàng mới về")).toBeVisible();
    await expect(page.getByText("/collections/hang-moi-ve")).toBeVisible();
    expect(
      hits.filter((hit) => hit === "collections/listCollections").length,
    ).toBeGreaterThan(0);

    await mkdir(FIXTURE_DIR, { recursive: true });
    await page.screenshot({
      path: join(FIXTURE_DIR, "collections-list.png"),
      fullPage: true,
    });
  });

  test("smart collection editor with rule and live preview count", async ({
    page,
  }) => {
    const hits: string[] = [];
    await routeRpc(
      page,
      {
        "collections/getCollection": SMART_DETAIL,
        "collections/previewCollectionRule": PREVIEW,
        "products/listProducts": PICKER,
      },
      hits,
    );

    await page.goto(`/admin/collections/${SMART_ID}`);
    await expect(page.getByTestId("collection-editor")).toBeVisible();
    await expect(page.getByTestId("rule-builder")).toBeVisible();
    await expect(page.getByTestId("rule-preview")).toContainText("12");
    await expect(page.getByTestId("collection-title")).toHaveValue(
      "Hàng mới về",
    );

    expect(hits).toContain("collections/getCollection");
    expect(
      hits.filter((hit) => hit === "collections/previewCollectionRule").length,
    ).toBeGreaterThan(0);

    await mkdir(FIXTURE_DIR, { recursive: true });
    await page.screenshot({
      path: join(FIXTURE_DIR, "collection-editor-smart.png"),
      fullPage: true,
    });
  });

  test("manual collection editor with product picker", async ({ page }) => {
    const hits: string[] = [];
    await routeRpc(
      page,
      {
        "collections/getCollection": MANUAL_DETAIL,
        "collections/previewCollectionRule": PREVIEW,
        "products/listProducts": PICKER,
      },
      hits,
    );

    await page.goto(`/admin/collections/${MANUAL_ID}`);
    await expect(page.getByTestId("collection-editor")).toBeVisible();
    // Names, not uuids: `toContainText` reads the rendered text, which is what
    // the reviewer sees (the old bug printed `50000000-…-301` here).
    await expect(page.getByTestId("collection-editor")).toContainText(
      "Áo khoác Gió",
    );
    await expect(page.getByTestId("collection-editor")).toContainText("AK-101");
    await expect(page.getByTestId("collection-editor")).not.toContainText(
      "50000000-0000-4000-a000-000000000301",
    );

    await page.getByTestId("collection-add-products").click();
    await expect(page.getByTestId("product-picker")).toBeVisible();
    await expect(page.getByTestId("product-picker")).toContainText(
      "Áo thun Cotton",
    );

    expect(hits).toContain("collections/getCollection");
    expect(
      hits.filter((hit) => hit === "products/listProducts").length,
    ).toBeGreaterThan(0);

    await mkdir(FIXTURE_DIR, { recursive: true });
    await page.screenshot({
      path: join(FIXTURE_DIR, "collection-editor-manual-picker.png"),
      fullPage: true,
    });
  });

  test("what the list really does today without fixtures (honest error state)", async ({
    page,
  }) => {
    // No routing on purpose: the API answers 401, and this is the state the user
    // would actually meet today. It documents the missing error branch.
    await mkdir(REAL_DIR, { recursive: true });

    await page.goto("/admin/collections");
    await expect(page.getByTestId("backend-error")).toBeVisible();
    await expect(page.getByTestId("collections-empty")).toHaveCount(0);
    await page.screenshot({
      path: join(REAL_DIR, "collections-real-error-state.png"),
      fullPage: true,
    });
  });
});

test.describe("phase 3 review shots (marketing, no stub)", () => {
  test.skip(STUB_MODE, "marketing shots must run without the owner stub");

  test("marketing sees the list read-only", async ({ page }) => {
    const hits: string[] = [];
    await routeRpc(
      page,
      {
        "staff/me": staffMe("marketing", [
          "dashboard:read",
          "products:read",
          "collections:read",
          "customers:read",
          "customers:write",
          "discounts:read",
          "discounts:write",
          "campaigns:read",
          "campaigns:write",
        ]),
        "collections/listCollections": {
          items: LIST,
          total: LIST.length,
          page: 1,
          limit: 50,
          totalPages: 1,
        },
      },
      hits,
    );

    await page.goto("/admin/collections");
    await expect(page.getByTestId("collections-table")).toBeVisible();
    await expect(page.getByTestId("collections-create")).toHaveCount(0);
    await expect(page.getByTestId("collections-read-only")).toBeVisible();
    await expect(
      page.locator("[data-testid^='collection-actions-']"),
    ).toHaveCount(0);
    expect(hits).toContain("staff/me");
    expect(hits).toContain("collections/listCollections");

    await mkdir(FIXTURE_DIR, { recursive: true });
    await page.screenshot({
      path: join(FIXTURE_DIR, "collections-marketing-readonly.png"),
      fullPage: true,
    });
  });
});
