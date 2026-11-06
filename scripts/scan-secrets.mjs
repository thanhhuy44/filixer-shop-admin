import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OUTPUT_DIR = ".output";
export const FORBIDDEN_SECRET_NAMES = [
  "S3_SECRET_ACCESS_KEY",
  "S3_ACCESS_KEY_ID",
  "BETTER_AUTH_SECRET",
  "VNPAY_HASH_SECRET",
  "DATABASE_URL",
  "STOREFRONT_API_KEY",
];

const parseEnvFile = (filePath) => {
  const map = new Map();
  try {
    if (!existsSync(filePath)) return map;
    const content = readFileSync(filePath, "utf-8");
    for (const rawLine of content.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (val) {
        map.set(key, val);
      }
    }
  } catch {
    // Ignore read errors
  }
  return map;
};

/**
 * `.env.local` lives at the root of the *main* checkout, but `verify` runs in
 * whatever worktree the branch was opened in (`.wt/<task>`, `.worktrees/<name>`,
 * `.qc-wt-*`). Walking up a fixed number of parents misses all of those, and a
 * silent miss is worse than no guard: the scan then says PASSED because there was
 * nothing to look for. Ask git where the shared object store is instead — its
 * parent is the main checkout, whatever the worktree layout.
 */
export const mainCheckoutRoot = () => {
  try {
    const commonDir = execFileSync(
      "git",
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();

    if (commonDir === "") return null;

    // `/repo/.git` → `/repo`; the worktree's own git dir never has .env.local.
    return dirname(commonDir);
  } catch {
    return null;
  }
};

export const findEnvLocalFile = () => {
  const root = mainCheckoutRoot();
  const candidates = [
    resolve(process.cwd(), ".env.local"),
    resolve(process.cwd(), "..", ".env.local"),
    ...(root === null ? [] : [resolve(root, ".env.local")]),
    resolve(dirname(fileURLToPath(import.meta.url)), "..", ".env.local"),
    resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", ".env.local"),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
};

export const collectSecretsToScan = (customSecrets = null) => {
  if (customSecrets) {
    const list = [];
    for (const [name, val] of Object.entries(customSecrets)) {
      if (typeof val === "string" && val.length >= 8) {
        list.push({ name, value: val });
      }
    }
    return list;
  }

  const secretsMap = new Map();

  // 1. Prioritize process.env (CI / production runtime)
  for (const name of FORBIDDEN_SECRET_NAMES) {
    const val = process.env[name];
    if (val && typeof val === "string" && val.trim().length >= 8) {
      secretsMap.set(name, val.trim());
    }
  }

  // 2. Fallback to .env.local (local dev / test runs)
  const envLocalPath = findEnvLocalFile();
  if (envLocalPath) {
    const localEnvMap = parseEnvFile(envLocalPath);
    for (const name of FORBIDDEN_SECRET_NAMES) {
      if (!secretsMap.has(name) && localEnvMap.has(name)) {
        const val = localEnvMap.get(name);
        if (val && val.length >= 8) {
          secretsMap.set(name, val);
        }
      }
    }
  }

  const collected = [];
  for (const [name, value] of secretsMap.entries()) {
    collected.push({ name, value });
  }

  return collected;
};

const scanDirectory = (dir) => {
  const files = [];
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const fullPath = join(dir, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        files.push(...scanDirectory(fullPath));
      } else {
        files.push(fullPath);
      }
    }
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return [];
    }
    throw err;
  }
  return files;
};

