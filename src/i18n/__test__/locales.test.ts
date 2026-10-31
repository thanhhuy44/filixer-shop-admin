import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { INVENTORY_REASONS } from "@/db/schema";
import { NAV_SECTIONS, STAFF_ROLES } from "@/features/shell/nav";

type Bundle = Record<string, unknown>;

const loadBundle = (file: string): Bundle =>
  JSON.parse(
    readFileSync(
      join(process.cwd(), "src/i18n/locales", `${file}.json`),
      "utf8",
    ),
  ) as Bundle;

const flattenKeys = (bundle: Bundle, prefix = ""): string[] =>
  Object.entries(bundle).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;

    if (typeof value === "string") return [path];
    if (value !== null && typeof value === "object") {
      return flattenKeys(value as Bundle, path);
    }

    throw new Error(`Unsupported locale value type at "${path}"`);
  });

const lookup = (bundle: Bundle, path: string): unknown =>
  path.split(".").reduce<unknown>((node, part) => {
    if (node === null || typeof node !== "object") return undefined;
    return (node as Bundle)[part];
  }, bundle);

const en = loadBundle("en");
const vi = loadBundle("vi");

describe("i18n locale bundles", () => {
  it("keeps en and vi key sets identical (diff 0)", () => {
    const enKeys = flattenKeys(en).sort();
    const viKeys = flattenKeys(vi).sort();

    expect(viKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(0);
  });

  it("has no empty or whitespace-only value in either locale", () => {
    for (const [name, bundle] of [
      ["en", en],
      ["vi", vi],
    ] as const) {
      for (const key of flattenKeys(bundle)) {
        const value = lookup(bundle, key);

        expect(typeof value, `${name}.${key} must be a string`).toBe("string");
        expect((value as string).trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("resolves every sidebar label key in both locales", () => {
    const labelKeys = [
      ...NAV_SECTIONS.map((section) => section.labelKey),
      ...NAV_SECTIONS.flatMap((section) =>
        section.items.map((item) => item.labelKey),
      ),
    ];

    expect(labelKeys.length).toBeGreaterThan(0);

    for (const key of labelKeys) {
      expect(typeof lookup(en, key), `en missing ${key}`).toBe("string");
      expect(typeof lookup(vi, key), `vi missing ${key}`).toBe("string");
    }
  });

  it("labels every staff role in both locales", () => {
    for (const role of STAFF_ROLES) {
      expect(typeof lookup(en, `role.${role}`)).toBe("string");
      expect(typeof lookup(vi, `role.${role}`)).toBe("string");
    }
  });

  it("enforces bidirectional 100% parity between INVENTORY_REASONS enum and inventory_reasons i18n keys", () => {
    const enReasons = Object.keys(
      en["inventory_reasons"] as Record<string, string>,
    ).sort();
    const viReasons = Object.keys(
      vi["inventory_reasons"] as Record<string, string>,
    ).sort();
    const schemaReasons = [...INVENTORY_REASONS].sort();

    // Two-way exact match: no missing, no extra keys
    expect(enReasons).toEqual(schemaReasons);
    expect(viReasons).toEqual(schemaReasons);
  });
});
