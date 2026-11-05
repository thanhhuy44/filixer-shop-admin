import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Client } from "pg";
import { describe, expect, it } from "vitest";

import { auditLogs } from "@/db/schema.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

describe("Audit Logs Schema & Invariants (TASK-10.1a)", () => {
  it("defines audit_logs table with required columns, constraints, and indexes", () => {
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

  it("includes migration file with DDL statements and append-only trigger", () => {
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
  });

  describe.skipIf(!getTestDatabaseUrl())(
    "real PostgreSQL append-only trigger and actor snapshot verification",
    () => {
      it("proves append-only invariant: insert OK, update & delete strictly blocked by trigger, multiple inserts succeed, and staff delete succeeds", async () => {
        const testUrl = getTestDatabaseUrl()!;
        const client = new Client({ connectionString: testUrl });
        await client.connect();

        const testIds = {
          store: crypto.randomUUID(),
          user: crypto.randomUUID(),
          staff: crypto.randomUUID(),
          auditLog1: crypto.randomUUID(),
          auditLog2: crypto.randomUUID(),
          auditLog3: crypto.randomUUID(),
        };

        try {
          // 1. Setup staff prerequisite
          await client.query(
            `INSERT INTO stores (id, name, currency, locale, timezone)
             VALUES ($1, 'Audit Test Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')
             ON CONFLICT (id) DO NOTHING`,
            [testIds.store],
          );
          await client.query(
            `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
             VALUES ($1, 'Audit Admin User', $2, true, NOW(), NOW())
             ON CONFLICT (id) DO NOTHING`,
            [testIds.user, `audit-user-${testIds.user}@filixer.test`],
          );
          await client.query(
            `INSERT INTO staff_members (id, user_id, store_id, role, status)
             VALUES ($1, $2, $3, 'owner', 'active')
             ON CONFLICT (id) DO NOTHING`,
            [testIds.staff, testIds.user, testIds.store],
          );

          // Phép 1: Insert OK
          const insertRes = await client.query(
            `INSERT INTO audit_logs (id, staff_id, actor_name, actor_email, action, entity_type, entity_id, old_values, new_values, ip, user_agent)
             VALUES ($1, $2, 'Alice Owner', 'alice@filixer.test', 'product.update_price', 'product', $3, '{"price": 100000}', '{"price": 120000}', '127.0.0.1', 'Vitest')
             RETURNING id, occurred_at, actor_name, action`,
            [testIds.auditLog1, testIds.staff, crypto.randomUUID()],
          );
          expect(insertRes.rows.length).toBe(1);
          expect(insertRes.rows[0].id).toBe(testIds.auditLog1);
          expect(insertRes.rows[0].actor_name).toBe("Alice Owner");
          expect(insertRes.rows[0].action).toBe("product.update_price");
          expect(insertRes.rows[0].occurred_at).toBeDefined();

          // Phép 2: UPDATE is strictly blocked by trigger
          await expect(
            client.query(
              `UPDATE audit_logs SET action = 'tampered' WHERE id = $1`,
              [testIds.auditLog1],
            ),
          ).rejects.toThrow(/audit_logs is append-only/);

          // Phép 3: DELETE is strictly blocked by trigger
          await expect(
            client.query(`DELETE FROM audit_logs WHERE id = $1`, [
              testIds.auditLog1,
            ]),
          ).rejects.toThrow(/audit_logs is append-only/);

          // Phép 4: Trigger does NOT block successive inserts
          const insert2 = await client.query(
            `INSERT INTO audit_logs (id, staff_id, actor_name, action, entity_type)
             VALUES ($1, $2, 'Alice Owner', 'inventory.adjust', 'inventory')
             RETURNING id`,
            [testIds.auditLog2, testIds.staff],
          );
          const insert3 = await client.query(
            `INSERT INTO audit_logs (id, staff_id, actor_name, action, entity_type)
             VALUES ($1, $2, 'Alice Owner', 'order.refund', 'order')
             RETURNING id`,
            [testIds.auditLog3, testIds.staff],
          );
          expect(insert2.rows.length).toBe(1);
          expect(insert3.rows.length).toBe(1);

          // Phép 5: staff deletion independence (No FK conflict with append-only)
          // Deleting staff_members succeeds and does NOT attempt UPDATE/DELETE on audit_logs
          await client.query(`DELETE FROM staff_members WHERE id = $1`, [
            testIds.staff,
          ]);

          // Verify audit_logs row remains completely intact with original staff_id and actor_name
          const checkRes = await client.query(
            `SELECT id, staff_id, actor_name, action FROM audit_logs WHERE id = $1`,
            [testIds.auditLog1],
          );
          expect(checkRes.rows.length).toBe(1);
          expect(checkRes.rows[0].staff_id).toBe(testIds.staff);
          expect(checkRes.rows[0].actor_name).toBe("Alice Owner");
          expect(checkRes.rows[0].action).toBe("product.update_price");
        } finally {
          // Cleanup test prerequisites
          await client.query(`DELETE FROM staff_members WHERE id = $1`, [
            testIds.staff,
          ]);
          await client.query(`DELETE FROM "user" WHERE id = $1`, [
            testIds.user,
          ]);
          await client.query(`DELETE FROM stores WHERE id = $1`, [
            testIds.store,
          ]);
          await client.end();
        }
      });
    },
  );
});
