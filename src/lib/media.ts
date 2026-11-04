/**
 * Shared media limits and planning helpers (TASK-9.4c).
 *
 * These used to live in the products editor model, which made the upload
 * component depend on a feature it does not belong to: any second caller would
 * have had to import `features/products/editor-model`. Everything here is pure
 * — no canvas, no network — so it can be tested without a browser.
 */

/** Browser-side pre-upload limits (spec §5): WebP, max 2000px, 85% quality. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 2000;
export const WEBP_QUALITY = 0.85;

export const ACCEPTED_IMAGE_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

/**
 * Target dimensions for the client-side downscale, keeping the aspect ratio.
 * Pure so it can be tested without a canvas.
 */
export const planCompression = (
  width: number,
  height: number,
): { width: number; height: number; scale: number } => {
  const longest = Math.max(width, height);

  if (longest <= MAX_IMAGE_DIMENSION) {
    return { width, height, scale: 1 };
  }

  const scale = MAX_IMAGE_DIMENSION / longest;

  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    scale,
  };
};

export const isAcceptedImage = (type: string, size: number): boolean =>
  ACCEPTED_IMAGE_TYPES.includes(type) && size <= MAX_UPLOAD_BYTES;
