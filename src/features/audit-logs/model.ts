/**
 * Audit trail domain model (§4.18) — pure helpers only.
 *
 * The screen renders what the ledger holds. Nothing here re-derives an
 * authority: tones and labels are presentation, and an action or entity type
 * this file has never heard of still renders (neutral badge, raw name) instead
 * of disappearing — an audit screen that hides a row it does not recognise is
 * worse than one with an unstyled badge.
 */
import { STORE_TIME_ZONE } from "@/lib/datetime";
import type { AuditLogItem } from "@/orpc/schema/audit";

/** What a `null` in the ledger looks like on screen. Never the word "null". */
export const EMPTY_VALUE = "—";

const NEUTRAL_TONE = "border-border bg-surface-raised text-fg-secondary";

const ACTION_TONE: Record<string, string> = {
  "product.create": "border-success/40 bg-success-soft text-success",
  "product.update": "border-warning/40 bg-warning-soft text-warning",
  "product.update_price": "border-warning/40 bg-warning-soft text-warning",
  "product.archive":
    "border-destructive/40 bg-destructive-soft text-destructive",
  "product.delete":
    "border-destructive/40 bg-destructive-soft text-destructive",
  "inventory.adjust": "border-accent/40 bg-accent-soft text-accent",
  "inventory.transfer": "border-accent/40 bg-accent-soft text-accent",
  "order.create": "border-accent/40 bg-accent-soft text-accent",
  "order.fulfill": "border-success/40 bg-success-soft text-success",
  "order.mark_paid": "border-success/40 bg-success-soft text-success",
  "order.refund": "border-warning/40 bg-warning-soft text-warning",
  "order.cancel": "border-destructive/40 bg-destructive-soft text-destructive",
  "order.archive": "border-border bg-surface-raised text-fg-secondary",
  "discount.create": "border-success/40 bg-success-soft text-success",
  "discount.update": "border-warning/40 bg-warning-soft text-warning",
  "discount.delete":
    "border-destructive/40 bg-destructive-soft text-destructive",
};

export const actionTone = (action: string): string =>
  ACTION_TONE[action] ?? NEUTRAL_TONE;

/**
 * `product.update_price` → `audit.action.product_update_price`. The dot becomes
 * an underscore because the dictionaries are flattened on dots, and a key that
 * contains one would nest a level nobody declared.
 */
export const actionLabelKey = (action: string): string =>
  `audit.action.${action.replaceAll(".", "_")}`;

export const entityLabelKey = (entityType: string): string =>
  `audit.entity.${entityType}`;

const intlLocale = (locale: string): string =>
  locale === "vi" ? "vi-VN" : "en-US";

/** §4.18 col 1: `05/11/2026 10:45:12`, monospace, to the second. */
export const formatAuditTimestamp = (iso: string, locale: string): string => {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;

  return new Intl.DateTimeFormat(intlLocale(locale), {
    // Pinned: the server renders this row too, and an unpinned formatter makes
    // the two sides disagree by the host's UTC offset.
    timeZone: STORE_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
};

/** §4.18 col 2: a 24px circle with the actor's initial(s). */
export const actorInitials = (name: string): string => {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part !== "");

  if (parts.length === 0) return "?";

  const first = parts[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1) ?? "") : "";

  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
};

/**
 * One value from `old_values`/`new_values`, as text.
 *
 * `null` and `undefined` both read as `—`: a ledger row that says "null" looks
 * like a string the user typed, and a created entity's `old_values: null` means
 * "there was nothing", not "the value was the word null".
 */
export const formatValue = (value: unknown): string => {
  if (value === null || value === undefined) return EMPTY_VALUE;

  if (typeof value === "string") return value === "" ? EMPTY_VALUE : value;

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  try {
    return JSON.stringify(value);
  } catch {
    return EMPTY_VALUE;
  }
};

export interface DiffRow {
  readonly key: string;
  readonly before: string;
  readonly after: string;
  readonly changed: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * The union of both sides, so a key that only exists in one of them (an added
 * column, a removed field) still gets a row — that is exactly the change a
 * reader is looking for.
 */
export const diffRows = (
  oldValues: Record<string, unknown> | null | undefined,
  newValues: Record<string, unknown> | null | undefined,
): DiffRow[] => {
  const before = isRecord(oldValues) ? oldValues : {};
  const after = isRecord(newValues) ? newValues : {};

  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];

  return keys.sort().map((key) => {
    const beforeValue = formatValue(before[key]);
    const afterValue = formatValue(after[key]);

    return {
      key,
      before: beforeValue,
      after: afterValue,
      changed: beforeValue !== afterValue,
    };
  });
};

/** `financial_status` → `financial status`: readable without a translation map. */
export const fieldLabel = (key: string): string => key.replaceAll("_", " ");

/**
 * §4.18 col 5: a scannable one-liner list, `price: 250000 → 290000`. Only the
 * keys that actually differ, capped so the row stays one line tall.
 */
export const summarizeChange = (
  item: Pick<AuditLogItem, "oldValues" | "newValues">,
  limit = 3,
): string[] =>
  diffRows(item.oldValues, item.newValues)
    .filter((row) => row.changed)
    .slice(0, limit)
    .map((row) => `${fieldLabel(row.key)}: ${row.before} → ${row.after}`);

const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/Edg\//, "Edge"],
  [/OPR\//, "Opera"],
  [/Chrome\//, "Chrome"],
  [/Firefox\//, "Firefox"],
  [/Safari\//, "Safari"],
];

const PLATFORMS: readonly (readonly [RegExp, string])[] = [
  [/iPhone|iPad/, "iOS"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS X/, "macOS"],
  [/Linux/, "Linux"],
];

const match = (
  patterns: readonly (readonly [RegExp, string])[],
  haystack: string,
): string | null => {
  for (const [pattern, label] of patterns) {
    if (pattern.test(haystack)) return label;
  }

  return null;
};

/** §4.18 col 6: `113.161.45.12 • Chrome/macOS`, with `—` for what is missing. */
export const clientLabel = (
  ip: string | null | undefined,
  userAgent: string | null | undefined,
): string => {
  const address =
    ip === null || ip === undefined || ip === "" ? EMPTY_VALUE : ip;

  if (userAgent === null || userAgent === undefined || userAgent === "") {
    return address;
  }

  const browser = match(BROWSERS, userAgent) ?? EMPTY_VALUE;
  const platform = match(PLATFORMS, userAgent) ?? EMPTY_VALUE;

  return `${address} • ${browser}/${platform}`;
};

/** `0b1c2d3e-…` → `0b1c2d3e`; the full UUID stays in the diff dialog. */
export const shortId = (value: string | null | undefined): string =>
  value === null || value === undefined || value === ""
    ? EMPTY_VALUE
    : value.slice(0, 8);
