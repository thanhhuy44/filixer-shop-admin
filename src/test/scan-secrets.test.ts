import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  decideScanOutcome,
  findEnvLocalFile,
  mainCheckoutRoot,
  runSecretScan,
} from "../../scripts/scan-secrets.mjs";

describe("Secret Leakage Guard (scripts/scan-secrets.mjs)", () => {
  it("scans output bundle and detects zero secret leakage hits", () => {
    const { hits } = runSecretScan(".output");
    expect(hits).toEqual([]);
  });

  it("refuses to call a scan with no secret value a pass", () => {
    // The first version of this guard reported PASSED while looking for nothing:
    // it was green because it was blind. An empty `hits` array only means
    // something when `verified` is true, and the CLI exits non-zero otherwise.
    const tempDir = mkdtempSync(join(tmpdir(), "scan-secrets-nothing-"));
    try {
      writeFileSync(join(tempDir, "bundle.js"), `console.log("clean");`);

      const { hits, activeSecretsScanned, verified } = runSecretScan(
        tempDir,
        {},
      );

      expect(hits).toEqual([]);
      expect(activeSecretsScanned).toBe(0);
      expect(verified).toBe(false);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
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
      expect(hits.some((hit) => hit.includes("DATABASE_URL"))).toBe(true);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe("scan outcome never certifies a blind scan", () => {
  it("fails on a leak", () => {
    expect(decideScanOutcome({ hits: ["x"], activeSecretsScanned: 3 })).toBe(
      "leak",
    );
  });

  it("fails when there was nothing to look for", () => {
    // The bug QC caught: exit 0 printed `PASSED` while `activeSecretsScanned`
    // was 0, because the worktree had no .env.local to read.
    expect(decideScanOutcome({ hits: [], activeSecretsScanned: 0 })).toBe(
      "unverified",
    );
  });

  it("passes only when a real secret was actually searched for", () => {
    expect(decideScanOutcome({ hits: [], activeSecretsScanned: 4 })).toBe(
      "passed",
    );
  });

  it("lets an explicit escape hatch accept an unverified scan", () => {
    expect(
      decideScanOutcome({
        hits: [],
        activeSecretsScanned: 0,
        allowUnverified: true,
      }),
    ).toBe("skipped");
  });
});

describe("env.local lookup from a worktree", () => {
  it("resolves the main checkout, not a fixed number of parent folders", () => {
    // `verify` runs inside `.wt/<task>`, `.worktrees/<name>` or `.qc-wt-*`, all
    // deeper or differently laid out than the script assumed; walking up two
    // folders found nothing there, which is how the scan went blind.
    const root = mainCheckoutRoot();

    expect(root).not.toBeNull();
    expect(root).not.toContain(".wt");
    expect(root).not.toContain(".worktrees");
  });

  it("finds an .env.local for the scan to read", () => {
    // Present in this checkout; if it is ever missing, the scan now fails loudly
    // instead of reporting a pass it did not earn.
    expect(findEnvLocalFile()).not.toBeNull();
  });
});
