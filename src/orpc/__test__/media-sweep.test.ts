/**
 * Orphan media sweep — TASK-15.2c (band 3).
 *
 * The sweep is the only piece of code allowed to delete media without a user
 * picking it, so the tests are about *not* deleting: a referenced object, a
 * young object, an object outside the app's key shape, and a dry-run that must
 * leave the bucket untouched. Execute mode is then pinned to exactly the subset
 * the plan named.
 */
import { describe, expect, it, vi } from "vitest";

import {
  listAllMediaObjects,
  ORPHAN_MEDIA_DEFAULT_AGE_DAYS,
  parseSweepArgs,
  planOrphanMediaSweep,
  referencedMediaKeys,
  runOrphanMediaSweep,
  SWEEP_PAGE_SIZE,
} from "@/orpc/media-sweep.ts";
import type { MediaSweepObject } from "@/orpc/media-sweep.ts";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-11-13T12:00:00.000Z");

const ENTITY = "42000000-0000-4000-a000-000000000001";
const fileId = (suffix: string): string =>
  `11111111-1111-4111-8111-11111111111${suffix}`;

const key = (suffix: string): string =>
  `products/${ENTITY}/${fileId(suffix)}-photo.webp`;

const object = (
  objectKey: string,
  daysOld: number | null,
): MediaSweepObject => ({
  key: objectKey,
  lastModified:
    daysOld === null ? null : new Date(NOW.getTime() - daysOld * DAY),
  sizeBytes: 1024,
});

const REFERENCED_KEY = key("1");
const OLD_ORPHAN_KEY = key("2");
const RECENT_ORPHAN_KEY = key("3");
const UNKNOWN_AGE_KEY = key("4");
const STRAY_KEY = "private/backups/photo.webp";
const FOLDER_MARKER = "products/";
const MALFORMED_KEY = `products/some-id/${fileId("5")}-photo.webp`;

const BUCKET: readonly MediaSweepObject[] = [
  object(OLD_ORPHAN_KEY, 8),
  object(RECENT_ORPHAN_KEY, 2),
  object(REFERENCED_KEY, 30),
  object(UNKNOWN_AGE_KEY, null),
  object(STRAY_KEY, 30),
  object(FOLDER_MARKER, 30),
  object(MALFORMED_KEY, 30),
];