export const runSecretScan = (target = OUTPUT_DIR, customSecrets = null) => {
  const dir = typeof target === "string" ? target : (target?.dir ?? OUTPUT_DIR);
  const secrets =
    customSecrets ?? (typeof target === "object" ? target?.secrets : null);

  const secretsToScan = collectSecretsToScan(secrets);
  const files = scanDirectory(dir);
  const hits = [];

  for (const file of files) {
    // Only inspect text / JS / JSON / CSS artifacts
    if (!/\.(js|mjs|cjs|json|html|css|txt)$/i.test(file)) {
      continue;
    }

    const content = readFileSync(file, "utf-8");

    // 1. Primary check: direct substring search for actual secret values
    for (const { name, value } of secretsToScan) {
      if (content.includes(value)) {
        hits.push(`File ${file} contains raw secret value for ${name}`);
      }
    }

    // 2. Secondary check: pattern match for assignment or JSON key-value
    for (const secretName of FORBIDDEN_SECRET_NAMES) {
      const pattern = new RegExp(
        `["']?${secretName}["']?\\s*[:=]\\s*["'][^"'\r\n\\s]{8,}["']`,
        "g",
      );
      if (pattern.test(content)) {
        const hitMsg = `File ${file} contains assignment/JSON pattern for ${secretName}`;
        if (!hits.includes(hitMsg)) {
          hits.push(hitMsg);
        }
      }
    }
  }

  return {
    totalFiles: files.length,
    hits,
    activeSecretsScanned: secretsToScan.length,
    /**
     * False when there was no secret value to look for. An empty `hits` means
     * nothing only if this is true — that distinction is the whole point of the
     * field, so callers must read it instead of trusting `hits.length === 0`.
     */
    verified: secretsToScan.length > 0,
  };
};

const isCliExecution = () => {
  const currentFile = import.meta.url;
  const processArg = process.argv[1];
  if (!processArg) return false;
  return (
    currentFile.endsWith("scan-secrets.mjs") &&
    (processArg.endsWith("scan-secrets.mjs") ||
      processArg.includes("scan-secrets"))
  );
};

/**
 * What the gate is allowed to conclude, split out so it can be tested without
 * spawning a process: `leak` fails, `unverified` fails (a scan that looked for
 * nothing must never read as green), `passed` is the only success.
 */
export const decideScanOutcome = ({
  hits,
  activeSecretsScanned,
  allowUnverified = false,
}) => {
  if (hits.length > 0) return "leak";
  if (activeSecretsScanned === 0)
    return allowUnverified ? "skipped" : "unverified";
  return "passed";
};

if (isCliExecution()) {
  console.log(
    `[scan-secrets] Scanning ${OUTPUT_DIR} for forbidden secret values...`,
  );
  const { totalFiles, hits, activeSecretsScanned } = runSecretScan();

  if (totalFiles === 0) {
    console.warn(
      `[scan-secrets] Warning: No files scanned in ${OUTPUT_DIR}. Make sure 'bun run build' has run.`,
    );
  } else {
    console.log(
      `[scan-secrets] Scanned ${totalFiles} files in ${OUTPUT_DIR} against ${activeSecretsScanned} active secrets.`,
    );
  }

  const outcome = decideScanOutcome({
    hits,
    activeSecretsScanned,
    allowUnverified: process.env.ALLOW_UNSCANNED_SECRETS === "1",
  });

  if (outcome === "leak") {
    console.error(
      `[scan-secrets] ❌ CRITICAL: Found ${hits.length} secret leakage hit(s):`,
    );
    for (const hit of hits) {
      console.error(`  - ${hit}`);
    }
    process.exit(1);
  }

  if (outcome === "unverified") {
    console.error(
      `[scan-secrets] ❌ SKIPPED: no secret values available to scan for — this scan verified NOTHING.`,
    );
    console.error(
      `[scan-secrets]    No ${FORBIDDEN_SECRET_NAMES.join(", ")} in the environment, and no .env.local found.`,
    );
    console.error(
      `[scan-secrets]    Set them, or set ALLOW_UNSCANNED_SECRETS=1 to accept an unverified scan.`,
    );
    process.exit(1);
  }

  if (outcome === "skipped") {
    console.warn(
      `[scan-secrets] ⚠ SKIPPED: no secret values available (ALLOW_UNSCANNED_SECRETS=1). Nothing was verified.`,
    );
    process.exit(0);
  }

  console.log(
    `[scan-secrets] ✓ PASSED: ${activeSecretsScanned} secret value(s) absent from ${totalFiles} file(s) in ${OUTPUT_DIR}.`,
  );
  process.exit(0);
}
