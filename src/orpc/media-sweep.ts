/**
 * Orphan media sweep — TASK-15.2c (band 3).
 *
 * Deletes nothing by default: the plan is computed, every object is accounted
 * for with a skip reason, and only an explicit `execute` turns the plan into
 * `DeleteObject` calls. The rule is deliberately one-sided — an object is an
 * orphan only when **all** of these hold:
 *
 *   1. its key is one this app could have written (`isStrictMediaKey`), so a
 *      stray object under another prefix is never touched;
 *   2. no row in the four media columns parses to the same key — the same
 *      `mediaKeyFromStoredUrl` the 409 guard uses, so the sweep cannot delete
 *      what the delete path considers in use;
 *   3. it has a `LastModified` and is older than the age threshold (7 days by
 *      default), which leaves a freshly uploaded image alone even if its row
 *      has not been saved yet.
 *
 * Everything is injected (`listObjects`, `deleteObject`, `loadReferencedUrls`)
 * so the whole matrix runs offline against a fake bucket, like
 * `media-delete.ts`.
 */
import {
  isStrictMediaKey,
  mediaKeyFromStoredUrl,
} from "@/orpc/media-storage.ts";

/** Objects younger than this are never orphans: the row may still be in a form. */
export const ORPHAN_MEDIA_DEFAULT_AGE_DAYS = 7;

/** The only folders this app writes to; anything else is out of scope. */
export const SWEEP_FOLDERS = ["products/", "collections/", "banners/"] as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface MediaSweepObject {
  readonly key: string;
  readonly lastModified: Date | null;
  readonly sizeBytes: number;
}

export type MediaSweepSkipReason =
  "referenced" | "too_recent" | "unknown_age" | "outside_scope";

export interface MediaSweepSkip {
  readonly key: string;
  readonly reason: MediaSweepSkipReason;
}

export interface OrphanMediaSweepPlan {
  readonly scanned: number;
  readonly orphans: readonly MediaSweepObject[];
  readonly skipped: readonly MediaSweepSkip[];
  /** Distinct keys parsed out of the stored URLs; reported, never trusted as raw. */
  readonly referencedKeyCount: number;
}

export interface PlanOrphanMediaSweepOptions {
  readonly objects: readonly MediaSweepObject[];
  /** Stored values from `product_media.url`, `collections.image_url` and both banner columns. */
  readonly referencedUrls: readonly string[];
  readonly now: Date;
  readonly maxAgeDays?: number;
}

/**
 * Every key the database still points at. Parsed with the delete guard's own
 * function so a `%2E` / `%2F` / legacy-CDN row protects its object here too.
 */
export const referencedMediaKeys = (
  urls: readonly string[],
): ReadonlySet<string> => {
  const keys = new Set<string>();

  for (const url of urls) {
    const key = mediaKeyFromStoredUrl(url);

    if (key) keys.add(key);
  }

  return keys;
};

export const planOrphanMediaSweep = ({
  objects,
  referencedUrls,
  now,
  maxAgeDays = ORPHAN_MEDIA_DEFAULT_AGE_DAYS,
}: PlanOrphanMediaSweepOptions): OrphanMediaSweepPlan => {
  const referenced = referencedMediaKeys(referencedUrls);
  const nowMs = now.getTime();
  const maxAgeMs = maxAgeDays * MS_PER_DAY;
  const orphans: MediaSweepObject[] = [];
  const skipped: MediaSweepSkip[] = [];

  for (const object of objects) {
    // Not a key this app writes: a folder marker, a `private/` object, or a
    // hand-made name. Out of scope, never deleted by a sweep.
    if (!isStrictMediaKey(object.key)) {
      skipped.push({ key: object.key, reason: "outside_scope" });
      continue;
    }

    if (referenced.has(object.key)) {
      skipped.push({ key: object.key, reason: "referenced" });
      continue;
    }

    if (!object.lastModified) {
      skipped.push({ key: object.key, reason: "unknown_age" });
      continue;
    }

    if (nowMs - object.lastModified.getTime() <= maxAgeMs) {
      skipped.push({ key: object.key, reason: "too_recent" });
      continue;
    }

    orphans.push(object);
  }

  return {
    scanned: objects.length,
    orphans,
    skipped,
    referencedKeyCount: referenced.size,
  };
};

export interface ListMediaSweepObjectsOptions {
  /** Folder to scan, e.g. `products/`; omitted scans all three. */
  readonly prefix?: string;
  /** Hard stop so a wrong bucket cannot be walked end to end. */
  readonly maxObjects?: number;
}

/** One page of a bucket listing, normalised before the planner sees it. */
export interface MediaSweepPage {
  readonly objects: readonly MediaSweepObject[];
  /** Continuation token for the next page, `null` when the listing ended. */
  readonly nextToken: string | null;
}

export interface MediaSweepListingClient {
  readonly listPage: (options: {
    readonly prefix?: string;
    readonly continuationToken?: string;
    readonly maxKeys: number;
  }) => Promise<MediaSweepPage>;
}

/** S3 refuses `MaxKeys` above 1000. */
export const SWEEP_PAGE_SIZE = 1000;

/**
 * Walks every page, so a bucket larger than one listing is still covered, and
 * stops at `maxObjects` without reading further pages — a limit exists to cap
 * the damage of pointing the script at the wrong bucket.
 */
