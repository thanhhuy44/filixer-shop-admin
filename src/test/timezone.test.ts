import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Timezone guard for every date formatter.
 *
 * `Intl.DateTimeFormat` falls back to the **host** timezone when no `timeZone`
 * is given, so the server (UTC) and a browser in Vietnam rendered the same row
 * seven hours apart: React saw two different strings and re-rendered the
 * column. A single-process render cannot catch that — it runs under one
 * timezone — which is exactly why the SSR smoke test did not.
 *
 * So this spawns the real formatters in a child process per timezone. `TZ` is
 * read when the process starts, so each child gets a genuinely different zone
 * rather than a cached one.
 */

const ROOT = process.cwd();

const SCRIPT = `
import { formatAuditTimestamp } from "@/features/audit-logs/model.ts";
import { formatOrderDate as dashboardDate } from "@/features/dashboard/model.ts";
import { formatOrderDate as orderDate } from "@/features/orders/model.ts";
import { formatDateRange } from "@/features/campaigns/model.ts";
import { formatUpdatedAt } from "@/features/collections/model.ts";
import { formatWindow } from "@/features/discounts/model.ts";

const iso = "2026-11-05T03:45:12.000Z";

console.log(
  JSON.stringify({
    audit: formatAuditTimestamp(iso, "vi"),
    dashboard: dashboardDate(iso, "vi"),
    orders: orderDate(iso, "vi"),
    campaigns: formatDateRange(iso, null, "vi", "open"),
    discounts: formatWindow({ startDate: iso, endDate: null }, "vi", "from"),
    collections: formatUpdatedAt(iso, "vi"),
  }),
);
`;

const formatUnder = (timeZone: string): string =>
  execFileSync("bun", ["-e", SCRIPT], {
    cwd: ROOT,
    env: { ...process.env, TZ: timeZone },
    encoding: "utf8",
  }).trim();

const TIME_ZONES = ["UTC", "Asia/Ho_Chi_Minh", "America/New_York"] as const;

describe("date formatters under different host timezones", () => {
  it("renders the same string in every timezone", () => {
    const outputs = TIME_ZONES.map(formatUnder);

    expect(new Set(outputs).size).toBe(1);
  });

  it("renders store-local time, not the host's", () => {
    // 03:45Z is 10:45 in Asia/Ho_Chi_Minh. Asserting the value (not only that
    // the three agree) is what stops every formatter from being "consistent"
    // in the wrong zone.
    const parsed = JSON.parse(formatUnder("UTC")) as Record<string, string>;

    expect(parsed.audit).toContain("10:45:12");
    expect(parsed.dashboard).toContain("10:45");
    expect(parsed.orders).toContain("10:45");
    expect(parsed.campaigns).toContain("05/11/2026");
    expect(parsed.discounts).toContain("05/11/2026");
    expect(parsed.collections).toContain("10:45");
  });

  it("keeps the pinned zone in one place", () => {
    // `src/lib/datetime.ts` is the single constant; a formatter that hardcodes
    // the literal again would pass today and drift the day the store moves.
    const source = readFileSync(
      join(ROOT, "src", "lib", "datetime.ts"),
      "utf8",
    );

    expect(source).toContain('STORE_TIME_ZONE = "Asia/Ho_Chi_Minh"');
  });
});
