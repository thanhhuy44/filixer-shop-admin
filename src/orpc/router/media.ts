import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { ORPCError } from "@orpc/server";

import {
  assertStorageEnv,
  getMissingStorageKeys,
  isStorageConfigured,
  serverEnv,
} from "@/env/server.ts";
import {
  collectMediaReferences,
  describeMediaUsage,
} from "@/orpc/media-references.ts";
import type { MediaReference } from "@/orpc/media-references.ts";
import {
  canAccessMediaScope,
  canWriteAnyMedia,
  compareMediaObjectsNewestFirst,
  folderForMediaScope,
  mediaBaseUrl,
  mediaObjectName,
  mediaScopeDeniedMessage,
  parseMediaKeyFromUrl,
} from "@/orpc/media-storage.ts";
import type { MediaScope, MediaStorageConfig } from "@/orpc/media-storage.ts";
import { staffProcedure } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  DeleteMediaObjectInputSchema,
  DeleteMediaObjectOutputSchema,
  ListMediaObjectsInputSchema,
  ListMediaObjectsOutputSchema,
} from "@/orpc/schema/media.ts";
import {
  GeneratePresignedUrlInputSchema,
  GeneratePresignedUrlOutputSchema,
  GetStorageStatusOutputSchema,
} from "@/orpc/schema/product.ts";

export interface BuildUploadPolicyOptions {
  filename: string;
  contentType: string;
  productId?: string;
  scope?: MediaScope;
  entityId?: string;
  maxSizeBytes?: number;
}

export const buildUploadPolicy = ({
  filename,
  contentType,
  productId = "general",
  scope = "product",
  entityId,
  maxSizeBytes = 10485760, // 10MB
}: BuildUploadPolicyOptions) => {
  const sanitizedFilename = filename
    .replace(/\.\.+/g, "_")
    .replace(/[^a-zA-Z0-9._-]/g, "_");
  const folder = folderForMediaScope(scope);
  const rawTargetId =
    entityId ??
    (scope === "collection" || scope === "banner" ? "general" : productId);
  const safeTargetId = rawTargetId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const key = `${folder}/${safeTargetId}/${crypto.randomUUID()}-${sanitizedFilename}`;

  return {
    Key: key,
    Conditions: [
      ["content-length-range", 1, maxSizeBytes] as [
        "content-length-range",
        number,
        number,
      ],
      ["eq", "$Content-Type", contentType] as ["eq", string, string],
    ],
    Fields: {
      "Content-Type": contentType,
    },
  };
};

const createMediaS3Client = (): S3Client =>
  new S3Client({
    region: serverEnv.S3_REGION ?? "us-east-1",
    endpoint: serverEnv.S3_ENDPOINT,
    credentials: {
      accessKeyId: serverEnv.S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: serverEnv.S3_SECRET_ACCESS_KEY ?? "",
    },
    forcePathStyle: true,
  });

const requireStorage = (): void => {
  try {
    assertStorageEnv();
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Object storage is not configured";
    throw new ORPCError("INTERNAL_SERVER_ERROR", { message });
  }
};

/**
 * Storage is configured here or the request stops: every caller below needs a
 * bucket to build URLs from, and guessing one is how the wrong object is
 * deleted.
 */
const requireMediaStorage = (): {
  readonly bucket: string;
  readonly config: MediaStorageConfig;
} => {
  requireStorage();

  const bucket = serverEnv.S3_BUCKET?.trim();

  if (!bucket) {
    throw new ORPCError("INTERNAL_SERVER_ERROR", {
      message: "Object storage is not configured",
    });
  }

  return {
    bucket,
    config: {
      endpoint: serverEnv.S3_ENDPOINT,
      bucket,
      region: serverEnv.S3_REGION,
    },
  };
};

const assertMediaScopeAccess = (role: StaffRole, scope: MediaScope): void => {
  if (canAccessMediaScope(role, scope)) return;

  throw new ORPCError("FORBIDDEN", {
    message: mediaScopeDeniedMessage(role, scope),
  });
};

/**
 * The 409 wire contract: `code: MEDIA_IN_USE`, HTTP 409, and the full usage
 * list in `data.usage` so the dialog can name what still points at the image.
 * Exported because the FE contract depends on it; `deleteObject` is the only
 * caller.
 */
export const buildMediaInUseError = (
  usage: readonly MediaReference[],
): ORPCError<"MEDIA_IN_USE", { usage: MediaReference[] }> =>
  new ORPCError("MEDIA_IN_USE", {
    status: 409,
    message: `Image is still in use by ${describeMediaUsage(usage)}`,
    data: { usage: [...usage] },
  });

