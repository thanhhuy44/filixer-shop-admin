/**
 * Object-storage contract shared by the media procedures (M1, 2026-11-11).
 *
 * Everything here is pure: URL → key conversion, key → scope mapping and the
 * scope RBAC rule. These are the two places where a mistake deletes someone
 * else's image, so they are ordinary functions with unit tests instead of logic
 * buried inside a procedure handler.
 *
 * A key is relative to the bucket root, e.g.
 * `products/<entityId>/<uuid>-<filename>.webp`. The public URL is the presigned
 * POST target plus that key — the same shape `generatePresignedUrl` returns, so
 * a URL read from the database always parses back to the key that produced it.
 */
import { canAccessModule, canMutateCatalog } from "@/orpc/rbac.ts";
import type { StaffRole } from "@/orpc/rbac.ts";

/** Scopes accepted by the media API. Kept 1:1 with the folders on the bucket. */
export const MEDIA_SCOPES = ["product", "collection", "banner"] as const;
export type MediaScope = (typeof MEDIA_SCOPES)[number];

const SCOPE_FOLDER: Record<MediaScope, string> = {
  product: "products",
  collection: "collections",
  banner: "banners",
};

export const folderForMediaScope = (scope: MediaScope): string =>
  SCOPE_FOLDER[scope];

export const mediaScopeForFolder = (folder: string): MediaScope | null => {
  if (folder === "products") return "product";
  if (folder === "collections") return "collection";
  if (folder === "banners") return "banner";

  return null;
};

const UUID_SOURCE =
  "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

/**
 * The ONLY key shape this app ever creates (`buildUploadPolicy`):
 *
 *   <products|collections|banners>/<entityId|general>/<uuid>-<safe-filename>
 *
 * The bucket is Neon object storage with a full-bucket key and no IAM to scope
 * it (DevOps probe, 2026-11-11), so this pattern — not S3 permissions — is the
 * last line of defence before `DeleteObject`. Anything that does not match is
 * refused with the S3 client untouched.
 */
export const MEDIA_KEY_PATTERN = new RegExp(
  `^(?:products|collections|banners)/(?:${UUID_SOURCE}|general)/${UUID_SOURCE}-[A-Za-z0-9._-]+$`,
);

export const isStrictMediaKey = (key: string): boolean =>
  MEDIA_KEY_PATTERN.test(key);

/** The subset of the server env this module needs; never the secret key. */
export interface MediaStorageConfig {
  readonly endpoint?: string | null;
  readonly bucket?: string | null;
  readonly region?: string | null;
}

interface MediaBaseUrl {
  readonly origin: string;
  readonly pathPrefix: string;
}

const stripTrailingSlashes = (value: string): string =>
  value.replace(/\/+$/, "");

/**
 * The canonical public base for keys: path-style, matching what the S3 client
 * (`forcePathStyle: true`) puts in the presigned POST `url`.
 */
export const mediaBaseUrl = (config: MediaStorageConfig): string | null => {
  const bucket = config.bucket?.trim();

  if (!bucket) return null;

  const endpoint = config.endpoint?.trim();

  if (endpoint) {
    return `${stripTrailingSlashes(endpoint)}/${bucket}`;
  }

  const region = config.region?.trim() || "us-east-1";

  return `https://s3.${region}.amazonaws.com/${bucket}`;
};

export const buildMediaUrl = (
  key: string,
  config: MediaStorageConfig,
): string | null => {
  const base = mediaBaseUrl(config);

  if (!base) return null;

  return `${base}/${key.replace(/^\/+/, "")}`;
};

/**
 * Every base a URL may legitimately arrive with: the configured endpoint
 * (path-style), the AWS path-style endpoint, and the virtual-host forms. A URL
 * from any other bucket or host must never be accepted.
 */
