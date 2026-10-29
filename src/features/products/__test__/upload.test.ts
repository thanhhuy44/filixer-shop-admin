import { describe, expect, it, vi } from "vitest";

import type { PresignedPost } from "../upload";
import {
  buildUploadForm,
  MediaUploadError,
  uploadProductMedia,
} from "../upload";

const FILE = new File(["binary"], "ao-thun.webp", { type: "image/webp" });

const PRESIGNED: PresignedPost = {
  uploadUrl: "https://storage.example/bucket",
  fields: {
    key: "products/p1/abc.webp",
    policy: "cG9saWN5",
    "x-amz-signature": "sig",
    "Content-Type": "image/webp",
  },
  fileUrl: "https://storage.example/bucket/products/p1/abc.webp",
  contentType: "image/webp",
  expiresInSeconds: 300,
};

const okResponse = (): Response =>
  ({ ok: true, status: 204 }) as unknown as Response;

describe("buildUploadForm", () => {
  it("appends every policy field first and the file part last", () => {
    const form = buildUploadForm(PRESIGNED.fields, FILE);
    const names = [...form.keys()];

    expect(names).toEqual([
      "key",
      "policy",
      "x-amz-signature",
      "Content-Type",
      "file",
    ]);
    expect(form.get("key")).toBe("products/p1/abc.webp");
    expect(form.get("file")).toBe(FILE);
  });
});

describe("uploadProductMedia", () => {
  it("presigns the compressed file's own type and size", async () => {
    const presign = vi.fn(async () => PRESIGNED);
    const fetchImpl = vi.fn(async () => okResponse());

    await uploadProductMedia({
      file: FILE,
      presign,
      fetchImpl,
    });

    expect(presign).toHaveBeenCalledWith({
      fileName: "ao-thun.webp",
      contentType: "image/webp",
      sizeBytes: FILE.size,
    });
  });

  it("POSTs multipart form data and returns the file URL", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => okResponse());

    const url = await uploadProductMedia({
      file: FILE,
      presign: async () => PRESIGNED,
      fetchImpl,
    });

    expect(url).toBe(PRESIGNED.fileUrl);

    const [requestUrl, init] = fetchImpl.mock.calls[0] ?? [];

    expect(requestUrl).toBe(PRESIGNED.uploadUrl);
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeInstanceOf(FormData);
    // No manual Content-Type: the browser must add the multipart boundary.
    expect(init?.headers).toBeUndefined();
  });

  it("refuses to upload when the policy content type does not match the file", async () => {
    const fetchImpl = vi.fn(async () => okResponse());

    await expect(
      uploadProductMedia({
        file: FILE,
        presign: async () => ({ ...PRESIGNED, contentType: "image/png" }),
        fetchImpl,
      }),
    ).rejects.toMatchObject({ code: "content_type_mismatch" });

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("surfaces an S3 rejection as upload_failed", async () => {
    const fetchImpl = vi.fn(
      async () => ({ ok: false, status: 403 }) as unknown as Response,
    );

    await expect(
      uploadProductMedia({
        file: FILE,
        presign: async () => PRESIGNED,
        fetchImpl,
      }),
    ).rejects.toBeInstanceOf(MediaUploadError);
  });
});
