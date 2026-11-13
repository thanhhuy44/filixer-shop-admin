/**
 * Media guard hardening — TASK-15.2a (band 2).
 *
 * The key-based comparison and the `buildMediaUrl` throw already shipped in
 * #192 and are covered by `media.test.ts`; this file pins the gap QC left open:
 *
 *   a stored value that is a **bare key, percent-encoded, without a scheme**
 *   (`products/<id>/<uuid>-photo%2Ewebp`) parses to `null`, so the reference
 *   check never matched it and the 409 guard let the delete through while the
 *   image was still attached to a product.
 *
 * Two layers are tested: the pure key parser (every spelling a legacy row can
 * hold, plus the shapes that must stay unmatched), and the delete planner wired
 * to the real parser via injected queries — proving the S3 call does not happen.
 */
import { describe, expect, it, vi } from "vitest";

import {
  deleteParsedMediaObject,
  planMediaDelete,
} from "@/orpc/media-delete.ts";
import type {
  MediaReference,
  MediaReferenceLookup,
  MediaReferenceQueries,
} from "@/orpc/media-references.ts";
import { mediaKeyFromStoredUrl } from "@/orpc/media-storage.ts";

const STORAGE = {
  endpoint: "https://s3.example.com/",
  bucket: "filixer-media",
  region: "ap-southeast-1",
} as const;

const PRODUCT_ID = "42000000-0000-4000-a000-000000000001";
const FILE_ID = "11111111-1111-4111-8111-111111111111";
const KEY = `products/${PRODUCT_ID}/${FILE_ID}-photo.webp`;
const CANONICAL_URL = `https://s3.example.com/filixer-media/${KEY}`;

