import { createProcedureClient } from "@orpc/server";
import { describe, expect, it } from "vitest";

import {
  collectMediaReferences,
  describeMediaUsage,
} from "@/orpc/media-references.ts";
import type {
  MediaReference,
  MediaReferenceQueries,
} from "@/orpc/media-references.ts";
import {
  buildMediaUrl,
  canAccessMediaScope,
  canWriteAnyMedia,
  compareMediaObjectsNewestFirst,
  folderForMediaScope,
  mediaBaseUrl,
  mediaObjectName,
  mediaScopeForFolder,
  parseMediaKeyFromUrl,
} from "@/orpc/media-storage.ts";
import type { MediaScope } from "@/orpc/media-storage.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  buildMediaInUseError,
  deleteMediaObject,
  listMediaObjects,
} from "@/orpc/router/media.ts";
import {
  DeleteMediaObjectInputSchema,
  ListMediaObjectsInputSchema,
} from "@/orpc/schema/media.ts";

const STORAGE = {
  endpoint: "https://s3.example.com/",
  bucket: "filixer-media",
  region: "ap-southeast-1",
} as const;

const PRODUCT_KEY =
  "products/42000000-0000-4000-a000-000000000001/11111111-1111-4111-8111-111111111111-photo.webp";
const PRODUCT_URL = `https://s3.example.com/filixer-media/${PRODUCT_KEY}`;

const mockUser: AuthenticatedUser = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "staff@example.com",
  name: "Staff Member",
};

