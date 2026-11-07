import { describe, expect, it } from "vitest";

import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  AUDIT_PAGE_SIZES,
  AUDIT_SEARCH_DEFAULTS,
  auditSearchFrom,
} from "../schema";

/**
 * The URL contract is lenient on purpose: a hand-edited link must open the
 * ledger, not a router error page. These tests pin every fallback.
 */

describe("auditSearchFrom", () => {
  it("resolves an empty URL to the defaults", () => {
    expect(auditSearchFrom({})).toEqual({
      q: "",
      action: "all",
      entityType: "all",
      page: 1,
      pageSize: 50,
    });
  });

  it("keeps a filter it recognises", () => {
    expect(
      auditSearchFrom({
        q: "alice",
        action: "order.refund",
        entityType: "order",
      }),
    ).toMatchObject({
      q: "alice",
      action: "order.refund",
      entityType: "order",
    });
  });

  it("falls back to all for an action the filter menu does not know", () => {
    // A future action must still be reachable through `q`; the menu simply
    // cannot preselect it, and a stale URL must not become an error.
    expect(auditSearchFrom({ action: "staff.change_role" }).action).toBe("all");
  });

  it("drops an inverted date range but keeps the other filters", () => {
    expect(
      auditSearchFrom({
        action: "order.cancel",
        from: "2026-11-05",
        to: "2026-11-01",
      }),
    ).toMatchObject({
      action: "order.cancel",
      from: undefined,
      to: undefined,
    });
  });

  it("drops a range wider than 366 days", () => {
    expect(
      auditSearchFrom({ from: "2026-01-01", to: "2027-01-03" }),
    ).toMatchObject({ from: undefined, to: undefined });

    expect(
      auditSearchFrom({ from: "2026-01-01", to: "2027-01-02" }),
    ).toMatchObject({ from: "2026-01-01", to: "2027-01-02" });
  });

  it("keeps a one-sided range, which the server accepts", () => {
    const oneSided = auditSearchFrom({ from: "2026-11-01" });

    expect(oneSided.from).toBe("2026-11-01");
    expect(oneSided.to).toBeUndefined();
  });

  it("rejects a malformed date", () => {
    expect(auditSearchFrom({ from: "01/11/2026" }).from).toBeUndefined();
  });

  it("coerces paging out of the URL strings and refuses a bad page size", () => {
    expect(auditSearchFrom({ page: "3", pageSize: "20" })).toMatchObject({
      page: 3,
      pageSize: 20,
    });

    expect(auditSearchFrom({ pageSize: "7" }).pageSize).toBe(50);
    expect(auditSearchFrom({ page: "0" }).page).toBe(1);
  });

  it("keeps actorId when it is a uuid and drops it otherwise", () => {
    const actorId = "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0";

    expect(auditSearchFrom({ actorId }).actorId).toBe(actorId);
    expect(auditSearchFrom({ actorId: "alice" }).actorId).toBeUndefined();
  });

  it("pins the defaults the strip middleware uses", () => {
    expect(AUDIT_SEARCH_DEFAULTS).toEqual({
      q: "",
      action: "all",
      entityType: "all",
      page: 1,
      pageSize: 50,
    });
    expect(AUDIT_PAGE_SIZES).toContain(AUDIT_SEARCH_DEFAULTS.pageSize);
    expect(AUDIT_ACTIONS.length).toBe(15);
    expect(AUDIT_ENTITY_TYPES).toEqual([
      "product",
      "inventory_level",
      "order",
      "discount",
    ]);
  });
});
