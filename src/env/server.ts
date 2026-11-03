import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/**
 * Server-only environment contract.
 *
 * Read exclusively from `process.env`: server secrets must never be resolved
 * through Vite's `import.meta.env`, otherwise they can leak into the client
 * bundle. Validation runs at import time, so a missing mandatory variable
 * fails the boot with a descriptive Zod error instead of a silent `undefined`.
 *
 * @see https://env.t3.gg/docs/core - "split your schemas into two files"
 */
export const serverEnv = createEnv({
  isServer: true,
  server: {
    // Mandatory: database and authentication
    DATABASE_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    PORT: z.coerce.number().int().positive().default(3000),

    // Object storage (media). Optional until the catalog media phase lands;
    // features that need storage call `assertStorageEnv()` to fail fast.
    S3_BUCKET: z.string().min(1).optional(),
    S3_REGION: z.string().min(1).optional(),
    S3_ENDPOINT: z.url().optional(),
    S3_ACCESS_KEY_ID: z.string().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),

    // VNPay gateway. Optional until the payments phase lands; the IPN
    // procedure calls `assertVnpayEnv()` before verifying a checksum.
    VNPAY_TMN_CODE: z.string().min(1).optional(),
    VNPAY_HASH_SECRET: z.string().min(1).optional(),
    VNPAY_URL: z.url().optional(),

    // Storefront server-to-server API key (TASK-12.3 / S-3).
    STOREFRONT_API_KEY: z.string().min(32).optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});

const STORAGE_KEYS = [
  "S3_BUCKET",
  "S3_REGION",
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
] as const;

const VNPAY_KEYS = [
  "VNPAY_TMN_CODE",
  "VNPAY_HASH_SECRET",
  "VNPAY_URL",
] as const;

const missingKeys = (keys: ReadonlyArray<string>): Array<string> =>
  keys.filter((key) => !serverEnv[key as keyof typeof serverEnv]);

/** Throws when a feature needs object storage but the S3 contract is incomplete. */
export const assertStorageEnv = (): void => {
  const missing = missingKeys(STORAGE_KEYS);

  if (missing.length > 0) {
    throw new Error(
      `Object storage is not configured. Missing: ${missing.join(", ")}`,
    );
  }
};

/** Throws when the VNPay IPN handler runs without the gateway contract. */
export const assertVnpayEnv = (): void => {
  const missing = missingKeys(VNPAY_KEYS);

  if (missing.length > 0) {
    throw new Error(`VNPay is not configured. Missing: ${missing.join(", ")}`);
  }
};
