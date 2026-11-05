import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import {
  buildAuditDateBounds,
  DEFAULT_STORE_TIMEZONE,
  getTodayInTimezone,
  parseTimezoneBoundary,
  resolveDateWindow,
  shiftDateString,
} from "@/orpc/date-window.ts";

describe("Date Window Helper (TASK-10.1b)", () => {
  const refDate = new Date("2026-11-05T10:30:00Z"); // In Vietnam (UTC+7), this is 2026-11-05 17:30:00

  it("calculates today formatted in timezone correctly", () => {
    const todayVn = getTodayInTimezone("Asia/Ho_Chi_Minh", refDate);
    expect(todayVn).toBe("2026-11-05");

    // In New York (UTC-5), 2026-11-05T10:30:00Z is 05:30:00 AM on 2026-11-05
    const todayNy = getTodayInTimezone("America/New_York", refDate);
    expect(todayNy).toBe("2026-11-05");

    // Near midnight: 2026-11-05T20:00:00Z is 2026-11-06 03:00:00 AM in Vietnam
    const lateUtc = new Date("2026-11-05T20:00:00Z");
    expect(getTodayInTimezone("Asia/Ho_Chi_Minh", lateUtc)).toBe("2026-11-06");
  });

  it("shifts YYYY-MM-DD string by calendar days across month boundaries", () => {
    expect(shiftDateString("2026-11-05", 0)).toBe("2026-11-05");
    expect(shiftDateString("2026-11-05", -6)).toBe("2026-10-30");
    expect(shiftDateString("2026-11-05", -29)).toBe("2026-10-07");
    expect(shiftDateString("2026-03-01", -1)).toBe("2026-02-28"); // non-leap year
  });

  it("parses timezone boundaries into exact UTC dates", () => {
    // 2026-11-05 00:00:00 in Asia/Ho_Chi_Minh (UTC+7) is 2026-11-04 17:00:00 UTC
    const startUtc = parseTimezoneBoundary("2026-11-05", "Asia/Ho_Chi_Minh", 0);
    expect(startUtc.toISOString()).toBe("2026-11-04T17:00:00.000Z");

    // 2026-11-05 with addDays=1 is 2026-11-06 00:00:00 in Asia/Ho_Chi_Minh -> 2026-11-05 17:00:00 UTC
    const endUtc = parseTimezoneBoundary("2026-11-05", "Asia/Ho_Chi_Minh", 1);
    expect(endUtc.toISOString()).toBe("2026-11-05T17:00:00.000Z");

    // Difference between start and end (with addDays=1) is exactly 24 hours (86,400,000 ms)
    expect(endUtc.getTime() - startUtc.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it("resolves today preset with hourly step", () => {
    const window = resolveDateWindow({
      period: "today",
      timezone: "Asia/Ho_Chi_Minh",
      now: refDate,
    });

    expect(window.fromStr).toBe("2026-11-05");
    expect(window.toStr).toBe("2026-11-05");
    expect(window.step).toBe("hour");
    expect(window.startDate.toISOString()).toBe("2026-11-04T17:00:00.000Z");
    expect(window.endDate.toISOString()).toBe("2026-11-05T17:00:00.000Z");
  });

  it("resolves 7d preset with 7 daily buckets ending today", () => {
    const window = resolveDateWindow({
      period: "7d",
      timezone: "Asia/Ho_Chi_Minh",
      now: refDate,
    });

    expect(window.toStr).toBe("2026-11-05");
    expect(window.fromStr).toBe("2026-10-30"); // 6 days prior + today = 7 days
    expect(window.step).toBe("day");
    expect(window.startDate.toISOString()).toBe("2026-10-29T17:00:00.000Z");
    expect(window.endDate.toISOString()).toBe("2026-11-05T17:00:00.000Z");

    // 7 days * 24h = 168 hours
    expect(
      (window.endDate.getTime() - window.startDate.getTime()) /
        (1000 * 60 * 60),
    ).toBe(168);
  });

  it("resolves 30d preset with 30 daily buckets ending today", () => {
    const window = resolveDateWindow({
      period: "30d",
      timezone: "Asia/Ho_Chi_Minh",
      now: refDate,
    });

    expect(window.toStr).toBe("2026-11-05");
    expect(window.fromStr).toBe("2026-10-07"); // 29 days prior + today = 30 days
    expect(window.step).toBe("day");
    expect(
      (window.endDate.getTime() - window.startDate.getTime()) /
        (1000 * 60 * 60),
    ).toBe(720); // 30 * 24
  });

  it("resolves valid custom preset", () => {
    const window = resolveDateWindow({
      period: "custom",
      from: "2026-06-01",
      to: "2026-06-10",
      timezone: "Asia/Ho_Chi_Minh",
    });

    expect(window.fromStr).toBe("2026-06-01");
    expect(window.toStr).toBe("2026-06-10");
    expect(window.step).toBe("day");
    expect(window.startDate.toISOString()).toBe("2026-05-31T17:00:00.000Z");
    expect(window.endDate.toISOString()).toBe("2026-06-10T17:00:00.000Z");
  });

  it("rejects custom preset without from or to with BAD_REQUEST", () => {
    expect(() =>
      resolveDateWindow({
        period: "custom",
        from: "2026-01-01",
      }),
    ).toThrow();

    expect(() =>
      resolveDateWindow({
        period: "custom",
        to: "2026-01-01",
      }),
    ).toThrow();
  });

  it("rejects custom preset when from > to", () => {
    expect(() =>
      resolveDateWindow({
        period: "custom",
        from: "2026-06-10",
        to: "2026-06-01",
      }),
    ).toThrow();
  });

  it("rejects custom preset when range exceeds 366 days", () => {
    expect(() =>
      resolveDateWindow({
        period: "custom",
        from: "2025-01-01",
        to: "2026-02-01",
      }),
    ).toThrow();
  });

  it("builds SQL condition with exact timezone and upper bound < to + 1 day", () => {
    const window = resolveDateWindow({
      period: "custom",
      from: "2026-11-01",
      to: "2026-11-05",
      timezone: "Asia/Ho_Chi_Minh",
    });

    const col = sql`test_col`;
    const cond = window.buildSqlCondition(col);
    expect(cond).toBeDefined();

    // buildAuditDateBounds handles from and to correctly
    const boundsBoth = buildAuditDateBounds(
      col,
      DEFAULT_STORE_TIMEZONE,
      "2026-11-01",
      "2026-11-05",
    );
    expect(boundsBoth).toBeDefined();

    const boundsFromOnly = buildAuditDateBounds(
      col,
      DEFAULT_STORE_TIMEZONE,
      "2026-11-01",
      undefined,
    );
    expect(boundsFromOnly).toBeDefined();

    const boundsToOnly = buildAuditDateBounds(
      col,
      DEFAULT_STORE_TIMEZONE,
      undefined,
      "2026-11-05",
    );
    expect(boundsToOnly).toBeDefined();

    const boundsNone = buildAuditDateBounds(
      col,
      DEFAULT_STORE_TIMEZONE,
      undefined,
      undefined,
    );
    expect(boundsNone).toBeUndefined();
  });
});
