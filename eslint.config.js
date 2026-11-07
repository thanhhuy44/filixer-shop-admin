//  @ts-check
import { tanstackConfig } from "@tanstack/eslint-config";

export default [
  ...tanstackConfig,
  {
    rules: {
      "import/no-cycle": "off",
      "import/order": "off",
      "sort-imports": "off",
      "@typescript-eslint/array-type": "off",
      "@typescript-eslint/require-await": "off",
      "pnpm/json-enforce-catalog": "off",
    },
  },
  {
    files: [
      "src/features/**/*.{ts,tsx}",
      "src/components/**/*.{ts,tsx}",
      "src/routes/**/*.{ts,tsx}",
    ],
    ignores: ["src/features/**/__test__/**", "src/components/**/__test__/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/db/schema",
              message: "server-only; import type if you truly need the shape",
              allowTypeImports: true,
            },
            {
              name: "@/db/schema.ts",
              message: "server-only; import type if you truly need the shape",
              allowTypeImports: true,
            },
          ],
          patterns: [
            {
              group: ["@/db/*", "@/orpc/router/*"],
              message: "client code must not import server-only modules",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  {
    ignores: [
      "eslint.config.js",
      "prettier.config.js",
      ".tmp/**",
      "coverage/**",
      "drizzle/**",
      ".wt/**",
      "dist/**",
      ".output/**",
    ],
  },
];
