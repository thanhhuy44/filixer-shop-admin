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

const findEnvLocalFile = () => {
  const candidates = [
    resolve(process.cwd(), ".env.local"),
    resolve(process.cwd(), "..", ".env.local"),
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

  if (hits.length > 0) {
    console.error(
      `[scan-secrets] ❌ CRITICAL: Found ${hits.length} secret leakage hit(s):`,
    );
    for (const hit of hits) {
      console.error(`  - ${hit}`);
    }
    process.exit(1);
  }

  console.log(
    `[scan-secrets] ✓ PASSED: 0 secret leakage hits found in ${OUTPUT_DIR}.`,
  );
  process.exit(0);
}
