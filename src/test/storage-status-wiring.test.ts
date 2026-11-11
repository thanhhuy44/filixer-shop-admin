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
 * call sites can — and since M3/M5 every upload surface is the shared image
 * field, so this test reads those components.
 */
const COMPONENTS_DIR = join(process.cwd(), "src", "components", "media");

const read = (file: string): string =>
  readFileSync(join(COMPONENTS_DIR, file), "utf-8");

describe("storage status wiring", () => {
  it.each(["image-select.tsx", "image-multi-select.tsx"])(
    "%s takes its upload seam from useMediaUpload",
    (file) => {
      const component = read(file);

      // M3/M5 moved every upload surface into the shared fields, so the guard
      // lives here now — a new screen gets it by using ImageSelect.
      expect(component).toContain("useMediaUpload");
      expect(component).toContain("storageConfigured");
      expect(component).not.toContain("generateMediaPresignedUrl");
      expect(component).not.toContain("uploadMedia(");
    },
  );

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
