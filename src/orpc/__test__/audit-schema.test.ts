import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { auditLogs } from "@/db/schema.ts";

describe("Audit Logs Schema & Invariants (TASK-10.1a)", () => {
  it("defines audit_logs table with required columns, types, and indexes", () => {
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

    // Verify indexes
    const config = getTableConfig(auditLogs);
    const indexNames = config.indexes.map((idx) => idx.config.name);
    expect(indexNames).toContain("audit_logs_occurred_at_idx");
    expect(indexNames).toContain("audit_logs_entity_type_entity_id_idx");
    expect(indexNames).toContain("audit_logs_staff_id_idx");
    expect(indexNames).toContain("audit_logs_action_idx");
  });

  it("includes migration file with DDL statements and both append-only and truncate triggers", () => {
    const drizzleDir = resolve(process.cwd(), "drizzle");
    const migrationFiles = readdirSync(drizzleDir).filter((f) =>
      f.endsWith(".sql"),
    );

    const migration0016 = migrationFiles.find((f) => f.startsWith("0016"));
    expect(migration0016).toBeDefined();

    const sqlContent = readFileSync(
      resolve(drizzleDir, migration0016!),
      "utf-8",
    );
    expect(sqlContent).toContain('CREATE TABLE "audit_logs"');
    expect(sqlContent).toContain('"occurred_at" timestamp with time zone');
    expect(sqlContent).toContain('"actor_name" text NOT NULL');
    expect(sqlContent).toContain('"actor_email" text');
    expect(sqlContent).toContain('"action" text NOT NULL');
    expect(sqlContent).toContain('"entity_type" text NOT NULL');
    expect(sqlContent).toContain('"entity_id" uuid');
    expect(sqlContent).toContain('"old_values" jsonb');
    expect(sqlContent).toContain('"new_values" jsonb');
    expect(sqlContent).toContain('"audit_logs_occurred_at_idx"');
    expect(sqlContent).toContain('"audit_logs_entity_type_entity_id_idx"');
    expect(sqlContent).toContain('"audit_logs_staff_id_idx"');
    expect(sqlContent).toContain('"audit_logs_action_idx"');
    expect(sqlContent).toContain("FUNCTION audit_logs_prevent_mutation()");
    expect(sqlContent).toContain("TRIGGER audit_logs_prevent_mutation_trigger");
    expect(sqlContent).toContain('BEFORE UPDATE OR DELETE ON "audit_logs"');
    expect(sqlContent).toContain("FUNCTION audit_logs_prevent_truncate()");
    expect(sqlContent).toContain("TRIGGER audit_logs_prevent_truncate_trigger");
    expect(sqlContent).toContain('BEFORE TRUNCATE ON "audit_logs"');
  });
});
