/**
 * `bun scripts/sweep-orphan-media.ts` — orphan media cleanup (TASK-15.2c).
 *
 * Finds objects in the media bucket that no database row references and that are
 * older than `--age-days` (7 by default), then — **only with `--execute`** —
 * deletes them. The default is a dry-run that prints exactly what it would
 * delete, because the blast radius of a wrong key here is a customer's product
 * image.
 *
 * ```
 * bun scripts/sweep-orphan-media.ts                      # dry-run, whole bucket
 * bun scripts/sweep-orphan-media.ts --prefix=products/   # dry-run, one folder
 * bun scripts/sweep-orphan-media.ts --execute            # delete the orphans
 * bun scripts/sweep-orphan-media.ts --json               # machine-readable plan
 * ```
 *
 * The planning rules live in `src/orpc/media-sweep.ts` (injected S3 + DB, unit
 * tested); this file only wires the real bucket and the real database.
 */
import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";

import { db } from "../src/db/index.ts";
import { assertStorageEnv, serverEnv } from "../src/env/server.ts";
import { createDrizzleReferencedUrlLoader } from "../src/orpc/media-references.ts";
import {
  listAllMediaObjects,
  MEDIA_SWEEP_USAGE,
  parseSweepArgs,
  runOrphanMediaSweep,
} from "../src/orpc/media-sweep.ts";
import type {
  MediaSweepCliOptions,
  MediaSweepListingClient,
  MediaSweepObject,
  OrphanMediaSweepResult,
} from "../src/orpc/media-sweep.ts";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const createS3Client = (): S3Client =>
  new S3Client({
    region: serverEnv.S3_REGION ?? "us-east-1",
    endpoint: serverEnv.S3_ENDPOINT,
    credentials: {
      accessKeyId: serverEnv.S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: serverEnv.S3_SECRET_ACCESS_KEY ?? "",
    },
    forcePathStyle: true,
  });

/** The one place the sweep talks to S3 for listing; pagination lives in the module. */
const createListingClient = (
  client: S3Client,
  bucket: string,
): MediaSweepListingClient => ({
  listPage: async ({ prefix, continuationToken, maxKeys }) => {
    const page = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        MaxKeys: maxKeys,
        ...(prefix ? { Prefix: prefix } : {}),
        ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
      }),
    );

    return {
      objects: (page.Contents ?? []).flatMap((object) =>
        object.Key
          ? [
              {
                key: object.Key,
                // A folder marker has no meaningful age or size; the planner
                // skips it as out of scope because it fails the strict key shape.
                lastModified: object.LastModified ?? null,
                sizeBytes: object.Size ?? 0,
              },
            ]
          : [],
      ),
      nextToken:
        page.IsTruncated === true ? (page.NextContinuationToken ?? null) : null,
    };
  },
});

const ageDays = (object: MediaSweepObject, now: Date): string => {
  if (!object.lastModified) return "unknown";

  return `${Math.floor((now.getTime() - object.lastModified.getTime()) / MS_PER_DAY)}d`;
};

const summarizeSkipped = (
  result: OrphanMediaSweepResult,
): ReadonlyMap<string, number> => {
  const counts = new Map<string, number>();

  for (const skip of result.plan.skipped) {
    counts.set(skip.reason, (counts.get(skip.reason) ?? 0) + 1);
  }

  return counts;
};

const printHuman = (result: OrphanMediaSweepResult): void => {
  const now = new Date();
  const skipped = summarizeSkipped(result);
  const mode = result.mode === "execute" ? "EXECUTE" : "DRY-RUN";

  console.log(
    `[media-sweep] ${mode} — scanned ${result.plan.scanned} object(s), ` +
      `${result.plan.orphans.length} orphan(s), ` +
      `${result.plan.referencedKeyCount} referenced key(s) in the database`,
  );

  for (const object of result.plan.orphans) {
    console.log(
      `  orphan  ${object.key}  (${object.sizeBytes} B, ${ageDays(object, now)} old)`,
    );
  }

  if (skipped.size > 0) {
    const report = [...skipped.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([reason, count]) => `${reason}=${count}`)
      .join(" ");

    console.log(`  kept: ${report}`);
  }

  if (result.mode === "dry-run") {
    console.log(
      result.plan.orphans.length > 0
        ? `[media-sweep] dry-run: nothing was deleted. Re-run with --execute to delete these ${result.plan.orphans.length} object(s).`
        : "[media-sweep] dry-run: nothing to delete.",
    );

    return;
  }

  console.log(`[media-sweep] deleted ${result.deleted.length} object(s)`);

  for (const failure of result.failures) {
    console.error(`  failed  ${failure.key}: ${failure.error}`);
  }
};

const main = async (): Promise<number> => {
  let options: MediaSweepCliOptions;

  try {
    options = parseSweepArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));

    return 1;
  }

  if (options.help) {
    console.log(MEDIA_SWEEP_USAGE);

    return 0;
  }

  assertStorageEnv();

  const bucket = serverEnv.S3_BUCKET?.trim();

  if (!bucket) throw new Error("S3_BUCKET is not configured");

  const client = createS3Client();
  const result = await runOrphanMediaSweep({
    execute: options.execute,
    maxAgeDays: options.maxAgeDays,
    ...(options.prefix ? { prefix: options.prefix } : {}),
    ...(options.maxObjects ? { maxObjects: options.maxObjects } : {}),
    listObjects: (listOptions) =>
      listAllMediaObjects(createListingClient(client, bucket), listOptions),
    deleteObject: async (key) => {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
    loadReferencedUrls: createDrizzleReferencedUrlLoader(db),
  });

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printHuman(result);
  }

  return result.failures.length > 0 ? 1 : 0;
};

main()
  .then((code) => {
    // The Drizzle pool keeps the event loop alive; the work is finished.
    process.exit(code);
  })
  .catch((error: unknown) => {
    console.error(
      `[media-sweep] ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  });