const mockStore = {
  id: "10000000-0000-0000-0000-000000000001",
  name: "Filixer Store",
  currency: "VND",
  locale: "vi-VN",
  timezone: "Asia/Ho_Chi_Minh",
  contactEmail: "admin@example.com",
  weightUnit: "kg",
  dimensionUnit: "cm",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

const createMockStaff = (role: StaffRole) => ({
  id: "20000000-0000-0000-0000-000000000001",
  userId: mockUser.id,
  storeId: mockStore.id,
  role,
  status: "active" as const,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
});

const createClient = <
  TProcedure extends Parameters<typeof createProcedureClient>[0],
>(
  procedure: TProcedure,
  role: StaffRole,
) =>
  createProcedureClient(procedure, {
    context: () => ({
      user: mockUser,
      staff: createMockStaff(role),
      store: mockStore,
    }),
  });

describe("parseMediaKeyFromUrl", () => {
  it("strips the configured path-style endpoint and bucket", () => {
    expect(parseMediaKeyFromUrl(PRODUCT_URL, STORAGE)).toEqual({
      ok: true,
      key: PRODUCT_KEY,
      scope: "product",
    });
  });

  it("accepts the AWS path-style base when no custom endpoint is set", () => {
    const awsConfig = { bucket: "filixer-media", region: "eu-west-1" };
    const url = `https://s3.eu-west-1.amazonaws.com/filixer-media/${PRODUCT_KEY}`;

    expect(parseMediaKeyFromUrl(url, awsConfig)).toEqual({
      ok: true,
      key: PRODUCT_KEY,
      scope: "product",
    });
  });

  it("accepts the virtual-host base", () => {
    const url = `https://filixer-media.s3.ap-southeast-1.amazonaws.com/${PRODUCT_KEY}`;

    expect(parseMediaKeyFromUrl(url, STORAGE)).toEqual({
      ok: true,
      key: PRODUCT_KEY,
      scope: "product",
    });
  });

  it("ignores query strings and fragments", () => {
    const url = `${PRODUCT_URL}?v=2#preview`;

    expect(parseMediaKeyFromUrl(url, STORAGE)).toMatchObject({
      ok: true,
      key: PRODUCT_KEY,
    });
  });

  it.each([
    "https://s3.example.com/other-bucket/products/x.webp",
    "https://evil.example.com/filixer-media/products/x.webp",
    "https://s3.example.com/filixer-media",
  ])("rejects a URL outside the configured bucket: %s", (url) => {
    expect(parseMediaKeyFromUrl(url, STORAGE)).toEqual({
      ok: false,
      reason: "outside_bucket",
    });
  });

  it("rejects a key outside the media folders", () => {
    const url = "https://s3.example.com/filixer-media/videos/clip.mp4";

    expect(parseMediaKeyFromUrl(url, STORAGE)).toEqual({
      ok: false,
      reason: "unsupported_prefix",
    });
  });

  it("rejects a folder marker instead of treating it as an object", () => {
    const url =
      "https://s3.example.com/filixer-media/products/42000000-0000-4000-a000-000000000001/";

    expect(parseMediaKeyFromUrl(url, STORAGE).ok).toBe(false);
  });

  it("rejects encoded path traversal", () => {
    const url =
      "https://s3.example.com/filixer-media/products/%2E%2E%2Fsecret.webp";

    expect(parseMediaKeyFromUrl(url, STORAGE)).toEqual({
      ok: false,
      reason: "unsupported_prefix",
    });
  });

  it.each([
    "",
    "not a url",
    "ftp://s3.example.com/filixer-media/products/x.webp",
  ])("rejects a non-http(s) or unparsable URL: %s", (raw) => {
    expect(parseMediaKeyFromUrl(raw, STORAGE)).toEqual({
      ok: false,
      reason: "invalid_url",
    });
  });

  it("rejects everything when no bucket is configured", () => {
    expect(parseMediaKeyFromUrl(PRODUCT_URL, {})).toEqual({
      ok: false,
      reason: "outside_bucket",
    });
  });
});

describe("media URL helpers", () => {
  it("builds the canonical presigned-post URL and round-trips the key", () => {
    expect(buildMediaUrl(PRODUCT_KEY, STORAGE)).toBe(PRODUCT_URL);
    expect(parseMediaKeyFromUrl(PRODUCT_URL, STORAGE)).toMatchObject({
      ok: true,
      key: PRODUCT_KEY,
    });
  });

  it("never guesses a base without a bucket", () => {
    expect(mediaBaseUrl({ endpoint: "https://s3.example.com" })).toBeNull();
    expect(buildMediaUrl(PRODUCT_KEY, {})).toBeNull();
  });

  it("maps scopes to folders in both directions", () => {
    expect(folderForMediaScope("product")).toBe("products");
    expect(folderForMediaScope("collection")).toBe("collections");
    expect(folderForMediaScope("banner")).toBe("banners");
    expect(mediaScopeForFolder("products")).toBe("product");
    expect(mediaScopeForFolder("collections")).toBe("collection");
    expect(mediaScopeForFolder("banners")).toBe("banner");
    expect(mediaScopeForFolder("videos")).toBeNull();
  });

  it("takes the display name from the last key segment", () => {
    expect(mediaObjectName(PRODUCT_KEY)).toBe(
      "11111111-1111-4111-8111-111111111111-photo.webp",
    );
    expect(mediaObjectName("orphan.webp")).toBe("orphan.webp");
  });

  it("sorts newest first and keeps unknown dates last", () => {
    const items = [
      { key: "a", lastModified: null },
      { key: "b", lastModified: "2026-01-01T00:00:00.000Z" },
      { key: "c", lastModified: "2026-03-01T00:00:00.000Z" },
    ];

    expect(
      items.sort(compareMediaObjectsNewestFirst).map((item) => item.key),
    ).toEqual(["c", "b", "a"]);
  });
});

describe("media scope RBAC", () => {
  const expected: Record<StaffRole, Record<MediaScope, boolean>> = {
    owner: { product: true, collection: true, banner: true },
    manager: { product: true, collection: true, banner: true },
    fulfillment: { product: false, collection: false, banner: false },
    marketing: { product: false, collection: false, banner: true },
  };

  it.each(
    Object.entries(expected) as Array<[StaffRole, Record<MediaScope, boolean>]>,
  )("matches the upload rule for %s", (role, allowed) => {
    expect(canAccessMediaScope(role, "product")).toBe(allowed.product);
    expect(canAccessMediaScope(role, "collection")).toBe(allowed.collection);
    expect(canAccessMediaScope(role, "banner")).toBe(allowed.banner);
    expect(canWriteAnyMedia(role)).toBe(
      allowed.product || allowed.collection || allowed.banner,
    );
  });
});

describe("collectMediaReferences", () => {
  const productRef: MediaReference = {
    type: "product",
    table: "product_media",
    field: "url",
    id: "42000000-0000-4000-a000-000000000001",
    label: "Áo thun cotton",
  };

  const collectionRef: MediaReference = {
    type: "collection",
    table: "collections",
    field: "image_url",
    id: "43000000-0000-4000-a000-000000000001",
    label: "Hàng mới",
  };

  const bannerRefs: MediaReference[] = [
    {
      type: "banner",
      table: "campaign_banners",
      field: "desktop_image_url",
      id: "44000000-0000-4000-a000-000000000001",
      label: "Tết 2027",
    },
    {
      type: "banner",
      table: "campaign_banners",
      field: "mobile_image_url",
      id: "44000000-0000-4000-a000-000000000001",
      label: "Tết 2027",
    },
  ];

  const buildQueries = (
    overrides: Partial<MediaReferenceQueries> = {},
    seen: string[] = [],
  ): MediaReferenceQueries => ({
    productMedia: async (url) => {
      seen.push(`product_media:${url}`);
      return overrides.productMedia ? overrides.productMedia(url) : [];
    },
    collections: async (url) => {
      seen.push(`collections:${url}`);
      return overrides.collections ? overrides.collections(url) : [];
    },
    banners: async (url) => {
      seen.push(`campaign_banners:${url}`);
      return overrides.banners ? overrides.banners(url) : [];
    },
  });

  it("checks all four columns and returns every usage", async () => {
    const seen: string[] = [];
    const references = await collectMediaReferences(
      PRODUCT_URL,
      buildQueries(
        {
          productMedia: async () => [productRef],
          collections: async () => [collectionRef],
          banners: async () => bannerRefs,
        },
        seen,
      ),
    );

    expect(references).toEqual([productRef, collectionRef, ...bannerRefs]);
    expect(seen).toEqual([
      `product_media:${PRODUCT_URL}`,
      `collections:${PRODUCT_URL}`,
      `campaign_banners:${PRODUCT_URL}`,
    ]);
  });

  it("returns an empty list when nothing points at the image", async () => {
    expect(await collectMediaReferences(PRODUCT_URL, buildQueries())).toEqual(
      [],
    );
  });

  it("deduplicates the same record and column", async () => {
    const references = await collectMediaReferences(
      PRODUCT_URL,
      buildQueries({ productMedia: async () => [productRef, productRef] }),
    );

    expect(references).toEqual([productRef]);
  });

  it("keeps the desktop and mobile usage of one banner separate", async () => {
    const references = await collectMediaReferences(
      PRODUCT_URL,
      buildQueries({ banners: async () => bannerRefs }),
    );

    expect(references.map((reference) => reference.field)).toEqual([
      "desktop_image_url",
      "mobile_image_url",
    ]);
  });
});

describe("403 and 409 wire contract", () => {
  it("builds MEDIA_IN_USE with HTTP 409 and the full usage list", () => {
    const usage: MediaReference[] = [
      {
        type: "product",
        table: "product_media",
        field: "url",
        id: "42000000-0000-4000-a000-000000000001",
        label: "Áo thun cotton",
      },
      {
        type: "collection",
        table: "collections",
        field: "image_url",
        id: "43000000-0000-4000-a000-000000000001",
        label: "Hàng mới",
      },
    ];

    const error = buildMediaInUseError(usage);

    expect(error.code).toBe("MEDIA_IN_USE");
    expect(error.status).toBe(409);
    expect(error.data).toEqual({ usage });
    expect(error.message).toContain('product "Áo thun cotton" (url)');
  });

  it("caps the message but never the data", () => {
    const usage: MediaReference[] = Array.from({ length: 5 }, (_, index) => ({
      type: "product" as const,
      table: "product_media" as const,
      field: "url",
      id: `42000000-0000-4000-a000-00000000000${index}`,
      label: `Sản phẩm ${index}`,
    }));

    expect(describeMediaUsage(usage)).toContain("and 2 more");
    expect(buildMediaInUseError(usage).data.usage).toHaveLength(5);
  });
});

describe("media schemas", () => {
  it("defaults listObjects to product / 60 / no cursor", () => {
    expect(ListMediaObjectsInputSchema.parse({})).toEqual({
      scope: "product",
      limit: 60,
    });
  });

  it("caps the page size at 200 and rejects empty pages", () => {
    expect(ListMediaObjectsInputSchema.safeParse({ limit: 201 }).success).toBe(
      false,
    );
    expect(ListMediaObjectsInputSchema.safeParse({ limit: 0 }).success).toBe(
      false,
    );
    expect(ListMediaObjectsInputSchema.safeParse({ limit: 200 }).success).toBe(
      true,
    );
  });

  it("rejects an oversized continuation token", () => {
    expect(
      ListMediaObjectsInputSchema.safeParse({ cursor: "x".repeat(2049) })
        .success,
    ).toBe(false);
  });

  it("requires an absolute URL for delete", () => {
    expect(
      DeleteMediaObjectInputSchema.safeParse({ url: PRODUCT_URL }).success,
    ).toBe(true);
    expect(
      DeleteMediaObjectInputSchema.safeParse({ url: "products/x.webp" })
        .success,
    ).toBe(false);
  });
});

describe("media library procedures (offline behaviour)", () => {
  it("forbids fulfillment from listing anything", async () => {
    const client = createClient(listMediaObjects, "fulfillment");

    await expect(client({ scope: "product" })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining("view-only access to catalog"),
    });
  });

  it("forbids marketing from listing catalog images", async () => {
    const client = createClient(listMediaObjects, "marketing");

    await expect(client({ scope: "collection" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("lets marketing reach the banner library, then fails on missing storage", async () => {
    const client = createClient(listMediaObjects, "marketing");

    await expect(client({ scope: "banner" })).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: expect.stringContaining("Object storage is not configured"),
    });
  });

  it("reports missing storage to an owner instead of an empty page", async () => {
    const client = createClient(listMediaObjects, "owner");

    await expect(client({ scope: "product" })).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: expect.stringContaining("Object storage is not configured"),
    });
  });

  it("forbids fulfillment before touching storage or the database", async () => {
    const client = createClient(deleteMediaObject, "fulfillment");

    await expect(client({ url: PRODUCT_URL })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining("not authorized to modify media"),
    });
  });

  it("maps a malformed delete URL to BAD_REQUEST at the schema boundary", async () => {
    const client = createClient(deleteMediaObject, "owner");

    await expect(client({ url: "not a url" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });
});
