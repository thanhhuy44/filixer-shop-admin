import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ORPCError } from "@orpc/server";

import { assertStorageEnv, serverEnv } from "@/env/server.ts";
import { requireCatalogWrite } from "@/orpc/procedure.ts";
import {
  GeneratePresignedUrlInputSchema,
  GeneratePresignedUrlOutputSchema,
} from "@/orpc/schema/product.ts";

export const generateMediaPresignedUrl = requireCatalogWrite
  .input(GeneratePresignedUrlInputSchema)
  .output(GeneratePresignedUrlOutputSchema)
  .handler(async ({ input }) => {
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
      const sanitizedFilename = input.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
      const key = `catalog/products/${crypto.randomUUID()}-${sanitizedFilename}`;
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

      const command = new PutObjectCommand({
        Bucket: serverEnv.S3_BUCKET,
        Key: key,
        ContentType: input.contentType,
      });

      const uploadUrl = await getSignedUrl(s3Client, command, {
        expiresIn: expiresInSeconds,
      });

      const endpoint = serverEnv.S3_ENDPOINT
        ? serverEnv.S3_ENDPOINT.replace(/\/$/, "")
        : `https://${serverEnv.S3_BUCKET}.s3.${serverEnv.S3_REGION ?? "us-east-1"}.amazonaws.com`;

      const fileUrl = `${endpoint}/${serverEnv.S3_BUCKET}/${key}`;

      return {
        uploadUrl,
        fileUrl,
        key,
        expiresInSeconds,
      };
    } catch (error) {
      if (error instanceof ORPCError) {
        throw error;
      }
      const message =
        error instanceof Error
          ? error.message
          : "Failed to generate presigned upload URL";
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message,
      });
    }
  });

export const mediaRouter = {
  generatePresignedUrl: generateMediaPresignedUrl,
  generateMediaPresignedUrl,
};
