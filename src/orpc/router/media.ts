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
  assertMediaScopeAccess,
  deleteParsedMediaObject,
} from "@/orpc/media-delete.ts";
import {
  canWriteAnyMedia,
  compareMediaObjectsNewestFirst,
  folderForMediaScope,
  mediaBaseUrl,
  mediaObjectName,
} from "@/orpc/media-storage.ts";
import type { MediaScope, MediaStorageConfig } from "@/orpc/media-storage.ts";
import { staffProcedure } from "@/orpc/procedure.ts";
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
 *   1. URL → key, inside the configured bucket and matching the exact upload
 *      shape (`parseMediaKeyFromUrl` + `MEDIA_KEY_PATTERN`),
 *   2. key scope → RBAC,
 *   3. reference check across the four URL columns,
 *   4. S3 DeleteObject (idempotent: a missing object is still success).
 *
 * Steps 1–3 live in `deleteParsedMediaObject`, and its S3 adapter only ever
 * receives the key that came out of step 1. This handler wires the real
 * `DeleteObjectCommand`; it never parses or invents a key itself.
 *
 * `Remove` in the form never calls this; only an explicit delete in the library
 * does (decision (c) in `pm/plan.md`).
 */
export const deleteMediaObject = staffProcedure
  .input(DeleteMediaObjectInputSchema)
  .output(DeleteMediaObjectOutputSchema)
  .handler(async ({ context, input }) => {
    const { role } = context.staff;

    // Cheap gate before storage/env work; `planMediaDelete` checks it again
    // together with the per-scope rule.
    if (!canWriteAnyMedia(role)) {
      throw new ORPCError("FORBIDDEN", {
        message: `Role '${role}' is not authorized to modify media`,
      });
    }

    const { bucket, config } = requireMediaStorage();

    try {
      const { key } = await deleteParsedMediaObject({
        url: input.url,
        role,
        config,
        deleteObject: async (parsedKey) => {
          await createMediaS3Client().send(
            new DeleteObjectCommand({ Bucket: bucket, Key: parsedKey }),
          );
        },
      });

      return { key, deleted: true as const };
    } catch (error) {
      if (error instanceof ORPCError) throw error;

      console.error("[media] deleteObject failed", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Failed to delete media object",
      });
    }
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
