import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ALLOWED_IMPORT_MODULES = ["@orpc/contract", "zod"];

/**
 * Validates that contract source code contains strictly pure imports and no server dependencies.
 */
export const validateContractPurity = (
  sourceCode: string,
): { valid: boolean; violations: string[] } => {
  const violations: string[] = [];

  // 1. Check for process.env
  if (sourceCode.includes("process.env")) {
    violations.push("Contains reference to 'process.env'");
  }

  // 2. Check for node:* or forbidden imports
  if (/import\s+.*from\s+['"]node:/.test(sourceCode)) {
    violations.push("Contains reference to 'node:*'");
  }

  // 3. Extract and check all import declarations
  const importRegex =
    /import\s+(?:(?:type\s+)?(?:{[^}]*}|\*\s+as\s+\w+|\w+)\s+from\s+)?['"]([^'"]+)['"]/g;

  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(sourceCode)) !== null) {
    const importSource = match[1];
    if (!importSource) continue;

    const isAllowedPackage = ALLOWED_IMPORT_MODULES.includes(importSource);
    const isPureRelative = importSource.startsWith("./");

    if (!isAllowedPackage && !isPureRelative) {
      violations.push(`Forbidden import: '${importSource}'`);
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
};

describe("Storefront Contract Purity Verification (S-1 / TASK-12.1)", () => {
  const contractPath = resolve(
    process.cwd(),
    "src/orpc/contract/storefront.ts",
  );

  it("verifies src/orpc/contract/storefront.ts is completely pure", () => {
    const content = readFileSync(contractPath, "utf-8");
    const result = validateContractPurity(content);

    expect(result.violations).toEqual([]);
    expect(result.valid).toBe(true);
  });

  describe("Purity Checker Proof: strictly catches impure imports and forbidden node/env globals", () => {
    it("catches forbidden @/db import", () => {
      const impure = `
        import { oc } from "@orpc/contract";
        import { z } from "zod";
        import { db } from "@/db/index.ts";
      `;
      const result = validateContractPurity(impure);
      expect(result.valid).toBe(false);
      expect(result.violations).toContain("Forbidden import: '@/db/index.ts'");
    });

    it("catches forbidden @/env import", () => {
      const impure = `
        import { oc } from "@orpc/contract";
        import { z } from "zod";
        import { serverEnv } from "@/env/server.ts";
      `;
      const result = validateContractPurity(impure);
      expect(result.valid).toBe(false);
      expect(result.violations).toContain(
        "Forbidden import: '@/env/server.ts'",
      );
    });

    it("catches process.env usage", () => {
      const impure = `
        import { oc } from "@orpc/contract";
        import { z } from "zod";
        const key = process.env.STOREFRONT_KEY;
      `;
      const result = validateContractPurity(impure);
      expect(result.valid).toBe(false);
      expect(result.violations).toContain(
        "Contains reference to 'process.env'",
      );
    });

    it("catches node:* module imports", () => {
      const impure = `
        import { oc } from "@orpc/contract";
        import { z } from "zod";
        import { createHmac } from "node:crypto";
      `;
      const result = validateContractPurity(impure);
      expect(result.valid).toBe(false);
      expect(result.violations).toContain("Contains reference to 'node:*'");
    });
  });
});