const mediaBaseUrls = (config: MediaStorageConfig): MediaBaseUrl[] => {
  const bucket = config.bucket?.trim();

  if (!bucket) return [];

  const region = config.region?.trim() || "us-east-1";
  const endpoint = config.endpoint?.trim();
  const bases: MediaBaseUrl[] = [];

  const addPathStyle = (baseUrl: string): void => {
    try {
      const parsed = new URL(baseUrl);
      const path = stripTrailingSlashes(parsed.pathname);
      bases.push({ origin: parsed.origin, pathPrefix: `${path}/${bucket}` });
    } catch {
      // `assertStorageEnv()` rejects an invalid endpoint before we get here.
    }
  };

  const addVirtualHost = (baseUrl: string): void => {
    try {
      bases.push({ origin: new URL(baseUrl).origin, pathPrefix: "/" });
    } catch {
      // Same as above: the env contract owns URL validity.
    }
  };

  if (endpoint) addPathStyle(endpoint);

  addPathStyle(`https://s3.${region}.amazonaws.com`);
  addPathStyle("https://s3.amazonaws.com");

  addVirtualHost(`https://${bucket}.s3.${region}.amazonaws.com`);
  addVirtualHost(`https://${bucket}.s3.amazonaws.com`);

  if (endpoint) {
    try {
      const parsed = new URL(endpoint);
      addVirtualHost(`${parsed.protocol}//${bucket}.${parsed.host}`);
    } catch {
      // See above.
    }
  }

  return bases;
};

export type MediaKeyError =
  "invalid_url" | "outside_bucket" | "unsupported_prefix" | "invalid_key_shape";

export type MediaKeyParseResult =
  | { readonly ok: true; readonly key: string; readonly scope: MediaScope }
  | { readonly ok: false; readonly reason: MediaKeyError };

/**
 * Turns a public media URL into a bucket key plus the scope it belongs to.
 *
 * The result is validated twice: first as a safe path (no absolute key, no
 * `.`/`..` segment, no empty segment, no backslash, no encoded traversal), then
 * against `MEDIA_KEY_PATTERN`, which pins folder, entity segment and file name
 * to the shape this app actually writes.
 *
 * The caller must already know storage is configured: without a bucket there is
 * no base to strip, and guessing one is how the wrong object gets deleted.
 */
export const parseMediaKeyFromUrl = (
  rawUrl: string,
  config: MediaStorageConfig,
): MediaKeyParseResult => {
  const candidate = rawUrl.trim();

  if (candidate.length === 0) return { ok: false, reason: "invalid_url" };

  let parsed: URL;

  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, reason: "invalid_url" };
  }

  // Query strings and fragments are presentation-only, not part of the key.
  const pathname = parsed.pathname;
  let key: string | null = null;

  for (const base of mediaBaseUrls(config)) {
    if (parsed.origin !== base.origin) continue;

    const prefix =
      base.pathPrefix === "/"
        ? "/"
        : `${stripTrailingSlashes(base.pathPrefix)}/`;

    if (!pathname.startsWith(prefix)) continue;

    key = pathname.slice(prefix.length);
    break;
  }

  if (key === null) return { ok: false, reason: "outside_bucket" };

  let decoded: string;

  try {
    decoded = decodeURIComponent(key);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }

  const normalized = stripTrailingSlashes(decoded);
  const segments = normalized.split("/");

  // A trailing slash addresses a folder marker, not an object: deleting it
  // would silently do nothing while reporting success.
  const isObjectKey = !decoded.endsWith("/");

  const isSafeKey =
    isObjectKey &&
    normalized.length > 0 &&
    !normalized.startsWith("/") &&
    !decoded.includes("\\") &&
    segments.every(
      (segment) => segment !== "" && segment !== "." && segment !== "..",
    );

  if (!isSafeKey) return { ok: false, reason: "invalid_key_shape" };

  const scope = mediaScopeForFolder(segments[0] ?? "");

  if (!scope) return { ok: false, reason: "unsupported_prefix" };

  if (!isStrictMediaKey(normalized)) {
    return { ok: false, reason: "invalid_key_shape" };
  }

  return { ok: true, key: normalized, scope };
};

/**
 * Single decode pass, matching what `parseMediaKeyFromUrl` does to a delete URL.
 *
 * A malformed escape (`%2`, `%zz`) is **not** guessed at: returning `null` keeps
 * the row unmatched, and the guard then refuses the delete on the other side.
 */
const decodeUriOrNull = (value: string): string | null => {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
};

/**
 * The strict key inside a bare value, with or without a leading slash. Returns
 * the original spelling, so a stored key is matched exactly as it is written.
 */
