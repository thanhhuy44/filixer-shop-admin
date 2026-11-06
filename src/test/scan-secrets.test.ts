import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// @ts-expect-error - testing JS CLI utility in TS test suite
import { runSecretScan } from "../../scripts/scan-secrets.mjs";

describe("Secret Leakage Guard (scripts/scan-secrets.mjs)", () => {
  it("scans output bundle and detects zero secret leakage hits", () => {
    const { hits } = runSecretScan(".output");
    expect(hits).toEqual([]);
  });

  it("passes with zero hits on a clean temporary directory", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "scan-secrets-clean-"));
    try {
      writeFileSync(
        join(tempDir, "bundle.js"),
        `console.log("Safe application code without any secrets");`,
      );
      const { hits } = runSecretScan(tempDir, {
        BETTER_AUTH_SECRET: "mySecretKeyNeverPresentInFile12345",
      });
      expect(hits).toEqual([]);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("detects raw bare secret value leaked into bundle without any variable name", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "scan-secrets-bare-"));
    try {
      const bareSecret = "rawSecretValueWithoutAnyKeyName12345";
      writeFileSync(
        join(tempDir, "chunk.mjs"),
        `export const token = "${bareSecret}";`,
      );
      const { hits } = runSecretScan(tempDir, {
        S3_SECRET_ACCESS_KEY: bareSecret,
      });
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0]).toContain("S3_SECRET_ACCESS_KEY");
      expect(hits[0]).toContain("chunk.mjs");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("detects secret in JSON format as produced by modern bundlers", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "scan-secrets-json-"));
    try {
      const jsonSecret = "databaseSecretStringForTesting9999";
      writeFileSync(
        join(tempDir, "app.json"),
        JSON.stringify({ S3_SECRET_ACCESS_KEY: jsonSecret }),
      );
      const { hits } = runSecretScan(tempDir, {
        S3_SECRET_ACCESS_KEY: jsonSecret,
      });
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0]).toContain("S3_SECRET_ACCESS_KEY");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("detects DATABASE_URL and database password component leaks", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "scan-secrets-db-"));
    try {
      const dbPassword = "superSecureDbPassw0rd999";
      const dbUrl = `postgresql://postgres:${dbPassword}@db.example.com:5432/shop_admin`;
      writeFileSync(join(tempDir, "server.mjs"), `const db = "${dbUrl}";`);
      const { hits } = runSecretScan(tempDir, {
        DATABASE_URL: dbUrl,
      });
      expect(hits.length).toBeGreaterThan(0);
      expect(hits.some((h: string) => h.includes("DATABASE_URL"))).toBe(true);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