export const generateMediaPresignedUrl = staffProcedure
  .input(GeneratePresignedUrlInputSchema)
  .output(GeneratePresignedUrlOutputSchema)
  .handler(async ({ context, input }) => {
    const { role } = context.staff;
    assertMediaScopeAccess(role, input.scope);

    requireStorage();

    try {
      const policy = buildUploadPolicy({
        filename: input.filename,
        contentType: input.contentType,
        scope: input.scope,
        entityId: input.entityId,
      });
      const expiresInSeconds = 300;
      const s3Client = createMediaS3Client();

      const presignedPost = await createPresignedPost(s3Client, {
        Bucket: serverEnv.S3_BUCKET ?? "",
        Key: policy.Key,
        Conditions: policy.Conditions,
        Fields: policy.Fields,
        Expires: expiresInSeconds,
      });

      const fileUrl = `${presignedPost.url.replace(/\/$/, "")}/${policy.Key}`;

      return {
        uploadUrl: presignedPost.url,
        fields: presignedPost.fields,
        key: policy.Key,
        fileUrl,
        contentType: input.contentType,
        expiresInSeconds,
      };
    } catch (error) {
      if (error instanceof ORPCError) {
        throw error;
      }
      const message =
        error instanceof Error
          ? error.message
          : "Failed to generate presigned upload POST policy";
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message,
      });
    }
  });

/**
 * One page of the bucket's image library. S3 returns keys in lexicographic
 * order; `items` is re-sorted newest-first within the page only, so the UI
 * always follows `nextCursor` forward instead of assuming a global order.
 */
export const listMediaObjects = staffProcedure
  .input(ListMediaObjectsInputSchema)
  .output(ListMediaObjectsOutputSchema)
  .handler(async ({ context, input }) => {
    assertMediaScopeAccess(context.staff.role, input.scope);

    const { bucket, config } = requireMediaStorage();
    const baseUrl = mediaBaseUrl(config);

    if (!baseUrl) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Object storage is not configured",
      });
    }

    try {
      const page = await createMediaS3Client().send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: `${folderForMediaScope(input.scope)}/`,
          MaxKeys: input.limit,
          ...(input.cursor ? { ContinuationToken: input.cursor } : {}),
        }),
      );

      const items = (page.Contents ?? [])
        .flatMap((object) => {
          const key = object.Key;

          if (!key || key.endsWith("/")) return [];

          return [
            {
              key,
              url: `${baseUrl}/${key}`,
              name: mediaObjectName(key),
              sizeBytes: object.Size ?? 0,
              lastModified: object.LastModified
                ? object.LastModified.toISOString()
                : null,
            },
          ];
        })
        .sort(compareMediaObjectsNewestFirst);

      return {
        items,
        nextCursor:
          page.IsTruncated === true
            ? (page.NextContinuationToken ?? null)
            : null,
      };
    } catch (error) {
      console.error("[media] listObjects failed", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Failed to list media objects",
      });
    }
  });

/**
 * Deletes one object after proving where it came from and that nothing points
 * at it any more:
 *   1. URL → key (must be inside the configured bucket),
 *   2. key prefix → scope → RBAC,
 *   3. reference check across the four URL columns,
 *   4. S3 DeleteObject (idempotent: a missing object is still success).
 *
 * `Remove` in the form never calls this; only an explicit delete in the library
 * does (decision (c) in `pm/plan.md`).
 */
export const deleteMediaObject = staffProcedure
  .input(DeleteMediaObjectInputSchema)
  .output(DeleteMediaObjectOutputSchema)
  .handler(async ({ context, input }) => {
    const { role } = context.staff;

    if (!canWriteAnyMedia(role)) {
      throw new ORPCError("FORBIDDEN", {
        message: `Role '${role}' is not authorized to modify media`,
      });
    }

    const { bucket, config } = requireMediaStorage();
    const parsed = parseMediaKeyFromUrl(input.url, config);

    if (!parsed.ok) {
      if (parsed.reason === "unsupported_prefix") {
        throw new ORPCError("FORBIDDEN", {
          message:
            "Only products/, collections/ and banners/ objects can be deleted",
        });
      }

      throw new ORPCError("BAD_REQUEST", {
        message: "URL does not point inside the configured media bucket",
      });
    }

    const { key, scope } = parsed;
    assertMediaScopeAccess(role, scope);

    const usage = await collectMediaReferences(input.url);

    if (usage.length > 0) {
      throw new ORPCError("MEDIA_IN_USE", {
        status: 409,
        message: `Image is still in use by ${describeMediaUsage(usage)}`,
        data: { usage },
      });
    }

    try {
      await createMediaS3Client().send(
        new DeleteObjectCommand({ Bucket: bucket, Key: key }),
      );
    } catch (error) {
      console.error("[media] deleteObject failed", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Failed to delete media object",
      });
    }

    return { key, deleted: true as const };
  });

export const getStorageStatus = staffProcedure
  .output(GetStorageStatusOutputSchema)
  .handler(async () => {
    const configured = isStorageConfigured();
    const missing = getMissingStorageKeys();
    return {
      configured,
      missing,
    };
  });

export const mediaRouter = {
  generatePresignedUrl: generateMediaPresignedUrl,
  generateMediaPresignedUrl,
  getStorageStatus,
  listObjects: listMediaObjects,
  deleteObject: deleteMediaObject,
};
