import { S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { ORPCError } from "@orpc/server";

import {
  assertStorageEnv,
  getMissingStorageKeys,
  isStorageConfigured,
  serverEnv,
} from "@/env/server.ts";
import { staffProcedure } from "@/orpc/procedure.ts";
import { canAccessModule, canMutateCatalog } from "@/orpc/rbac.ts";
import {
  GeneratePresignedUrlInputSchema,
  GeneratePresignedUrlOutputSchema,
  GetStorageStatusOutputSchema,
} from "@/orpc/schema/product.ts";

export interface BuildUploadPolicyOptions {
  filename: string;
  contentType: string;
  productId?: string;
  scope?: "product" | "collection" | "banner";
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
  const folder =
    scope === "banner"
      ? "banners"
      : scope === "collection"
        ? "collections"
        : "products";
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

export const generateMediaPresignedUrl = staffProcedure
  .input(GeneratePresignedUrlInputSchema)
  .output(GeneratePresignedUrlOutputSchema)
  .handler(async ({ context, input }) => {
    const { role } = context.staff;
    const isBanner = input.scope === "banner";
    const allowed = isBanner
      ? canAccessModule(role, "campaigns")
      : canMutateCatalog(role);

    if (!allowed) {
      const message = isBanner
        ? `Role '${role}' is not authorized to access module 'campaigns'`
        : `Role '${role}' has view-only access to catalog`;
      throw new ORPCError("FORBIDDEN", { message });
    }

    try {
      assertStorageEnv();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Object storage is not configured";
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message,
      });
    }

    try {
      const policy = buildUploadPolicy({
        filename: input.filename,
        contentType: input.contentType,
        scope: input.scope,
        entityId: input.entityId,
      });
      const expiresInSeconds = 300;

      const s3Client = new S3Client({
        region: serverEnv.S3_REGION ?? "us-east-1",
        endpoint: serverEnv.S3_ENDPOINT,
        credentials: {
          accessKeyId: serverEnv.S3_ACCESS_KEY_ID ?? "",
          secretAccessKey: serverEnv.S3_SECRET_ACCESS_KEY ?? "",
        },
        forcePathStyle: true,
      });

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
};
