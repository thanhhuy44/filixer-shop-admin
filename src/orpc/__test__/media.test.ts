import { createProcedureClient, ORPCError } from "@orpc/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  buildMediaInUseError,
  deleteParsedMediaObject,
  planMediaDelete,
  resolveReferenceUrls,
} from "@/orpc/media-delete.ts";
import {
  collectMediaReferences,
  describeMediaUsage,
} from "@/orpc/media-references.ts";
import type {
  MediaReference,
  MediaReferenceLookup,
  MediaReferenceQueries,
} from "@/orpc/media-references.ts";
import {
  buildMediaUrl,
  canAccessMediaScope,
  canWriteAnyMedia,
  compareMediaObjectsNewestFirst,
  folderForMediaScope,
  isStrictMediaKey,
  mediaBaseUrl,
  mediaKeyFromStoredUrl,
  mediaObjectName,
  mediaScopeForFolder,
  parseMediaKeyFromUrl,
} from "@/orpc/media-storage.ts";
import type { MediaScope } from "@/orpc/media-storage.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  buildUploadPolicy,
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

  it("derives the key even when the URL carries query/fragment (delete must canonicalise it)", () => {
    // Parsing stays permissive on purpose; the delete flow is what has to
    // compare this key's canonical URL with the raw URL before allowing S3
    // (QC blocker #185 — see the canonical-reference tests below).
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
      reason: "invalid_key_shape",
    });
  });

  it.each([
    // absolute key
    "https://s3.example.com/filixer-media//products/42000000-0000-4000-a000-000000000001/11111111-1111-4111-8111-111111111111-x.webp",
    // empty segment
    "https://s3.example.com/filixer-media/products//11111111-1111-4111-8111-111111111111-x.webp",
    // backslash in the key
    "https://s3.example.com/filixer-media/products/42000000-0000-4000-a000-000000000001/11111111-1111-4111-8111-111111111111-x%5Cy.webp",
    // entity segment is not a uuid and not `general`
    "https://s3.example.com/filixer-media/products/some-product/11111111-1111-4111-8111-111111111111-x.webp",
    // filename without the uuid prefix
    "https://s3.example.com/filixer-media/products/42000000-0000-4000-a000-000000000001/photo.webp",
    // extra segment
    "https://s3.example.com/filixer-media/products/42000000-0000-4000-a000-000000000001/nested/11111111-1111-4111-8111-111111111111-x.webp",
  ])("rejects a key outside the exact upload shape: %s", (url) => {
    expect(parseMediaKeyFromUrl(url, STORAGE)).toEqual({
      ok: false,
      reason: "invalid_key_shape",
    });
  });

  it("accepts both entity targets the uploader can produce", () => {
    const generalKey =
      "banners/general/11111111-1111-4111-8111-111111111111-hero.webp";
    const entityKey =
      "collections/42000000-0000-4000-a000-000000000001/11111111-1111-4111-8111-111111111111-cover.webp";

    expect(isStrictMediaKey(generalKey)).toBe(true);
    expect(isStrictMediaKey(entityKey)).toBe(true);
    expect(
      parseMediaKeyFromUrl(
        `https://s3.example.com/filixer-media/${generalKey}`,
        STORAGE,
      ),
    ).toEqual({ ok: true, key: generalKey, scope: "banner" });
    expect(
      parseMediaKeyFromUrl(
        `https://s3.example.com/filixer-media/${entityKey}`,
        STORAGE,
      ),
    ).toEqual({ ok: true, key: entityKey, scope: "collection" });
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
    productMedia: async (lookup) => {
      seen.push(`product_media:${lookup.urls[0]}`);
      return overrides.productMedia ? overrides.productMedia(lookup) : [];
    },
    collections: async (lookup) => {
      seen.push(`collections:${lookup.urls[0]}`);
      return overrides.collections ? overrides.collections(lookup) : [];
    },
    banners: async (lookup) => {
      seen.push(`campaign_banners:${lookup.urls[0]}`);
      return overrides.banners ? overrides.banners(lookup) : [];
    },
  });

  it("checks all four columns and returns every usage", async () => {
    const seen: string[] = [];
    const references = await collectMediaReferences(
      { urls: [PRODUCT_URL], key: PRODUCT_KEY },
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
    expect(
      await collectMediaReferences(
        { urls: [PRODUCT_URL], key: PRODUCT_KEY },
        buildQueries(),
      ),
    ).toEqual([]);
  });

  it("deduplicates the same record and column", async () => {
    const references = await collectMediaReferences(
      { urls: [PRODUCT_URL], key: PRODUCT_KEY },
      buildQueries({ productMedia: async () => [productRef, productRef] }),
    );

    expect(references).toEqual([productRef]);
  });

  it("keeps the desktop and mobile usage of one banner separate", async () => {
    const references = await collectMediaReferences(
      { urls: [PRODUCT_URL], key: PRODUCT_KEY },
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

  it("ignores a client-supplied prefix: the server builds it from scope", () => {
    const parsed = ListMediaObjectsInputSchema.parse({
      scope: "banner",
      prefix: "products/",
    });

    expect(parsed).not.toHaveProperty("prefix");
    expect(parsed.scope).toBe("banner");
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

const BANNER_KEY =
  "banners/general/22222222-2222-4222-8222-222222222222-hero.webp";
const BANNER_URL = `https://s3.example.com/filixer-media/${BANNER_KEY}`;

const NO_REFERENCES: MediaReferenceQueries = {
  productMedia: async () => [],
  collections: async () => [],
  banners: async () => [],
};

const queriesWith = (
  overrides: Partial<MediaReferenceQueries>,
): MediaReferenceQueries => ({
  productMedia: overrides.productMedia ?? (async () => []),
  collections: overrides.collections ?? (async () => []),
  banners: overrides.banners ?? (async () => []),
});

const referencedBy = (reference: MediaReference): MediaReferenceQueries =>
  queriesWith({ productMedia: async () => [reference] });

/** Simulates a DB row that stores exactly `storedUrl`, nothing else. */
const referencedByStoredUrl = (
  storedUrl: string,
  reference: MediaReference,
): MediaReferenceQueries =>
  queriesWith({
    productMedia: async (lookup) =>
      lookup.urls.includes(storedUrl) ? [reference] : [],
  });

describe("strict key shape derived from the uploader", () => {
  it("accepts every key buildUploadPolicy can produce", () => {
    const entityId = "42000000-0000-4000-a000-000000000001";

    for (const scope of ["product", "collection", "banner"] as const) {
      const policy = buildUploadPolicy({
        filename: "Ảnh bìa.webp",
        contentType: "image/webp",
        scope,
        entityId,
      });

      expect(isStrictMediaKey(policy.Key)).toBe(true);
      expect(
        parseMediaKeyFromUrl(
          `https://s3.example.com/filixer-media/${policy.Key}`,
          STORAGE,
        ),
      ).toEqual({ ok: true, key: policy.Key, scope });
    }
  });
});

describe("planMediaDelete", () => {
  it("lets owner and manager delete a catalog image", async () => {
    for (const role of ["owner", "manager"] as const) {
      await expect(
        planMediaDelete({
          url: PRODUCT_URL,
          role,
          config: STORAGE,
          queries: NO_REFERENCES,
        }),
      ).resolves.toEqual({ key: PRODUCT_KEY, scope: "product" });
    }
  });

  it("keeps a banner-only role out of products/ and in banners/", async () => {
    await expect(
      planMediaDelete({
        url: PRODUCT_URL,
        role: "marketing",
        config: STORAGE,
        queries: NO_REFERENCES,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      planMediaDelete({
        url: BANNER_URL,
        role: "marketing",
        config: STORAGE,
        queries: NO_REFERENCES,
      }),
    ).resolves.toEqual({ key: BANNER_KEY, scope: "banner" });
  });

  it("forbids fulfillment from every scope", async () => {
    for (const url of [PRODUCT_URL, BANNER_URL]) {
      await expect(
        planMediaDelete({
          url,
          role: "fulfillment",
          config: STORAGE,
          queries: NO_REFERENCES,
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  });

  it("maps a URL outside the bucket to BAD_REQUEST", async () => {
    await expect(
      planMediaDelete({
        url: "https://s3.example.com/other-bucket/products/x.webp",
        role: "owner",
        config: STORAGE,
        queries: NO_REFERENCES,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("maps a key outside the exact upload shape to FORBIDDEN", async () => {
    await expect(
      planMediaDelete({
        url: "https://s3.example.com/filixer-media/products/some-id/photo.webp",
        role: "owner",
        config: STORAGE,
        queries: NO_REFERENCES,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("returns MEDIA_IN_USE when one of the four columns points at it", async () => {
    const reference: MediaReference = {
      type: "product",
      table: "product_media",
      field: "url",
      id: "42000000-0000-4000-a000-000000000001",
      label: "Áo thun cotton",
    };

    await expect(
      planMediaDelete({
        url: PRODUCT_URL,
        role: "owner",
        config: STORAGE,
        queries: referencedBy(reference),
      }),
    ).rejects.toMatchObject({
      code: "MEDIA_IN_USE",
      status: 409,
      data: { usage: [reference] },
    });
  });
});

describe("deleteParsedMediaObject (S3 untouched unless the key parsed)", () => {
  it("passes exactly the parsed key to the deleter", async () => {
    const deleteObject = vi.fn(async () => {});

    await expect(
      deleteParsedMediaObject({
        url: PRODUCT_URL,
        role: "owner",
        config: STORAGE,
        queries: NO_REFERENCES,
        deleteObject,
      }),
    ).resolves.toEqual({ key: PRODUCT_KEY, scope: "product" });

    expect(deleteObject).toHaveBeenCalledTimes(1);
    expect(deleteObject).toHaveBeenCalledWith(PRODUCT_KEY);
  });

  it.each([
    [
      "outside the bucket",
      "https://s3.example.com/other-bucket/products/x.webp",
      "BAD_REQUEST",
    ],
    [
      "absolute key",
      "https://s3.example.com/filixer-media//products/42000000-0000-4000-a000-000000000001/11111111-1111-4111-8111-111111111111-x.webp",
      "FORBIDDEN",
    ],
    [
      "encoded traversal",
      "https://s3.example.com/filixer-media/products/%2E%2E%2Fsecret.webp",
      "FORBIDDEN",
    ],
    [
      "folder outside the three scopes",
      "https://s3.example.com/filixer-media/private/devops-probe.txt",
      "FORBIDDEN",
    ],
    [
      "wrong key shape",
      "https://s3.example.com/filixer-media/products/some-id/photo.webp",
      "FORBIDDEN",
    ],
  ])("never calls S3 for %s", async (_label, url, code) => {
    const deleteObject = vi.fn(async () => {});

    await expect(
      deleteParsedMediaObject({
        url,
        role: "owner",
        config: STORAGE,
        queries: NO_REFERENCES,
        deleteObject,
      }),
    ).rejects.toMatchObject({ code });

    expect(deleteObject).not.toHaveBeenCalled();
  });

  it("never calls S3 when the image is still referenced", async () => {
    const deleteObject = vi.fn(async () => {});

    await expect(
      deleteParsedMediaObject({
        url: PRODUCT_URL,
        role: "owner",
        config: STORAGE,
        queries: referencedBy({
          type: "product",
          table: "product_media",
          field: "url",
          id: "42000000-0000-4000-a000-000000000001",
          label: "Áo thun cotton",
        }),
        deleteObject,
      }),
    ).rejects.toMatchObject({ code: "MEDIA_IN_USE" });

    expect(deleteObject).not.toHaveBeenCalled();
  });
});

describe("deleteParsedMediaObject canonicalises the reference URL (QC #185)", () => {
  const reference: MediaReference = {
    type: "product",
    table: "product_media",
    field: "url",
    id: "42000000-0000-4000-a000-000000000001",
    label: "Áo thun cotton",
  };

  const variants: Array<[string, string]> = [
    ["query string", `${PRODUCT_URL}?v=2`],
    ["fragment", `${PRODUCT_URL}#x`],
    ["trailing space", `${PRODUCT_URL} `],
    ["uppercase host", PRODUCT_URL.replace("s3.example.com", "S3.EXAMPLE.COM")],
    [
      "percent-encoded filename",
      PRODUCT_URL.replace("photo.webp", "photo%2Ewebp"),
    ],
    [
      "encoded entity segment",
      PRODUCT_URL.replace(
        "42000000-0000-4000-a000-000000000001",
        "42000000-0000-4000-a000-00000000000%31",
      ),
    ],
  ];

  it.each(variants)(
    "blocks %s when the DB holds the canonical URL",
    async (_label, url) => {
      // The variant must still be reachable through the public RPC input.
      expect(DeleteMediaObjectInputSchema.safeParse({ url }).success).toBe(
        true,
      );

      const deleteObject = vi.fn(async () => {});

      await expect(
        deleteParsedMediaObject({
          url,
          role: "owner",
          config: STORAGE,
          queries: referencedByStoredUrl(PRODUCT_URL, reference),
          deleteObject,
        }),
      ).rejects.toMatchObject({
        code: "MEDIA_IN_USE",
        status: 409,
        data: { usage: [reference] },
      });

      expect(deleteObject).not.toHaveBeenCalled();
    },
  );

  it("blocks when the DB holds the non-canonical spelling the client sent", async () => {
    const legacyUrl = `${PRODUCT_URL}?v=2`;
    const deleteObject = vi.fn(async () => {});

    await expect(
      deleteParsedMediaObject({
        url: legacyUrl,
        role: "owner",
        config: STORAGE,
        queries: referencedByStoredUrl(legacyUrl, reference),
        deleteObject,
      }),
    ).rejects.toMatchObject({ code: "MEDIA_IN_USE" });

    expect(deleteObject).not.toHaveBeenCalled();
  });

  it("blocks when the DB stores the same key under a different base (CDN)", async () => {
    const cdnUrl = `https://cdn.example.com/assets/${PRODUCT_KEY}`;
    const deleteObject = vi.fn(async () => {});

    await expect(
      deleteParsedMediaObject({
        url: PRODUCT_URL,
        role: "owner",
        config: STORAGE,
        queries: queriesWith({
          productMedia: async (lookup) =>
            mediaKeyFromStoredUrl(cdnUrl) === lookup.key ? [reference] : [],
        }),
        deleteObject,
      }),
    ).rejects.toMatchObject({ code: "MEDIA_IN_USE" });

    expect(deleteObject).not.toHaveBeenCalled();
  });

  it("still deletes when neither spelling is referenced", async () => {
    const deleteObject = vi.fn(async () => {});

    await expect(
      deleteParsedMediaObject({
        url: `${PRODUCT_URL}?v=2`,
        role: "owner",
        config: STORAGE,
        queries: NO_REFERENCES,
        deleteObject,
      }),
    ).resolves.toEqual({ key: PRODUCT_KEY, scope: "product" });

    expect(deleteObject).toHaveBeenCalledWith(PRODUCT_KEY);
  });
});

describe("mediaKeyFromStoredUrl (legacy / CDN base)", () => {
  it.each([
    ["CDN base", `https://cdn.example.com/assets/${PRODUCT_KEY}`],
    [
      "legacy endpoint with query + fragment",
      `https://old-s3.example.net/filixer-media/${PRODUCT_KEY}?v=2#x`,
    ],
    ["proxy prefix", `https://proxy.example.com/bucket/media/${PRODUCT_KEY}`],
    [
      "percent-encoded filename",
      `https://cdn.example.com/${PRODUCT_KEY.replace("photo.webp", "photo%2Ewebp")}`,
    ],
    ["a bare key without scheme", PRODUCT_KEY],
    ["a rooted path", `/${PRODUCT_KEY}`],
    ["a bare key with query noise", `${PRODUCT_KEY}?v=2`],
  ])("extracts the key from %s", (_label, url) => {
    expect(mediaKeyFromStoredUrl(url)).toBe(PRODUCT_KEY);
  });

  it.each([
    [
      "a folder outside the three scopes",
      "https://cdn.example.com/private/x.webp",
    ],
    [
      "a path that is not the exact upload shape",
      "https://cdn.example.com/products/some-id/photo.webp",
    ],
    ["a non-URL", "not a url"],
    ["a non-http scheme", "ftp://cdn.example.com/products/x.webp"],
  ])("returns null for %s", (_label, url) => {
    expect(mediaKeyFromStoredUrl(url)).toBeNull();
  });
});

describe("collectMediaReferences lookup", () => {
  it("passes both URL spellings and the parsed key to every query", async () => {
    const lookups: MediaReferenceLookup[] = [];
    const capture = async (
      lookup: MediaReferenceLookup,
    ): Promise<MediaReference[]> => {
      lookups.push(lookup);
      return [];
    };
    const lookup: MediaReferenceLookup = {
      urls: [PRODUCT_URL, `${PRODUCT_URL}?v=2`],
      key: PRODUCT_KEY,
    };

    await collectMediaReferences(lookup, {
      productMedia: capture,
      collections: capture,
      banners: capture,
    });

    expect(lookups).toHaveLength(3);
    for (const seen of lookups) expect(seen).toEqual(lookup);
  });
});

describe("resolveReferenceUrls", () => {
  it("returns canonical plus the raw spelling the client sent", () => {
    const raw = `${PRODUCT_URL}?v=2`;

    expect(resolveReferenceUrls(raw, PRODUCT_KEY, STORAGE)).toEqual({
      canonicalUrl: PRODUCT_URL,
      urls: [PRODUCT_URL, raw],
    });
  });

  it("does not duplicate an already canonical URL", () => {
    expect(resolveReferenceUrls(PRODUCT_URL, PRODUCT_KEY, STORAGE)).toEqual({
      canonicalUrl: PRODUCT_URL,
      urls: [PRODUCT_URL],
    });
  });

  it("throws instead of falling back to raw-only when the base cannot be rebuilt", () => {
    let thrown: unknown;

    try {
      resolveReferenceUrls(PRODUCT_URL, PRODUCT_KEY, {});
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ORPCError);
    expect(thrown).toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: expect.stringContaining("Object storage is not configured"),
    });
  });
});

describe("S3 delete call-site guard", () => {
  it("constructs DeleteObjectCommand once, from the parsed key", () => {
    const source = readFileSync(
      join(process.cwd(), "src", "orpc", "router", "media.ts"),
      "utf-8",
    );

    expect(source.match(/new DeleteObjectCommand\(/g) ?? []).toHaveLength(1);
    expect(source).toMatch(
      /deleteObject: async \(parsedKey\) => \{[\s\S]*?new DeleteObjectCommand\(\{ Bucket: bucket, Key: parsedKey \}\)/,
    );
    // Parsing lives in media-delete.ts; the router must not call it directly
    // (the doc comment may name it, a call would be the bypass).
    expect(source).not.toMatch(/parseMediaKeyFromUrl\s*\(/);
  });
});
