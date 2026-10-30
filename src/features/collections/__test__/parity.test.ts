import { describe, expect, it } from "vitest";

import {
  CollectionRuleColumnSchema,
  CollectionRuleRelationSchema,
  CollectionRulesMatchPolicySchema,
  CollectionTypeSchema,
  VALID_RELATIONS_BY_COLUMN,
} from "@/orpc/schema/collection";

import {
  RELATIONS_BY_COLUMN,
  RULE_COLUMNS,
  RULE_RELATIONS,
  RULES_MATCH_POLICIES,
} from "../editor-model";

/**
 * Parity guard, required by the review: the editor keeps its own ordered copies
 * of these unions (a presentation choice — `price` lists the numeric operators
 * first), and this test fails the moment the server contract moves without the
 * UI following.
 *
 * Comparison is by sorted set, so declaration order is free; the ordering the UI
 * actually renders is pinned separately in `editor-model.test.ts`.
 */

const sorted = (values: readonly string[]): string[] => [...values].sort();

describe("editor model matches the server contract", () => {
  it("declares the same rule columns as the schema", () => {
    expect(sorted(RULE_COLUMNS)).toEqual(
      sorted(CollectionRuleColumnSchema.options),
    );
  });

  it("declares the same rule relations as the schema", () => {
    expect(sorted(RULE_RELATIONS)).toEqual(
      sorted(CollectionRuleRelationSchema.options),
    );
  });

  it("declares the same match policies as the schema", () => {
    expect(sorted(RULES_MATCH_POLICIES)).toEqual(
      sorted(CollectionRulesMatchPolicySchema.options),
    );
  });

  it("uses the same collection types as the schema", () => {
    expect(sorted(["manual", "smart"])).toEqual(
      sorted(CollectionTypeSchema.options),
    );
  });

  it("allows exactly the same relations per column as the server enforces", () => {
    expect(Object.keys(RELATIONS_BY_COLUMN).sort()).toEqual(
      Object.keys(VALID_RELATIONS_BY_COLUMN).sort(),
    );

    for (const column of CollectionRuleColumnSchema.options) {
      expect(
        sorted(RELATIONS_BY_COLUMN[column]),
        `relations for ${column}`,
      ).toEqual(sorted(VALID_RELATIONS_BY_COLUMN[column]));
    }
  });
});