export const listAllMediaObjects = async (
  client: MediaSweepListingClient,
  { prefix, maxObjects }: ListMediaSweepObjectsOptions = {},
): Promise<readonly MediaSweepObject[]> => {
  const objects: MediaSweepObject[] = [];
  let continuationToken: string | undefined;

  do {
    const page = await client.listPage({
      maxKeys: SWEEP_PAGE_SIZE,
      ...(prefix ? { prefix } : {}),
      ...(continuationToken ? { continuationToken } : {}),
    });

    objects.push(...page.objects);

    if (maxObjects && objects.length >= maxObjects) {
      return objects.slice(0, maxObjects);
    }

    continuationToken = page.nextToken ?? undefined;
  } while (continuationToken);

  return objects;
};

export interface MediaSweepDependencies {
  readonly listObjects: (
    options: ListMediaSweepObjectsOptions,
  ) => Promise<readonly MediaSweepObject[]>;
  readonly deleteObject: (key: string) => Promise<void>;
  readonly loadReferencedUrls: () => Promise<readonly string[]>;
}

export interface RunOrphanMediaSweepOptions extends MediaSweepDependencies {
  /** `false` = dry-run: the plan is returned, nothing is deleted. */
  readonly execute: boolean;
  readonly now?: Date;
  readonly maxAgeDays?: number;
  readonly prefix?: string;
  readonly maxObjects?: number;
}

export interface MediaSweepFailure {
  readonly key: string;
  readonly error: string;
}

export interface OrphanMediaSweepResult {
  readonly mode: "dry-run" | "execute";
  readonly plan: OrphanMediaSweepPlan;
  readonly deleted: readonly MediaSweepObject[];
  readonly failures: readonly MediaSweepFailure[];
}

/**
 * Plans first, then deletes only what the plan named. One failed delete does not
 * stop the others — the report carries per-key errors and the caller exits
 * non-zero when any exist.
 */
export const runOrphanMediaSweep = async ({
  execute,
  now = new Date(),
  maxAgeDays = ORPHAN_MEDIA_DEFAULT_AGE_DAYS,
  prefix,
  maxObjects,
  listObjects,
  deleteObject,
  loadReferencedUrls,
}: RunOrphanMediaSweepOptions): Promise<OrphanMediaSweepResult> => {
  const [objects, referencedUrls] = await Promise.all([
    listObjects({
      ...(prefix ? { prefix } : {}),
      ...(maxObjects ? { maxObjects } : {}),
    }),
    loadReferencedUrls(),
  ]);

  const plan = planOrphanMediaSweep({
    objects,
    referencedUrls,
    now,
    maxAgeDays,
  });

  if (!execute) {
    return { mode: "dry-run", plan, deleted: [], failures: [] };
  }

  const deleted: MediaSweepObject[] = [];
  const failures: MediaSweepFailure[] = [];

  for (const object of plan.orphans) {
    try {
      await deleteObject(object.key);
      deleted.push(object);
    } catch (error) {
      failures.push({
        key: object.key,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { mode: "execute", plan, deleted, failures };
};

export interface MediaSweepCliOptions {
  readonly execute: boolean;
  readonly maxAgeDays: number;
  readonly prefix?: string;
  readonly maxObjects?: number;
  readonly json: boolean;
  /** `--help`: the caller prints `MEDIA_SWEEP_USAGE` and exits 0. */
  readonly help: boolean;
}

export const MEDIA_SWEEP_USAGE =
  "Usage: bun scripts/sweep-orphan-media.ts [--execute] [--age-days=7] [--prefix=products/] [--limit=1000] [--json]";

const positiveInteger = (flag: string, raw: string): number => {
  const value = Number(raw);

  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${flag} must be a positive integer, got '${raw}'`);
  }

  return value;
};

/**
 * CLI contract: **dry-run unless `--execute` is passed**, parsed here rather
 * than in the script so the default can be tested without touching a bucket.
 */
export const parseSweepArgs = (
  argv: readonly string[],
): MediaSweepCliOptions => {
  let execute = false;
  let json = false;
  let maxAgeDays = ORPHAN_MEDIA_DEFAULT_AGE_DAYS;
  let prefix: string | undefined;
  let maxObjects: number | undefined;
  let help = false;

  for (const arg of argv) {
    if (arg === "--execute") {
      execute = true;
      continue;
    }

    if (arg === "--dry-run") {
      execute = false;
      continue;
    }

    if (arg === "--json") {
      json = true;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      help = true;
      continue;
    }

    if (arg.startsWith("--age-days=")) {
      maxAgeDays = positiveInteger(
        "--age-days",
        arg.slice("--age-days=".length),
      );
      continue;
    }

    if (arg.startsWith("--limit=")) {
      maxObjects = positiveInteger("--limit", arg.slice("--limit=".length));
      continue;
    }

    if (arg.startsWith("--prefix=")) {
      const value = arg.slice("--prefix=".length).trim();
      const normalized = value.endsWith("/") ? value : `${value}/`;

      if (
        !SWEEP_FOLDERS.includes(normalized as (typeof SWEEP_FOLDERS)[number])
      ) {
        throw new Error(
          `--prefix must be one of ${SWEEP_FOLDERS.join(", ")}; got '${value}'`,
        );
      }

      prefix = normalized;
      continue;
    }

    throw new Error(`Unknown argument '${arg}'.\n${MEDIA_SWEEP_USAGE}`);
  }

  return {
    execute,
    maxAgeDays,
    json,
    help,
    ...(prefix ? { prefix } : {}),
    ...(maxObjects ? { maxObjects } : {}),
  };
};
