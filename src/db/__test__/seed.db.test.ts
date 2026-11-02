import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.QC_TEST_DATABASE_URL;

describe.skipIf(!TEST_URL)(
  "database seeder (real PostgreSQL idempotency)",
  () => {
    let pgClient: Client | undefined;
    const marker = `test-seed-${randomUUID().slice(0, 8)}`;
    const testOwnerEmail = `${marker}@filixer.test`;
    const testOwnerPassword = "SeedOwner-2026!";
    const testOwnerName = "Test Seeder Owner";
    const testStoreName = `Store ${marker}`;

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL;
      const client = new Client({ connectionString: TEST_URL });
      await client.connect();
      pgClient = client;
    });

    afterAll(async () => {
      if (pgClient) {
        // Clean up seeded user and accounts created by better-auth
        await pgClient.query(`DELETE FROM "user" WHERE email = $1`, [
          testOwnerEmail,
        ]);
        await pgClient.end();
      }
    });

    it("proves idempotent initial owner creation: running seed twice creates no duplicate user or staff", async () => {
      const { seed } = await import("@/db/seed.ts");
      const { auth } = await import("@/lib/auth.ts");

      const initialStoreCountRes = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM stores`,
      );
      const initialStoreCount = initialStoreCountRes.rows[0].cnt;

      // Lần 1: Chạy seed lần đầu
      const run1 = await seed({
        ownerEmail: testOwnerEmail,
        ownerPassword: testOwnerPassword,
        ownerName: testOwnerName,
        storeName: testStoreName,
      });

      expect(run1.createdNewUser).toBe(true);
      expect(run1.storeId).toBeDefined();
      expect(run1.userId).toBeDefined();
      expect(run1.staffId).toBeDefined();

      // Verify store count
      const storeCountRes1 = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM stores`,
      );
      // If store existed before, count didn't increase; if empty before, count is 1
      expect(storeCountRes1.rows[0].cnt).toBe(
        initialStoreCount === 0 ? 1 : initialStoreCount,
      );

      // Verify 1 user in DB
      const userRes1 = await pgClient!.query(
        `SELECT id, name, email FROM "user" WHERE email = $1`,
        [testOwnerEmail],
      );
      expect(userRes1.rows.length).toBe(1);

      // Verify staff_members has role = 'owner'
      const staffRes1 = await pgClient!.query(
        `SELECT id, role, status FROM staff_members WHERE user_id = $1 AND store_id = $2`,
        [run1.userId, run1.storeId],
      );
      expect(staffRes1.rows.length).toBe(1);
      expect(staffRes1.rows[0].role).toBe("owner");
      expect(staffRes1.rows[0].status).toBe("active");

      // Verify that better-auth password authentication works with the seeded password
      const signInRes = await auth.api.signInEmail({
        body: {
          email: testOwnerEmail,
          password: testOwnerPassword,
        },
      });
      expect(signInRes.user).toBeDefined();
      expect(signInRes.user.email).toBe(testOwnerEmail);

      // Lần 2: Chạy seed lần thứ hai với cùng tham số
      const run2 = await seed({
        ownerEmail: testOwnerEmail,
        ownerPassword: testOwnerPassword,
        ownerName: testOwnerName,
        storeName: testStoreName,
      });

      expect(run2.createdNewUser).toBe(false);
      expect(run2.storeId).toBe(run1.storeId);
      expect(run2.userId).toBe(run1.userId);
      expect(run2.staffId).toBe(run1.staffId);

      // Assert: User count must still be exactly 1 (no duplicate user created)
      const userRes2 = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM "user" WHERE email = $1`,
        [testOwnerEmail],
      );
      expect(userRes2.rows[0].cnt).toBe(1);

      // Assert: Store count remains strictly identical (no duplicate stores created)
      const storeCountRes2 = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM stores`,
      );
      expect(storeCountRes2.rows[0].cnt).toBe(storeCountRes1.rows[0].cnt);

      // Assert: Staff record count must still be exactly 1 with role owner
      const staffRes2 = await pgClient!.query(
        `SELECT count(*)::int as cnt FROM staff_members WHERE user_id = $1 AND store_id = $2`,
        [run1.userId, run1.storeId],
      );
      expect(staffRes2.rows[0].cnt).toBe(1);
    }, 15000);
  },
);
