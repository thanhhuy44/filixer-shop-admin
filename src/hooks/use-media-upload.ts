import { useQuery } from "@tanstack/react-query";

import { uploadMedia } from "@/lib/media-upload";
import type { PresignedPost, PresignRequest } from "@/lib/media-upload";
import { client, orpc } from "@/orpc/client";

export interface MediaUploadHandle {
  /**
   * The upload seam to hand to a form. `undefined` while the storage status is
   * loading or when object storage is not configured: the controls that call it
   * are then disabled with an explanation, instead of letting the user fill in
   * the whole form and take a 500 from `assertStorageEnv()` on submit (BUG-1).
   */
  readonly upload: ((file: File) => Promise<string>) | undefined;
  /** `undefined` while the status query is loading — never guess it. */
  readonly storageConfigured: boolean | undefined;
  /** Names of the missing environment keys, never their values. */
  readonly missingStorageKeys: readonly string[];
}

export type PresignScope = "product" | "collection" | "banner";

export interface UseMediaUploadOptions {
  /**
   * Owning record id. When present the upload lands in
   * `<folder>/<entityId>/…`; when absent the presign falls back to `general`
   * (collection/banner) or `productId` (product), exactly as before.
   */
  readonly entityId?: string;
}

/**
 * One source of truth for "may this screen upload an image right now?".
 *
 * `media.getStorageStatus` returns only key names, so it is safe to call from
 * the browser. Reading it here — rather than in each route — keeps every upload
 * surface (product media, campaign banners) on the same rule, so a new surface
 * cannot forget the check.
 */
export const useMediaUpload = (
  scope: PresignScope = "product",
  options: UseMediaUploadOptions = {},
): MediaUploadHandle => {
  const status = useQuery(orpc.media.getStorageStatus.queryOptions());

  const configured = status.data?.configured;
  const missingStorageKeys = status.data?.missing ?? [];
  const entityId = options.entityId;

  const presign = async (input: PresignRequest): Promise<PresignedPost> =>
    client.media.generateMediaPresignedUrl({
      filename: input.fileName,
      contentType: input.contentType as
        "image/jpeg" | "image/png" | "image/webp",
      sizeBytes: input.sizeBytes,
      scope,
      ...(entityId ? { entityId } : {}),
    });

  const upload = (file: File): Promise<string> =>
    uploadMedia({ file, presign });

  return {
    // Fail closed while the status is unknown: a disabled control that explains
    // itself beats a form the user fills in for nothing.
    upload: configured === true ? upload : undefined,
    storageConfigured: configured,
    missingStorageKeys,
  };
};
