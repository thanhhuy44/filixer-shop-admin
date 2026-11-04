/**
 * Media upload — TASK-2.4 wiring, shared by products and banners (TASK-9.4d).
 *
 * Flow is fixed by the server contract agreed on 2026-10-29:
 *   1. compress in the browser (WebP 85%, 2000px) — done by the caller
 *   2. ask the server for a **presigned POST** for the *compressed* file, so the
 *      policy's `Content-Type` condition matches what we will send
 *   3. POST the FormData with every returned field and `file` **last** (S3
 *      requires the file part to be last)
 *
 * The `presign` call is injected so this module stays pure and testable without
 * the oRPC client or a network. Wiring it to `orpc.media.*` is a one-liner at
 * the call site once the procedure is on nightly.
 */

export interface PresignedPost {
  readonly uploadUrl: string;
  readonly fields: Readonly<Record<string, string>>;
  readonly fileUrl: string;
  readonly contentType: string;
  readonly expiresInSeconds: number;
}

export interface PresignRequest {
  readonly fileName: string;
  readonly contentType: string;
  readonly sizeBytes: number;
}

export type PresignFn = (request: PresignRequest) => Promise<PresignedPost>;

export interface UploadMediaOptions {
  readonly file: File;
  readonly presign: PresignFn;
  /** Injected for tests; defaults to the global fetch. */
  readonly fetchImpl?: typeof fetch;
}

export class MediaUploadError extends Error {
  readonly code: "content_type_mismatch" | "upload_failed";

  constructor(
    code: "content_type_mismatch" | "upload_failed",
    message: string,
  ) {
    super(message);
    this.name = "MediaUploadError";
    this.code = code;
  }
}

/**
 * Field order matters: S3 ignores (and rejects) fields that come after `file`,
 * so every policy field is appended first and the file part is appended last.
 */
export const buildUploadForm = (
  fields: Readonly<Record<string, string>>,
  file: File,
): FormData => {
  const form = new FormData();

  for (const [name, value] of Object.entries(fields)) {
    form.append(name, value);
  }

  form.append("file", file);

  return form;
};

/**
 * Uploads one already-compressed file and resolves with the public URL.
 *
 * No `Content-Type` header is set on the request on purpose: the browser must
 * add the multipart boundary itself, and the policy checks the `Content-Type`
 * of the file part, not of the request.
 */
export const uploadMedia = async ({
  file,
  presign,
  fetchImpl = fetch,
}: UploadMediaOptions): Promise<string> => {
  const presigned = await presign({
    fileName: file.name,
    contentType: file.type,
    sizeBytes: file.size,
  });

  if (presigned.contentType !== file.type) {
    throw new MediaUploadError(
      "content_type_mismatch",
      `presigned policy expects ${presigned.contentType} but the file is ${file.type}`,
    );
  }

  const response = await fetchImpl(presigned.uploadUrl, {
    method: "POST",
    body: buildUploadForm(presigned.fields, file),
  });

  if (!response.ok) {
    throw new MediaUploadError(
      "upload_failed",
      `S3 rejected the upload with ${response.status}`,
    );
  }

  return presigned.fileUrl;
};
