import { getTableColumns } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { auditLogs } from "@/db/schema.ts";

describe("Audit Logs Schema & Invariants (TASK-10.1a)", () => {
  it("defines audit_logs table with required columns and types", () => {
    const columns = getTableColumns(auditLogs);

    expect(columns.id).toBeDefined();
    expect(columns.id.primary).toBe(true);

    expect(columns.occurredAt).toBeDefined();
    expect(columns.occurredAt.notNull).toBe(true);

    // Intentionally NO foreign key to staff_members (actor snapshot)
    expect(columns.staffId).toBeDefined();
    expect(columns.staffId.notNull).toBe(false);

    expect(columns.actorName).toBeDefined();
    expect(columns.actorName.notNull).toBe(true);

    expect(columns.actorEmail).toBeDefined();
    expect(columns.actorEmail.notNull).toBe(false);

    expect(columns.action).toBeDefined();
    expect(columns.action.notNull).toBe(true);

    expect(columns.entityType).toBeDefined();
    expect(columns.entityType.notNull).toBe(true);

    expect(columns.entityId).toBeDefined();
    expect(columns.entityId.notNull).toBe(false);

    expect(columns.oldValues).toBeDefined();
    expect(columns.newValues).toBeDefined();
    expect(columns.ip).toBeDefined();
    expect(columns.userAgent).toBeDefined();
  });
});
