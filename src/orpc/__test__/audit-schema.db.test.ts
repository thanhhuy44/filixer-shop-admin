import { Client } from "pg";
import { describe, expect, it } from "vitest";

import { getTestDatabaseUrl } from "@/test/db-url.ts";

describe.skipIf(!getTestDatabaseUrl())(
  "audit_logs append-only database invariants (real PostgreSQL)",
  () => {
    it("proves append-only invariant: insert OK, update/delete/truncate strictly blocked by triggers, successive inserts succeed, and staff delete succeeds", async () => {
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

        // Phép 4: TRUNCATE is strictly blocked by trigger
        await expect(client.query(`TRUNCATE TABLE audit_logs`)).rejects.toThrow(
          /audit_logs is append-only/,
        );

        // Verify row still exists after attempted truncate
        const countRes = await client.query(
          `SELECT count(*)::int as cnt FROM audit_logs WHERE id = $1`,
          [testIds.auditLog1],
        );
        expect(countRes.rows[0].cnt).toBe(1);

        // Phép 5: Trigger does NOT block successive inserts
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

        // Phép 6: staff deletion independence (No FK conflict with append-only)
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
        await client.query(`DELETE FROM "user" WHERE id = $1`, [testIds.user]);
        await client.query(`DELETE FROM stores WHERE id = $1`, [testIds.store]);
        await client.end();
      }
    });
  },
);
