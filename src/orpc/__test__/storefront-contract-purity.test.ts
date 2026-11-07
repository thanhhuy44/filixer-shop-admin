import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ALLOWED_IMPORT_MODULES = ["@orpc/contract", "zod"];

/**
 * Validates that contract source code contains strictly pure imports and no server dependencies.
 * Uses TypeScript AST traversal to strictly catch:
 * 1. Static imports (`import ... from '...'`)
 * 2. Re-exports (`export ... from '...'`)
 * 3. Dynamic imports (`import('...')`)
 * 4. Node.js built-ins (`node:*`)
 * 5. Environment variable references (`process.env`)
 */
export const validateContractPurity = (
  sourceCode: string,
): { valid: boolean; violations: string[] } => {
  const violations: string[] = [];

  // 1. Check for process.env
  if (sourceCode.includes("process.env")) {
    violations.push("Contains reference to 'process.env'");
  }

  // Parse TypeScript AST
  const sourceFile = ts.createSourceFile(
    "contract.ts",
    sourceCode,
    ts.ScriptTarget.Latest,
    true,
  );

  const checkSpecifier = (
    moduleSpecifier: ts.Expression | undefined,
    kind: string,
  ) => {
    if (!moduleSpecifier || !ts.isStringLiteral(moduleSpecifier)) {
      violations.push(`Unknown ${kind} specifier`);
      return;
    }

    const text = moduleSpecifier.text;
    if (text.startsWith("node:")) {
      violations.push(`Forbidden node module: '${text}'`);
      return;
    }

    const isAllowedPackage = ALLOWED_IMPORT_MODULES.includes(text);
    const isPureRelative = text.startsWith("./");

    if (!isAllowedPackage && !isPureRelative) {
      violations.push(`Forbidden ${kind}: '${text}'`);
    }
  };

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) {
      checkSpecifier(node.moduleSpecifier, "import");
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      checkSpecifier(node.moduleSpecifier, "export from");
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      checkSpecifier(node.arguments[0], "dynamic import");
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);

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
      expect(result.violations).toContain(
        "Forbidden node module: 'node:crypto'",
      );
    });

    it("catches forbidden re-export from @/db", () => {
      const impure = `
        import { oc } from "@orpc/contract";
        import { z } from "zod";
        export { db } from "@/db/index.ts";
      `;
      const result = validateContractPurity(impure);
      expect(result.valid).toBe(false);
      expect(result.violations).toContain(
        "Forbidden export from: '@/db/index.ts'",
      );
    });

    it("catches forbidden dynamic import of @/db", () => {
      const impure = `
        import { oc } from "@orpc/contract";
        import { z } from "zod";
        const getDb = async () => await import("@/db/index.ts");
      `;
      const result = validateContractPurity(impure);
      expect(result.valid).toBe(false);
      expect(result.violations).toContain(
        "Forbidden dynamic import: '@/db/index.ts'",
      );
    });
  });
});
