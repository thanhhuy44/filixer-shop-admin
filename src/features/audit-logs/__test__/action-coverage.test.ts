import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../schema";

/**
 * Guard for the one mirror this feature cannot import.
 *
 * The router records audit rows with **string literals** at each call site
 * (`action: "order.refund"`, `entityType: "order"`) — there is no exported
 * constant to import, so `AUDIT_ACTIONS` and the `audit.action.*` dictionaries
 * are copies. Copies rot: the day a sixteenth action is recorded and nobody
 * adds its label, the screen shows the raw key `audit.action.…` and the filter
 * menu silently loses that option.
 *
 * This test reads the source files (like `src/i18n/__test__/locales.test.ts`
 * reads the bundles) and fails in both directions:
 *
 * - a literal the menu cannot filter  → recorded but unreachable;
 * - a menu entry nothing records      → an option that returns zero rows forever.
 *
 * It is a source scan, not a runtime check: it needs no database and no router
 * harness, and it fails at the moment the drift is introduced.
 */

const ROOT = process.cwd();
const ROUTER_DIR = join(ROOT, "src", "orpc", "router");
const LOCALES_DIR = join(ROOT, "src", "i18n", "locales");

const ACTION_LITERAL = /action:\s*"([a-z_.]+)"/g;
const ENTITY_LITERAL = /entityType:\s*"([a-z_.]+)"/g;

const routerSources = (): string[] =>
  readdirSync(ROUTER_DIR)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => readFileSync(join(ROUTER_DIR, name), "utf8"));

const collect = (pattern: RegExp): Set<string> => {
  const found = new Set<string>();

  for (const source of routerSources()) {
    for (const match of source.matchAll(pattern)) {
      // Group 1 is mandatory in both patterns, so it is always a string.
      found.add(match[1]);
    }
  }

  return found;
};

const flattenKeys = (node: Record<string, unknown>, prefix = ""): string[] =>
  Object.entries(node).flatMap(([key, value]) => {
    const path = prefix === "" ? key : `${prefix}.${key}`;

    if (typeof value === "string") return [path];

    if (value !== null && typeof value === "object") {
      return flattenKeys(value as Record<string, unknown>, path);
    }

    return [];
  });

const localeKeys = (locale: string): Set<string> =>
  new Set(
    flattenKeys(
      JSON.parse(
        readFileSync(join(LOCALES_DIR, `${locale}.json`), "utf8"),
      ) as Record<string, unknown>,
    ),
  );

/** `product.update` → `audit.action.product_update` (the flattened key form). */
const actionKey = (action: string): string =>
  `audit.action.${action.replaceAll(".", "_")}`;

const entityKey = (entityType: string): string => `audit.entity.${entityType}`;

const recordedActions = collect(ACTION_LITERAL);
const recordedEntities = collect(ENTITY_LITERAL);
const en = localeKeys("en");
const vi = localeKeys("vi");

describe("audit action coverage", () => {
  it("finds the literals at all, so the scan cannot rot silently", () => {
    // A renamed parameter or a switch to a shared constant would make every
    // assertion below vacuously true.
    expect(recordedActions.size).toBeGreaterThanOrEqual(AUDIT_ACTIONS.length);
    expect(recordedEntities.size).toBeGreaterThanOrEqual(
      AUDIT_ENTITY_TYPES.length,
    );
  });

  it("can filter every action the router records", () => {
    const unfilterable = [...recordedActions].filter(
      (action) => !(AUDIT_ACTIONS as readonly string[]).includes(action),
    );

    expect(unfilterable).toEqual([]);
  });

  it("offers no filter option that nothing records", () => {
    const dead = AUDIT_ACTIONS.filter((action) => !recordedActions.has(action));

    expect(dead).toEqual([]);
  });

  it("labels every action in both locales", () => {
    const missingEn = AUDIT_ACTIONS.filter(
      (action) => !en.has(actionKey(action)),
    );
    const missingVi = AUDIT_ACTIONS.filter(
      (action) => !vi.has(actionKey(action)),
    );

    expect({ missingEn, missingVi }).toEqual({ missingEn: [], missingVi: [] });
  });

  it("carries no label for an action the menu does not know", () => {
    // Compared as **keys**, not by reversing the underscore mapping: an action
    // can carry an underscore inside a segment (`order.mark_paid`), so
    // `order_mark_paid` → `order.mark.paid` is lossy and would report a false
    // orphan for a perfectly good label.
    const expected = new Set(AUDIT_ACTIONS.map(actionKey));
    const orphaned = [...en].filter(
      (key) => key.startsWith("audit.action.") && !expected.has(key),
    );

    expect(orphaned).toEqual([]);
  });

  it("keeps the entity types in step in both directions and both locales", () => {
    const unfilterable = [...recordedEntities].filter(
      (entity) => !(AUDIT_ENTITY_TYPES as readonly string[]).includes(entity),
    );
    const dead = AUDIT_ENTITY_TYPES.filter(
      (entity) => !recordedEntities.has(entity),
    );
    const missingEn = AUDIT_ENTITY_TYPES.filter(
      (entity) => !en.has(entityKey(entity)),
    );
    const missingVi = AUDIT_ENTITY_TYPES.filter(
      (entity) => !vi.has(entityKey(entity)),
    );
    const expected = new Set(AUDIT_ENTITY_TYPES.map(entityKey));
    const orphaned = [...en].filter(
      (key) => key.startsWith("audit.entity.") && !expected.has(key),
    );

    expect({ unfilterable, dead, missingEn, missingVi, orphaned }).toEqual({
      unfilterable: [],
      dead: [],
      missingEn: [],
      missingVi: [],
      orphaned: [],
    });
  });

  it("has the same action labels in en and vi", () => {
    const enActions = [...en].filter((key) => key.startsWith("audit.action."));
    const viActions = [...vi].filter((key) => key.startsWith("audit.action."));

    expect(enActions.sort()).toEqual(viActions.sort());
  });
});
