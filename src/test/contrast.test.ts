import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Contrast guard for the semantic tokens.
 *
 * The dark accent badge shipped at 4.07 against a 4.5 minimum and was fixed by
 * hand, with the measurement pasted into a PR description. A number that only
 * lives in a description is a number nothing keeps: putting `#1e3a8a` back left
 * every test green. This file reads `src/styles.css`, computes the ratios, and
 * fails on the next drift — no browser, no screenshot, runs in `verify`.
 *
 * WCAG 2.1: 4.5 for body text, 3.0 for large text and non-text UI (icons,
 * borders, focus rings).
 */

const ROOT = process.cwd();
const CSS = readFileSync(join(ROOT, "src", "styles.css"), "utf8");

const TEXT_MIN = 4.5;
const UI_MIN = 3;

const blockOf = (selector: string): Record<string, string> => {
  const start = CSS.indexOf(`${selector} {`);
  if (start === -1)
    throw new Error(`block ${selector} not found in styles.css`);

  const end = CSS.indexOf("\n}", start);
  if (end === -1) throw new Error(`block ${selector} is not closed`);

  const body = CSS.slice(start + selector.length + 2, end);
  const tokens: Record<string, string> = {};

  for (const line of body.split("\n")) {
    const match = /^\s*(--[a-z-]+):\s*(#[0-9a-fA-F]{6});/.exec(line);

    if (match === null) continue;

    const [, name, value] = match;
    tokens[name] = value;
  }

  return tokens;
};

/** One level of `var(--x)` indirection, which is how `--card` is defined. */
const resolve = (tokens: Record<string, string>, name: string): string => {
  // `Object.hasOwn` rather than a truthiness check: the point is to fail with a
  // readable message when a token is renamed, not to satisfy the type checker.
  if (!Object.hasOwn(tokens, name)) throw new Error(`token ${name} missing`);

  const value = tokens[name];
  const indirect = /^var\((--[a-z-]+)\)$/.exec(value);
  if (indirect === null) return value;

  const [, target] = indirect;
  if (!Object.hasOwn(tokens, target)) {
    throw new Error(`token ${target} missing`);
  }

  return tokens[target];
};

const channel = (value: number): number => {
  const normalized = value / 255;

  return normalized <= 0.03928
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number => {
  const clean = hex.replace("#", "");
  const red = Number.parseInt(clean.slice(0, 2), 16);
  const green = Number.parseInt(clean.slice(2, 4), 16);
  const blue = Number.parseInt(clean.slice(4, 6), 16);

  return (
    0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
  );
};

const ratio = (foreground: string, background: string): number => {
  const a = luminance(foreground);
  const b = luminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);

  return (lighter + 0.05) / (darker + 0.05);
};

interface Pair {
  readonly label: string;
  readonly foreground: string;
  readonly background: string;
  readonly min: number;
}

const PAIRS: readonly Pair[] = [
  {
    label: "foreground / background",
    foreground: "--foreground",
    background: "--background",
    min: TEXT_MIN,
  },
  {
    label: "foreground / surface",
    foreground: "--foreground",
    background: "--surface",
    min: TEXT_MIN,
  },
  {
    label: "fg-secondary / surface",
    foreground: "--text-secondary",
    background: "--surface",
    min: TEXT_MIN,
  },
  // Debt 29: secondary labels (table headers, meta under a title) sit on raised
  // cards, not on the page surface. The pair above only proves the page case,
  // and `surface-raised` is a step darker in light / lighter in dark, so the two
  // ratios are not the same number.
  {
    label: "fg-secondary / surface-raised",
    foreground: "--text-secondary",
    background: "--surface-raised",
    min: TEXT_MIN,
  },
  {
    label: "muted-foreground / surface",
    foreground: "--muted-foreground",
    background: "--surface",
    min: TEXT_MIN,
  },
  {
    label: "accent / surface (links)",
    foreground: "--accent",
    background: "--surface",
    min: TEXT_MIN,
  },
  {
    label: "accent / accent-soft (badge)",
    foreground: "--accent",
    background: "--accent-soft",
    min: TEXT_MIN,
  },
  {
    label: "success / success-soft (badge)",
    foreground: "--success",
    background: "--success-soft",
    min: TEXT_MIN,
  },
  {
    label: "warning / warning-soft (badge)",
    foreground: "--warning",
    background: "--warning-soft",
    min: TEXT_MIN,
  },
  {
    label: "destructive / destructive-soft (badge)",
    foreground: "--destructive",
    background: "--destructive-soft",
    min: TEXT_MIN,
  },
  {
    label: "primary-foreground / primary (button)",
    foreground: "--primary-foreground",
    background: "--primary",
    min: TEXT_MIN,
  },
  // Non-text: icons sit on raised surfaces, borders separate controls.
  {
    label: "muted-foreground / surface-raised (icons only)",
    foreground: "--muted-foreground",
    background: "--surface-raised",
    min: UI_MIN,
  },
  {
    label: "border-strong / surface (control border)",
    foreground: "--border-strong",
    background: "--surface",
    min: UI_MIN,
  },
];

const themes = [
  { name: "light", tokens: blockOf(":root") },
  { name: "dark", tokens: blockOf(".dark") },
];

describe.each(themes)("token contrast — $name theme", ({ tokens }) => {
  it("parses the theme at all, so the guard cannot pass on an empty block", () => {
    // A renamed selector or a switched file would make every assertion below
    // vacuously true.
    expect(Object.keys(tokens).length).toBeGreaterThanOrEqual(15);
  });

  it("keeps every text pair at or above 4.5 and every UI pair at or above 3", () => {
    // The assertions below are per theme, not per pair: an emptied PAIRS leaves
    // this loop with nothing to check and the suite green. Deleting a pair must
    // not be a way to pass.
    expect(PAIRS.length).toBeGreaterThan(0);

    const failures = PAIRS.flatMap((pair) => {
      const value = ratio(
        resolve(tokens, pair.foreground),
        resolve(tokens, pair.background),
      );

      return value < pair.min
        ? [`${pair.label}: ${value.toFixed(2)} < ${pair.min}`]
        : [];
    });

    expect(failures).toEqual([]);
  });

  it("keeps the accent badge readable — the pair that shipped at 4.07", () => {
    const value = ratio(
      resolve(tokens, "--accent"),
      resolve(tokens, "--accent-soft"),
    );

    expect(value).toBeGreaterThanOrEqual(TEXT_MIN);
  });
});
