import { ORPCError } from "@orpc/server";
import { sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

export const DEFAULT_STORE_TIMEZONE = "Asia/Ho_Chi_Minh";

export type DatePreset = "today" | "7d" | "30d" | "custom";

export interface DateWindowInput {
  period?: DatePreset;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  timezone?: string;
  now?: Date;
}

export interface ResolvedDateWindow {
  fromStr: string;
  toStr: string;
  startDate: Date;
  endDate: Date; // toStr + 1 day at 00:00:00 in timezone
  timezone: string;
  step: "hour" | "day";
  buildSqlCondition: (column: SQLWrapper) => SQL;
}

/**
 * Returns today's date formatted as YYYY-MM-DD in the target IANA timezone.
 */
export const getTodayInTimezone = (
  timezone: string = DEFAULT_STORE_TIMEZONE,
  now: Date = new Date(),
): string => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
};

/**
 * Shifts a YYYY-MM-DD string by a number of calendar days.
 */
export const shiftDateString = (dateStr: string, days: number): string => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
};

/**
 * Parses a YYYY-MM-DD date string at 00:00:00 in a timezone into an absolute UTC Date.
 * If addDays > 0, adds that many days (e.g. addDays = 1 for upper boundary).
 */
export const parseTimezoneBoundary = (
  dateStr: string,
  timezone: string = DEFAULT_STORE_TIMEZONE,
  addDays = 0,
): Date => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1, d + addDays, 0, 0, 0));
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "shortOffset",
  }).formatToParts(base);
  const tzName = parts.find((p) => p.type === "timeZoneName")?.value || "GMT";
  const match = tzName.match(/([+-])(\d+)(?::(\d+))?/);
  let offsetMinutes = 0;
  if (match) {
    const sign = match[1] === "+" ? 1 : -1;
    const hours = parseInt(match[2], 10);
    const mins = match[3] ? parseInt(match[3], 10) : 0;
    offsetMinutes = sign * (hours * 60 + mins);
  }
  return new Date(
    Date.UTC(y, m - 1, d + addDays, 0, 0, 0) - offsetMinutes * 60_000,
  );
};

/**
 * Canonical helper for date range normalization and SQL bounding across Dashboard and Audit Trail.
 * Enforces:
 *   created_at >= (${from}::date::timestamp AT TIME ZONE ${tz})
 *   created_at < ((${to}::date + 1)::timestamp AT TIME ZONE ${tz})
 */
export const resolveDateWindow = (
  input: DateWindowInput,
): ResolvedDateWindow => {
  const timezone = input.timezone?.trim() || DEFAULT_STORE_TIMEZONE;
  const now = input.now ?? new Date();
  const period = input.period ?? "7d";

  let fromStr: string;
  let toStr: string;
  let step: "hour" | "day" = "day";

  switch (period) {
    case "today": {
      const today = getTodayInTimezone(timezone, now);
      fromStr = today;
      toStr = today;
      step = "hour";
      break;
    }
    case "7d": {
      const today = getTodayInTimezone(timezone, now);
      toStr = today;
      fromStr = shiftDateString(today, -6);
      step = "day";
      break;
    }
    case "30d": {
      const today = getTodayInTimezone(timezone, now);
      toStr = today;
      fromStr = shiftDateString(today, -29);
      step = "day";
      break;
    }
    case "custom": {
      if (!input.from || !input.to) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Both from and to are required when period is custom",
          data: { code: "period_range_required" },
        });
      }
      if (input.from > input.to) {
        throw new ORPCError("BAD_REQUEST", {
          message: "from date must be less than or equal to to date",
          data: { code: "period_range_invalid" },
        });
      }
      const fromDate = new Date(`${input.from}T00:00:00Z`);
      const toDate = new Date(`${input.to}T00:00:00Z`);
      const diffDays = Math.round(
        (toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (diffDays > 366) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Date range cannot exceed 366 days",
          data: { code: "period_range_too_wide" },
        });
      }
      fromStr = input.from;
      toStr = input.to;
      step = "day";
      break;
    }
  }

  const startDate = parseTimezoneBoundary(fromStr, timezone, 0);
  const endDate = parseTimezoneBoundary(toStr, timezone, 1);

  const buildSqlCondition = (column: SQLWrapper): SQL => {
    return sql`${column} >= (${fromStr}::date::timestamp AT TIME ZONE ${timezone}) AND ${column} < ((${toStr}::date + 1)::timestamp AT TIME ZONE ${timezone})`;
  };

  return {
    fromStr,
    toStr,
    startDate,
    endDate,
    timezone,
    step,
    buildSqlCondition,
  };
};

/**
 * Builds SQL bounds for audit logs when optional from and/or to dates are provided.
 */
export const buildAuditDateBounds = (
  column: SQLWrapper,
  timezone: string = DEFAULT_STORE_TIMEZONE,
  from?: string,
  to?: string,
): SQL | undefined => {
  if (from && to) {
    return sql`${column} >= (${from}::date::timestamp AT TIME ZONE ${timezone}) AND ${column} < ((${to}::date + 1)::timestamp AT TIME ZONE ${timezone})`;
  }
  if (from) {
    return sql`${column} >= (${from}::date::timestamp AT TIME ZONE ${timezone})`;
  }
  if (to) {
    return sql`${column} < ((${to}::date + 1)::timestamp AT TIME ZONE ${timezone})`;
  }
  return undefined;
};