const strictBareKey = (value: string): string | null => {
  if (isStrictMediaKey(value)) return value;

  const withoutLeadingSlash = value.replace(/^\/+/, "");

  return isStrictMediaKey(withoutLeadingSlash) ? withoutLeadingSlash : null;
};

/**
 * Extracts the media key from a URL as stored in the database, ignoring its
 * base.
 *
 * `parseMediaKeyFromUrl` needs the configured bucket base to strip, but a row
 * can legitimately hold a URL from an older base (CDN, renamed endpoint, proxy).
 * The reference check must still recognise that row as the same object, so this
 * finds the first `products|collections|banners` segment in the path and
 * validates the remainder against the exact key shape. Query, fragment and
 * percent-encoding are ignored the same way the parser ignores them.
 */
export const mediaKeyFromStoredUrl = (rawUrl: string): string | null => {
  const candidate = rawUrl.trim();

  if (candidate.length === 0) return null;

  // Legacy rows may store the bare key (no scheme/host) or a rooted path such
  // as `/products/...`; both are still the same object and must be blocked.
  const bareCandidate = candidate.split(/[?#]/)[0] ?? "";

  const rawKey = strictBareKey(bareCandidate);

  if (rawKey) return rawKey;

  /**
   * A row can also store the bare key **percent-encoded** and without a scheme
   * (`products/<id>/<uuid>-photo%2Ewebp`, `products%2F<id>%2F...`). The strict
   * pattern refuses `%`, so before TASK-15.2a this parsed to `null`, the row did
   * not match the parsed delete key, and the 409 guard let the delete through
   * while the image was still in use. Decode once — the same single pass
   * `parseMediaKeyFromUrl` applies to the delete URL — so both sides compare the
   * same key.
   */
  const decoded = decodeUriOrNull(bareCandidate);

  if (decoded !== null) {
    const decodedKey = strictBareKey(decoded);

    if (decodedKey) return decodedKey;
  }

  let parsed: URL;

  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const decodedPathname = decodeUriOrNull(parsed.pathname);

  if (decodedPathname === null) return null;

  const segments = decodedPathname
    .split("/")
    .filter((segment) => segment.length > 0);

  const folderIndex = segments.findIndex(
    (segment) => mediaScopeForFolder(segment) !== null,
  );

  if (folderIndex === -1) return null;

  const key = segments.slice(folderIndex).join("/");

  return isStrictMediaKey(key) ? key : null;
};

/**
 * Who may upload/delete in a scope. Catalog images follow catalog write;
 * campaign banners follow the campaigns module. Shared with the presign
 * procedure so upload and delete can never drift apart.
 */
export const canAccessMediaScope = (
  role: StaffRole,
  scope: MediaScope,
): boolean =>
  scope === "banner"
    ? canAccessModule(role, "campaigns")
    : canMutateCatalog(role);

/** Cheap pre-check for delete: can this role write to any media scope at all? */
export const canWriteAnyMedia = (role: StaffRole): boolean =>
  MEDIA_SCOPES.some((scope) => canAccessMediaScope(role, scope));

export const mediaScopeDeniedMessage = (
  role: StaffRole,
  scope: MediaScope,
): string =>
  scope === "banner"
    ? `Role '${role}' is not authorized to access module 'campaigns'`
    : `Role '${role}' has view-only access to catalog`;

export interface DatedMediaObject {
  readonly lastModified: string | null;
}

/**
 * S3 lists objects by key, not by date, so "newest first" is only guaranteed
 * within one page. Documented in `be/api.md`; the UI's "load more" follows the
 * cursor, not this order.
 */
export const compareMediaObjectsNewestFirst = (
  a: DatedMediaObject,
  b: DatedMediaObject,
): number => {
  const time = (value: string | null): number => {
    if (!value) return 0;

    const parsed = Date.parse(value);

    return Number.isNaN(parsed) ? 0 : parsed;
  };

  return time(b.lastModified) - time(a.lastModified);
};

/** `products/<entityId>/<uuid>-<filename>` → `<uuid>-<filename>`. */
export const mediaObjectName = (key: string): string => {
  const segments = key.split("/").filter((segment) => segment.length > 0);

  return segments.at(-1) ?? key;
};