describe("planOrphanMediaSweep", () => {
  it("deletes only the old, unreferenced object with a key this app writes", () => {
    const plan = planOrphanMediaSweep({
      objects: BUCKET,
      referencedUrls: [
        `https://s3.example.com/filixer-media/${REFERENCED_KEY}`,
      ],
      now: NOW,
    });

    expect(plan.scanned).toBe(BUCKET.length);
    expect(plan.orphans.map((entry) => entry.key)).toEqual([OLD_ORPHAN_KEY]);
    expect(plan.skipped).toEqual(
      expect.arrayContaining([
        { key: REFERENCED_KEY, reason: "referenced" },
        { key: RECENT_ORPHAN_KEY, reason: "too_recent" },
        { key: UNKNOWN_AGE_KEY, reason: "unknown_age" },
        { key: STRAY_KEY, reason: "outside_scope" },
        { key: FOLDER_MARKER, reason: "outside_scope" },
        { key: MALFORMED_KEY, reason: "outside_scope" },
      ]),
    );
    expect(plan.referencedKeyCount).toBe(1);
  });

  it("keeps an object protected by an encoded or legacy-base row", () => {
    // The same parser as the 409 guard: `%2E`, fully encoded slashes and an old
    // CDN base all have to protect the object, or the sweep deletes a live image.
    const urls = [
      `products/${ENTITY}/${fileId("1")}-photo%2Ewebp`,
      REFERENCED_KEY.replace(/\//g, "%2F"),
      `https://old-cdn.example.net/media/${REFERENCED_KEY}`,
    ];

    for (const url of urls) {
      const plan = planOrphanMediaSweep({
        objects: [object(REFERENCED_KEY, 30)],
        referencedUrls: [url],
        now: NOW,
      });

      expect(plan.orphans).toHaveLength(0);
      expect(plan.skipped[0]).toMatchObject({ reason: "referenced" });
    }
  });

  it("treats an object exactly at the age threshold as too recent", () => {
    const plan = planOrphanMediaSweep({
      objects: [object(OLD_ORPHAN_KEY, ORPHAN_MEDIA_DEFAULT_AGE_DAYS)],
      referencedUrls: [],
      now: NOW,
    });

    expect(plan.orphans).toHaveLength(0);
    expect(plan.skipped[0]).toMatchObject({ reason: "too_recent" });
  });

  it("honours a custom age threshold", () => {
    const plan = planOrphanMediaSweep({
      objects: [object(OLD_ORPHAN_KEY, 2)],
      referencedUrls: [],
      now: NOW,
      maxAgeDays: 1,
    });

    expect(plan.orphans.map((entry) => entry.key)).toEqual([OLD_ORPHAN_KEY]);
  });

  it("ignores stored values that are not media URLs", () => {
    expect([
      ...referencedMediaKeys(["", "https://cdn.example.com/other/x.webp"]),
    ]).toEqual([]);
  });
});

const dependencies = (
  bucket: readonly MediaSweepObject[] = BUCKET,
  referencedUrls: readonly string[] = [
    `https://s3.example.com/filixer-media/${REFERENCED_KEY}`,
  ],
) => ({
  listObjects: vi.fn(async () => bucket),
  deleteObject: vi.fn(async (_key: string) => {}),
  loadReferencedUrls: vi.fn(async () => referencedUrls),
});

describe("runOrphanMediaSweep", () => {
  it("dry-run reports the plan and never touches the bucket", async () => {
    const deps = dependencies();

    const result = await runOrphanMediaSweep({
      execute: false,
      now: NOW,
      ...deps,
    });

    expect(result.mode).toBe("dry-run");
    expect(result.plan.orphans.map((entry) => entry.key)).toEqual([
      OLD_ORPHAN_KEY,
    ]);
    expect(result.deleted).toEqual([]);
    expect(result.failures).toEqual([]);
    expect(deps.deleteObject).not.toHaveBeenCalled();
  });

  it("execute deletes exactly the subset the dry-run reported", async () => {
    const deps = dependencies();

    const dryRun = await runOrphanMediaSweep({
      execute: false,
      now: NOW,
      ...deps,
    });
    const executed = await runOrphanMediaSweep({
      execute: true,
      now: NOW,
      ...deps,
    });

    expect(executed.deleted.map((entry) => entry.key)).toEqual(
      dryRun.plan.orphans.map((entry) => entry.key),
    );
    expect(deps.deleteObject).toHaveBeenCalledTimes(1);
    expect(deps.deleteObject).toHaveBeenCalledWith(OLD_ORPHAN_KEY);
  });

  it("executes nothing when the bucket has no orphan", async () => {
    const deps = dependencies([object(REFERENCED_KEY, 30)]);

    const result = await runOrphanMediaSweep({
      execute: true,
      now: NOW,
      ...deps,
    });

    expect(result.deleted).toEqual([]);
    expect(deps.deleteObject).not.toHaveBeenCalled();
  });

  it("keeps going after one failed delete and reports the failure", async () => {
    const secondKey = key("6");
    const deps = dependencies([
      object(OLD_ORPHAN_KEY, 8),
      object(secondKey, 9),
    ]);
    deps.deleteObject.mockImplementation(async (target: string) => {
      if (target === OLD_ORPHAN_KEY) throw new Error("AccessDenied");
    });

    const result = await runOrphanMediaSweep({
      execute: true,
      now: NOW,
      ...deps,
    });

    expect(result.deleted.map((entry) => entry.key)).toEqual([secondKey]);
    expect(result.failures).toEqual([
      { key: OLD_ORPHAN_KEY, error: "AccessDenied" },
    ]);
  });

  it("forwards the prefix and the object limit to the listing", async () => {
    const deps = dependencies();

    await runOrphanMediaSweep({
      execute: false,
      now: NOW,
      prefix: "banners/",
      maxObjects: 25,
      ...deps,
    });

    expect(deps.listObjects).toHaveBeenCalledWith({
      prefix: "banners/",
      maxObjects: 25,
    });
  });
});

describe("parseSweepArgs", () => {
  it("defaults to a dry-run over the whole bucket at 7 days", () => {
    expect(parseSweepArgs([])).toEqual({
      execute: false,
      maxAgeDays: 7,
      json: false,
      help: false,
    });
  });

  it("turns the plan into deletes only with --execute", () => {
    expect(parseSweepArgs(["--execute"]).execute).toBe(true);
    expect(parseSweepArgs(["--execute", "--dry-run"]).execute).toBe(false);
  });

  it("normalises the prefix and rejects a folder outside the app's scopes", () => {
    expect(parseSweepArgs(["--prefix=products"]).prefix).toBe("products/");
    expect(() => parseSweepArgs(["--prefix=private/"])).toThrow(
      /--prefix must be one of/,
    );
  });

  it("rejects a non-positive age or limit", () => {
    expect(() => parseSweepArgs(["--age-days=0"])).toThrow(/positive integer/);
    expect(() => parseSweepArgs(["--limit=abc"])).toThrow(/positive integer/);
  });

  it("rejects an unknown flag instead of silently ignoring it", () => {
    expect(() => parseSweepArgs(["--delete-everything"])).toThrow(
      /Unknown argument/,
    );
  });

  it("reports --help without running", () => {
    expect(parseSweepArgs(["--help"]).help).toBe(true);
  });
});

describe("listAllMediaObjects", () => {
  it("walks every page and forwards the prefix", async () => {
    const listPage = vi
      .fn()
      .mockResolvedValueOnce({
        objects: [object(OLD_ORPHAN_KEY, 8)],
        nextToken: "page-2",
      })
      .mockResolvedValueOnce({
        objects: [object(RECENT_ORPHAN_KEY, 2)],
        nextToken: null,
      });

    const objects = await listAllMediaObjects(
      { listPage },
      { prefix: "products/" },
    );

    expect(objects.map((entry) => entry.key)).toEqual([
      OLD_ORPHAN_KEY,
      RECENT_ORPHAN_KEY,
    ]);
    expect(listPage).toHaveBeenNthCalledWith(1, {
      maxKeys: SWEEP_PAGE_SIZE,
      prefix: "products/",
    });
    expect(listPage).toHaveBeenNthCalledWith(2, {
      maxKeys: SWEEP_PAGE_SIZE,
      prefix: "products/",
      continuationToken: "page-2",
    });
  });

  it("stops at the object limit without reading another page", async () => {
    const listPage = vi.fn().mockResolvedValueOnce({
      objects: [object(OLD_ORPHAN_KEY, 8), object(RECENT_ORPHAN_KEY, 2)],
      nextToken: "page-2",
    });

    const objects = await listAllMediaObjects({ listPage }, { maxObjects: 1 });

    expect(objects.map((entry) => entry.key)).toEqual([OLD_ORPHAN_KEY]);
    expect(listPage).toHaveBeenCalledTimes(1);
    expect(listPage).toHaveBeenCalledWith({ maxKeys: SWEEP_PAGE_SIZE });
  });
});
