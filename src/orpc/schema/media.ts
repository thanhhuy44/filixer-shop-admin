import { z } from "zod";

/**
 * Media library contract (M1, 2026-11-11).
 *
 * Added next to the presign schemas, not moved into `product.ts`: those predate
 * the media library and keep their exports for the existing call sites. The
 * canonical reference for FE is `be/api.md`.
 */

export const MediaScopeSchema = z.enum(["product", "collection", "banner"]);
export type MediaScopeInput = z.infer<typeof MediaScopeSchema>;

export const ListMediaObjectsInputSchema = z.object({
  scope: MediaScopeSchema.default("product"),
  /** Opaque `NextContinuationToken` from the previous page. */
  cursor: z.string().min(1).max(2048).optional(),
  limit: z.number().int().min(1).max(200).default(60),
});
export type ListMediaObjectsInput = z.infer<typeof ListMediaObjectsInputSchema>;

export const MediaObjectSchema = z.object({
  /** Bucket key, relative to the bucket root. */
  key: z.string(),
  /** Public URL, byte-for-byte what the upload procedure stored in the DB. */
  url: z.url(),
  /** Last path segment, e.g. `<uuid>-photo.webp`. Display only. */
  name: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  /** ISO timestamp; null when S3 omits it. */
  lastModified: z.string().nullable(),
});
export type MediaObject = z.infer<typeof MediaObjectSchema>;

export const ListMediaObjectsOutputSchema = z.object({
  items: z.array(MediaObjectSchema),
  nextCursor: z.string().nullable(),
});
export type ListMediaObjectsOutput = z.infer<
  typeof ListMediaObjectsOutputSchema
>;

export const DeleteMediaObjectInputSchema = z.object({
  /** The public URL exactly as stored in the form/database — never a bare key. */
  url: z.url().max(2048),
});
export type DeleteMediaObjectInput = z.infer<
  typeof DeleteMediaObjectInputSchema
>;

export const MediaReferenceSchema = z.object({
  type: z.enum(["product", "collection", "banner"]),
  table: z.enum(["product_media", "collections", "campaign_banners"]),
  field: z.string(),
  id: z.string(),
  label: z.string(),
});
export type MediaReferenceOutput = z.infer<typeof MediaReferenceSchema>;

export const DeleteMediaObjectOutputSchema = z.object({
  key: z.string(),
  deleted: z.literal(true),
});
export type DeleteMediaObjectOutput = z.infer<
  typeof DeleteMediaObjectOutputSchema
>;
