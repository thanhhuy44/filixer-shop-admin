import {
  MAX_IMAGE_DIMENSION,
  planCompression,
  WEBP_QUALITY,
} from "../../editor-model";

/**
 * Client-side pre-upload compression (spec §5): decode, downscale to 2000px on
 * the long edge and re-encode as WebP 85% before the file ever leaves the
 * browser. Runs only in the browser (createImageBitmap + canvas.toBlob), which
 * is why the pure sizing step lives in `editor-model.ts` and is unit tested.
 */

export const compressImageFile = async (file: File): Promise<File> => {
  const bitmap = await createImageBitmap(file);
  const { width, height } = planCompression(bitmap.width, bitmap.height);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");

  if (!context) {
    bitmap.close();
    return file;
  }

  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), "image/webp", WEBP_QUALITY);
  });

  if (!blob) return file;

  const baseName = file.name.replace(/\.[^.]+$/, "");

  return new File([blob], `${baseName}.webp`, { type: "image/webp" });
};

export const MAX_DIMENSION_HINT = MAX_IMAGE_DIMENSION;
