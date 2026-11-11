import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Structural guard for the storage-status wire (QC, #174).
 *
 * `media.getStorageStatus` shipped with a procedure and a passing unit test but
 * no caller, so the guard it was supposed to give did not exist: a deploy with a
 * missing `S3_*` variable still let the operator fill in the product form and
 * take a 500 on submit. A unit test on the hook cannot catch that — only the
 * call sites can — so this test reads the routes themselves.
 */
const ROUTES_DIR = join(process.cwd(), "src", "routes");

/** Every route that hands an upload seam to a screen. */
const UPLOAD_ROUTES = [
  "_authed.admin.products_.new.tsx",
  "_authed.admin.products_.$productId.tsx",
] as const;

const read = (file: string): string =>
  readFileSync(join(ROUTES_DIR, file), "utf-8");

describe("storage status wiring", () => {
  it.each(UPLOAD_ROUTES)(
    "%s takes its upload seam from useMediaUpload",
    (file) => {
      const source = read(file);

      expect(source).toContain("useMediaUpload");
      expect(source).toMatch(/useMediaUpload\(/);
    },
  );

  it.each(UPLOAD_ROUTES)(
    "%s never calls the presign procedure on its own",
    (file) => {
      const source = read(file);

      // A second, unguarded path back to the presign is exactly how the guard
      // gets bypassed on the next screen somebody adds.
      expect(source).not.toContain("generateMediaPresignedUrl");
      expect(source).not.toContain("uploadMedia(");
    },
  );

  it("keeps the shared ImageSelect on the same storage seam it was given", () => {
    const component = readFileSync(
      join(process.cwd(), "src", "components", "media", "image-select.tsx"),
      "utf-8",
    );

    // M3 moved banner + collection uploads into this component, so the guard
    // has to live here now — a new screen gets it by using ImageSelect.
    expect(component).toContain("useMediaUpload");
    expect(component).toContain("storageConfigured");
    expect(component).not.toContain("generateMediaPresignedUrl");
    expect(component).not.toContain("uploadMedia(");
  });

  it("exposes the status through the procedure, not a hard-coded answer", () => {
    const hook = readFileSync(
      join(process.cwd(), "src", "hooks", "use-media-upload.ts"),
      "utf-8",
    );

    expect(hook).toContain("getStorageStatus");
    // Fail closed: only an explicit `true` may hand out an upload seam.
    expect(hook).toContain("configured === true");
  });
});
