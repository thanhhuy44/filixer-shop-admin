import { describe, expect, it } from "vitest";

import { orpc } from "@/orpc/client";

import { auditLogsQueryOptions } from "../query";
import { AUDIT_SEARCH_DEFAULTS } from "../schema";
import type { AuditSearch } from "../schema";

const search = (overrides: Partial<AuditSearch> = {}): AuditSearch => ({
  ...AUDIT_SEARCH_DEFAULTS,
  ...overrides,
});

/**
 * `query.ts` is the only place that builds the procedure input, and the key is
 * compared against a key built from a hardcoded input: a dropped or renamed
 * filter breaks the test instead of silently forking the cache.
 */

describe("auditLogsQueryOptions", () => {
  it("sends only paging when nothing is filtered", () => {
    expect(auditLogsQueryOptions(search()).queryKey).toEqual(
      orpc.audit.listAuditLogs.key({
        type: "query",
        input: { page: 1, pageSize: 50 },
      }),
    );
  });

  it("omits the 'all' sentinels instead of sending them", () => {
    // `action: "all"` and no action are the same query; sending the sentinel
    // would split the cache between two keys that fetch identical rows.
    const key = auditLogsQueryOptions(
      search({ action: "all", entityType: "all" }),
    ).queryKey;

    expect(key).toEqual(
      orpc.audit.listAuditLogs.key({
        type: "query",
        input: { page: 1, pageSize: 50 },
      }),
    );
  });

  it("sends every filter the user actually narrowed by", () => {
    expect(
      auditLogsQueryOptions(
        search({
          q: "alice",
          action: "order.refund",
          entityType: "order",
          actorId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
          from: "2026-11-01",
          to: "2026-11-05",
          page: 2,
          pageSize: 20,
        }),
      ).queryKey,
    ).toEqual(
      orpc.audit.listAuditLogs.key({
        type: "query",
        input: {
          q: "alice",
          action: "order.refund",
          entityType: "order",
          actorId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
          from: "2026-11-01",
          to: "2026-11-05",
          page: 2,
          pageSize: 20,
        },
      }),
    );
  });

  it("keeps the previous page on screen while the next one loads", () => {
    // CLS: paging must not collapse the table to a skeleton and back.
    const options = auditLogsQueryOptions(search());

    expect(options.placeholderData).toBeTypeOf("function");
    expect(options.retry).toBe(false);
  });
});
