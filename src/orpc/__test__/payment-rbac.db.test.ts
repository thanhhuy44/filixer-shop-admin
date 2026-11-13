/**
 * Real PostgreSQL verification for TASK-15.10 — payment configuration is
 * owner-only.
 *
 * A unit test can prove the guard throws; only a real database proves the row
 * did not change. That distinction is the whole point of the task: QC found a
 * manager could rewrite the surface that holds gateway credentials.
 *
 * Opt-in: skips unless QC_TEST_DATABASE_URL is set. `getTestDatabaseUrl()`
 * fails closed when the URL points at the production database name.
 */
import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getTestDatabaseUrl } from "@/test/db-url.ts";

const TEST_URL = getTestDatabaseUrl();

describe.skipIf(!TEST_URL)(
  "payment configuration is owner-only (real PostgreSQL)",
  () => {
    const ids = {
      store: randomUUID(),
      ownerUser: randomUUID(),
      ownerStaff: randomUUID(),
      managerUser: randomUUID(),
      managerStaff: randomUUID(),
    };

    let sql: Client | undefined;
    const createdZoneIds: string[] = [];

    const db = (): Client => {
      if (!sql) throw new Error("test database client is not connected");
      return sql;
    };

    const rowOf = async (
      provider: string,
    ): Promise<{ title: string; is_enabled: boolean } | undefined> => {
      const res = await db().query(
        `select title, is_enabled from payment_methods where provider = $1`,
        [provider],
      );
      return res.rows[0];
    };

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL!;

      sql = new Client({ connectionString: TEST_URL });
      await sql.connect();

      await sql.query(
        `insert into stores (id, name, currency, locale, timezone)
         values ($1, 'QC Payment RBAC Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')`,
        [ids.store],
      );

      for (const [userId, staffId, role] of [
        [ids.ownerUser, ids.ownerStaff, "owner"],
        [ids.managerUser, ids.managerStaff, "manager"],
      ] as const) {
        await sql.query(
          `insert into "user" (id, email, name, email_verified)
           values ($1, $2, 'QC Payment Staff', false)`,
          [userId, `qc-payment-${userId}@filixer.test`],
        );
        await sql.query(
          `insert into staff_members (id, user_id, store_id, role, status)
           values ($1, $2, $3, $4, 'active')`,
          [staffId, userId, ids.store, role],
        );
      }
    });

    afterAll(async () => {
      if (!sql) return;
      if (createdZoneIds.length > 0) {
        await db().query(
          `delete from shipping_zones where id = any($1::uuid[])`,
          [createdZoneIds],
        );
      }
      await db().query(`delete from payment_methods where provider = $1`, [
        "vnpay",
      ]);
      await db().query(`delete from staff_members where store_id = $1`, [
        ids.store,
      ]);
      await db().query(`delete from "user" where id = any($1::uuid[])`, [
        [ids.ownerUser, ids.managerUser],
      ]);
      await db().query(`delete from stores where id = $1`, [ids.store]);
      await db().end();
    });

    it("lets the owner write the payment configuration", async () => {
      const client = createProcedureClient(
        (await import("@/orpc/router/payments.ts")).updatePaymentMethod,
        {
          context: {
            user: { id: ids.ownerUser, email: "x", name: "Owner" },
          },
        },
      );

      await client({
        provider: "vnpay",
        title: "VNPay (owner)",
        isEnabled: true,
      });

      expect(await rowOf("vnpay")).toMatchObject({
        title: "VNPay (owner)",
        is_enabled: true,
      });
    });

    it("rejects a manager and leaves the stored row untouched", async () => {
      const before = await rowOf("vnpay");
      expect(before).toBeDefined();

      const client = createProcedureClient(
        (await import("@/orpc/router/payments.ts")).updatePaymentMethod,
        {
          context: {
            user: { id: ids.managerUser, email: "x", name: "Manager" },
          },
        },
      );

      await expect(
        client({
          provider: "vnpay",
          title: "VNPay (manager hijack)",
          isEnabled: false,
          settingsJson: { tmnCode: "HIJACKED" },
        }),
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: expect.stringContaining(
          "not authorized to change store financial",
        ),
      });

      // The point of the task: the write must not have landed, not even partly.
      expect(await rowOf("vnpay")).toEqual(before);
    });

    it("still lets the manager read the configuration", async () => {
      const client = createProcedureClient(
        (await import("@/orpc/router/payments.ts")).listPaymentMethods,
        {
          context: {
            user: { id: ids.managerUser, email: "x", name: "Manager" },
          },
        },
      );

      // `settings:partial` keeps the read surface for a manager; only the write
      // is owner-only. The row seeded above must be visible to them.
      const methods = (await client({})) as Array<{
        provider: string;
        title: string;
      }>;
      const vnpay = methods.find((m) => m.provider === "vnpay");

      expect(vnpay).toMatchObject({
        provider: "vnpay",
        title: "VNPay (owner)",
      });
    });

    it("keeps settings:partial for non-financial settings — a manager still renames a shipping zone", async () => {
      const managerContext = {
        user: { id: ids.managerUser, email: "x", name: "Manager" },
      };

      const createZone = createProcedureClient(
        (await import("@/orpc/router/shipping.ts")).createShippingZone,
        { context: managerContext },
      );
      const zone = await createZone({
        name: "Zone (manager)",
        countries: ["vn"],
      });
      createdZoneIds.push(zone.id);

      const updateZone = createProcedureClient(
        (await import("@/orpc/router/shipping.ts")).updateShippingZone,
        { context: managerContext },
      );
      const renamed = await updateZone({
        id: zone.id,
        name: "Zone renamed by manager",
      });

      // The owner-only rule is scoped to payment configuration. Every other
      // `settings` write keeps admitting a manager, which is what
      // `settings:partial` has always meant in `ROLE_PERMISSIONS`.
      expect(renamed.name).toBe("Zone renamed by manager");
    });

    it("keeps the guard on the write path only — an unauthenticated call still fails", async () => {
      const client = createProcedureClient(
        (await import("@/orpc/router/payments.ts")).updatePaymentMethod,
        { context: {} },
      );

      await expect(
        client({ provider: "vnpay", title: "no session" }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  },
);
