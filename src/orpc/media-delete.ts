/**
 * Delete flow for one media object (M1, 2026-11-11).
 *
 * The bucket (Neon object storage, S3-compatible) is reached with a
 * full-bucket key and no IAM to scope it, so the app is the only guard
 * (DevOps probe: an object under `private/` was deletable). Therefore the only
 * key that can ever reach `DeleteObject` is the one returned by
 * `parseMediaKeyFromUrl` — strict shape included — and this module is written so
 * that is visible in one place:
 *
 *   url ──parse──▶ key ──▶ reference check ──▶ deleteObject(key)
 *
 * `deleteObject` is injected exactly so a unit test can prove the S3 call never
 * happens for a URL that fails validation (see `__test__/media.test.ts`).
 */
import { ORPCError } from "@orpc/server";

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
  mediaScopeDeniedMessage,
  parseMediaKeyFromUrl,
} from "@/orpc/media-storage.ts";
import type { MediaScope, MediaStorageConfig } from "@/orpc/media-storage.ts";
import type { StaffRole } from "@/orpc/rbac.ts";

/** Upload and delete share this rule, so they cannot drift apart. */
export const assertMediaScopeAccess = (
  role: StaffRole,
  scope: MediaScope,
): void => {
  if (canAccessMediaScope(role, scope)) return;

  throw new ORPCError("FORBIDDEN", {
    message: mediaScopeDeniedMessage(role, scope),
  });
};

/**
 * The 409 wire contract: `code: MEDIA_IN_USE`, HTTP 409, and the full usage
 * list in `data.usage` so the dialog can name what still points at the image.
 * Exported because the FE contract depends on it.
 */
export const buildMediaInUseError = (
  usage: readonly MediaReference[],
): ORPCError<"MEDIA_IN_USE", { usage: MediaReference[] }> =>
  new ORPCError("MEDIA_IN_USE", {
    status: 409,
    message: `Image is still in use by ${describeMediaUsage(usage)}`,
    data: { usage: [...usage] },
  });

export interface MediaReferenceUrls {
  readonly canonicalUrl: string;
  /** Canonical URL plus the raw spelling the client sent (deduped). */
  readonly urls: readonly string[];
}

/**
 * Builds the URLs the reference check must match.
 *
 * Throws instead of falling back to raw-only: when the base cannot be rebuilt
 * from the configured bucket, the delete cannot prove which object it is about
 * and must stop (hardening follow-up, 2026-11-11).
 */
export const resolveReferenceUrls = (
  url: string,
  key: string,
  config: MediaStorageConfig,
): MediaReferenceUrls => {
  const canonicalUrl = buildMediaUrl(key, config);

  if (!canonicalUrl) {
    throw new ORPCError("INTERNAL_SERVER_ERROR", {
      message: "Object storage is not configured",
    });
  }

  return {
    canonicalUrl,
    urls: canonicalUrl !== url ? [canonicalUrl, url] : [url],
  };
};

export interface MediaDeletePlan {
  readonly key: string;
  readonly scope: MediaScope;
}

export interface PlanMediaDeleteOptions {
  /** Public URL exactly as stored in the form/database — never a bare key. */
  readonly url: string;
  readonly role: StaffRole;
  readonly config: MediaStorageConfig;
  /** Injected for tests; defaults to the Drizzle queries. */
  readonly queries?: MediaReferenceQueries;
}

/**
 * Runs every check in front of the S3 call and returns the validated key. No
 * network is touched here, which is what lets the full role/shape matrix be
 * tested offline.
 *
 * Order matters: role first, then key shape, then scope, then references. A
 * role that cannot write any media never reaches URL parsing.
 */
export const planMediaDelete = async ({
  url,
  role,
  config,
  queries,
}: PlanMediaDeleteOptions): Promise<MediaDeletePlan> => {
  if (!canWriteAnyMedia(role)) {
    throw new ORPCError("FORBIDDEN", {
      message: `Role '${role}' is not authorized to modify media`,
    });
  }

  const parsed = parseMediaKeyFromUrl(url, config);

  if (!parsed.ok) {
    // Outside the bucket / unparsable URL: the URL itself is the problem.
    if (parsed.reason === "outside_bucket" || parsed.reason === "invalid_url") {
      throw new ORPCError("BAD_REQUEST", {
        message: "URL does not point inside the configured media bucket",
      });
    }

    // Wrong folder, traversal, absolute key, unexpected shape: refuse, and do
    // it with the S3 client untouched.
    throw new ORPCError("FORBIDDEN", {
      message:
        "Only well-formed keys under products/, collections/ and banners/ can be deleted",
    });
  }

  assertMediaScopeAccess(role, parsed.scope);

  // The parser strips query/fragment/encoding noise, so several spellings of
  // the same object can exist. The lookup checks the exact URLs (canonical +
  // raw) and the parsed key (rows stored with a different base, e.g. an old CDN
  // or endpoint), so no spelling can bypass the 409 (QC blocker #185).
  const { urls } = resolveReferenceUrls(url, parsed.key, config);
  const usage = await collectMediaReferences(
    { urls, key: parsed.key },
    queries,
  );

  if (usage.length > 0) throw buildMediaInUseError(usage);

  return { key: parsed.key, scope: parsed.scope };
};

export type MediaObjectDeleter = (key: string) => Promise<void>;

export interface DeleteMediaObjectOptions extends PlanMediaDeleteOptions {
  /** The real adapter sends `DeleteObjectCommand`; tests pass a spy. */
  readonly deleteObject: MediaObjectDeleter;
}

/**
 * The only function allowed to call `deleteObject`: the key it receives comes
 * out of `planMediaDelete`, never from the caller.
 */
export const deleteParsedMediaObject = async ({
  deleteObject,
  ...options
}: DeleteMediaObjectOptions): Promise<MediaDeletePlan> => {
  const plan = await planMediaDelete(options);

  await deleteObject(plan.key);

  return plan;
};