/** The exact value QC reported: bare, percent-encoded dot, no scheme. */
const BARE_ENCODED_DOT = KEY.replace("photo.webp", "photo%2Ewebp");
/** Whole path encoded, the second shape a legacy row can hold. */
const BARE_ENCODED_SLASHES = KEY.replace(/\//g, "%2F");

const REFERENCE: MediaReference = {
  type: "product",
  table: "product_media",
  field: "url",
  id: PRODUCT_ID,
  label: "Áo thun cotton",
};

/**
 * Mirrors the production matcher (`matchesLookup`): exact spellings first, then
 * the parsed key. The stored value is the *only* input that differs per case.
 */
const queriesFor = (
  storedUrl: string,
  reference: MediaReference = REFERENCE,
): MediaReferenceQueries => {
  const lookupMatches = (lookup: MediaReferenceLookup): MediaReference[] =>
    lookup.urls.includes(storedUrl) ||
    mediaKeyFromStoredUrl(storedUrl) === lookup.key
      ? [reference]
      : [];

  return {
    productMedia: async (lookup) => lookupMatches(lookup),
    collections: async (lookup) => lookupMatches(lookup),
    banners: async (lookup) => lookupMatches(lookup),
  };
};

describe("mediaKeyFromStoredUrl — bare percent-encoded keys (TASK-15.2a)", () => {
  it.each([
    ["canonical URL", CANONICAL_URL],
    ["bare key", KEY],
    ["rooted bare key", `/${KEY}`],
    ["bare key with query noise", `${KEY}?v=2`],
    ["bare key, percent-encoded dot", BARE_ENCODED_DOT],
    [
      "bare key, lowercase hex escape",
      KEY.replace("photo.webp", "photo%2ewebp"),
    ],
    [
      "bare key, each letter escaped",
      KEY.replace("photo.webp", "photo.%77%65%62%70"),
    ],
    ["bare key, fully encoded slashes", BARE_ENCODED_SLASHES],
    ["rooted bare key, encoded", `/${BARE_ENCODED_DOT}`],
    [
      "encoded folder segment",
      `%70roducts%2F${PRODUCT_ID}%2F${FILE_ID}-photo.webp`,
    ],
  ])("extracts the key from %s", (_label, stored) => {
    expect(mediaKeyFromStoredUrl(stored)).toBe(KEY);
  });

  it.each([
    // A double-encoded value is a different object key (a literal `%2E` in the
    // name, which the upload policy cannot produce), not the same image.
    ["double-encoded dot", KEY.replace("photo.webp", "photo%252Ewebp")],
    // Decoding must not invent a key across a traversal.
    [
      "encoded traversal after the folder",
      `products%2F${PRODUCT_ID}%2F%2E%2E%2Fsecret.webp`,
    ],
    // A malformed escape is not guessed at.
    ["malformed escape", KEY.replace("photo.webp", "photo%2.webp")],
    ["bare key outside the three scopes", `private%2F${FILE_ID}-photo.webp`],
    [
      "folder outside the three scopes",
      `https://cdn.example.com/assets/private/${FILE_ID}-photo.webp`,
    ],
  ])("keeps %s unmatched", (_label, stored) => {
    expect(mediaKeyFromStoredUrl(stored)).toBeNull();
  });

  it.each([
    ["a CDN base", `https://cdn.example.com/assets/${KEY}`],
    [
      "a CDN base with an encoded filename",
      `https://cdn.example.com/assets/${BARE_ENCODED_DOT}`,
    ],
    [
      "a CDN base with encoded slashes",
      `https://cdn.example.com/${BARE_ENCODED_SLASHES}`,
    ],
    [
      "a custom endpoint with a port and a path prefix",
      `https://s3.internal.example:8443/media/${KEY}`,
    ],
    [
      "a legacy proxy prefix with query and fragment",
      `https://proxy.example.net/bucket/media/${KEY}?v=3#hero`,
    ],
  ])("matches %s without a false negative", (_label, stored) => {
    expect(mediaKeyFromStoredUrl(stored)).toBe(KEY);
  });
});

describe("delete guard with a bare percent-encoded stored row (TASK-15.2a)", () => {
  it("returns 409 and never calls S3 when the row stores the bare encoded key", async () => {
    const deleteObject = vi.fn(async () => {});

    await expect(
      deleteParsedMediaObject({
        url: CANONICAL_URL,
        role: "owner",
        config: STORAGE,
        queries: queriesFor(BARE_ENCODED_DOT),
        deleteObject,
      }),
    ).rejects.toMatchObject({ code: "MEDIA_IN_USE" });

    // The gap: before the decode pass this row parsed to `null`, so the plan
    // reached the deleter and the image was removed while still attached.
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it("names the owning entity in the 409 payload", async () => {
    const deleteObject = vi.fn(async () => {});

    await expect(
      planMediaDelete({
        url: CANONICAL_URL,
        role: "owner",
        config: STORAGE,
        queries: queriesFor(BARE_ENCODED_SLASHES),
      }),
    ).rejects.toMatchObject({
      code: "MEDIA_IN_USE",
      data: { usage: [{ type: "product", label: "Áo thun cotton" }] },
    });

    expect(deleteObject).not.toHaveBeenCalled();
  });

  it("still deletes when the stored row is a different object", async () => {
    const deleteObject = vi.fn(async () => {});
    const otherKeyStored = `products/${PRODUCT_ID}/${FILE_ID}-cover.webp`;

    await expect(
      deleteParsedMediaObject({
        url: CANONICAL_URL,
        role: "owner",
        config: STORAGE,
        queries: queriesFor(otherKeyStored),
        deleteObject,
      }),
    ).resolves.toEqual({ key: KEY, scope: "product" });

    expect(deleteObject).toHaveBeenCalledWith(KEY);
  });

  it("rejects a bare encoded key as the delete URL itself — it is not a URL", async () => {
    const deleteObject = vi.fn(async () => {});

    // The decode pass is for *stored* values only. The caller's URL must still
    // be a full URL inside the configured bucket, so nothing new can be deleted
    // through a bare key.
    await expect(
      deleteParsedMediaObject({
        url: BARE_ENCODED_DOT,
        role: "owner",
        config: STORAGE,
        queries: queriesFor(BARE_ENCODED_DOT),
        deleteObject,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    expect(deleteObject).not.toHaveBeenCalled();
  });
});
