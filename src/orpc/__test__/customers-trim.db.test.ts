/**
 * Real PostgreSQL verification for TASK-15.14 — the customer write paths must
 * trim at the schema boundary, persist the trimmed value, and refuse to remove
 * a customer's last identifier.
 *
 * The gap this closes: `.min(1)` counts `"   "` as a value of length 3, so a
 * blank street line was accepted, and every padded value was stored verbatim.
 * Unit tests can prove the schema parses to the trimmed value; only a real
 * database proves what actually landed in the column.
 *
 * Opt-in: skips unless QC_TEST_DATABASE_URL is set. `getTestDatabaseUrl()`
 * fails closed when the URL points at the production database name.
 */
import { createProcedureClient } from "@orpc/server";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type * as CustomersRouterModule from "@/orpc/router/customers.ts";
import type { CreateCustomerInput } from "@/orpc/schema/customer.ts";
import { getTestDatabaseUrl } from "@/test/db-url.ts";

const TEST_URL = getTestDatabaseUrl();
const MARKER = `qc-trim-${crypto.randomUUID().slice(0, 8)}`;

describe.skipIf(!TEST_URL)(
  "customer trim + last-identifier guard (real PostgreSQL)",
  () => {
    const ids = {
      store: crypto.randomUUID(),
      user: crypto.randomUUID(),
      staff: crypto.randomUUID(),
    };

    let sql: Client | undefined;
    let customersRouter: typeof CustomersRouterModule;
    const createdCustomerIds: string[] = [];

    const db = (): Client => {
      if (!sql) throw new Error("test database client is not connected");
      return sql;
    };

    const context = () => ({
      user: { id: ids.user, email: "qc-trim@filixer.test", name: "QC Trim" },
      staff: {
        id: ids.staff,
        role: "owner" as const,
        status: "active" as const,
        storeId: ids.store,
      },
      store: { id: ids.store },
    });

    const createCustomer = async (
      input: CreateCustomerInput,
    ): Promise<string> => {
      const client = createProcedureClient(customersRouter.createCustomer, {
        context,
      });
      const created = await client(input);
      createdCustomerIds.push(created.id);
      return created.id;
    };

    const rowOf = async (
      customerId: string,
    ): Promise<{
      first_name: string | null;
      last_name: string | null;
      email: string | null;
      phone: string | null;
    }> => {
      const res = await db().query(
        `select first_name, last_name, email, phone from customers where id = $1`,
        [customerId],
      );
      return res.rows[0];
    };

    beforeAll(async () => {
      process.env.DATABASE_URL = TEST_URL!;

      sql = new Client({ connectionString: TEST_URL });
      await sql.connect();

      await db().query(
        `insert into stores (id, name, currency, locale, timezone)
         values ($1, 'QC Trim Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')`,
        [ids.store],
      );
      await db().query(
        `insert into "user" (id, email, name, email_verified)
         values ($1, $2, 'QC Trim Tester', false)`,
        [ids.user, `${MARKER}-staff@filixer.test`],
      );
      await db().query(
        `insert into staff_members (id, user_id, store_id, role, status)
         values ($1, $2, $3, 'owner', 'active')`,
        [ids.staff, ids.user, ids.store],
      );

      customersRouter = await import("@/orpc/router/customers.ts");
    });

    afterAll(async () => {
      if (!sql) return;
      // Addresses and notes cascade with the customer row.
      if (createdCustomerIds.length > 0) {
        await db().query(`delete from customers where id = any($1::uuid[])`, [
          createdCustomerIds,
        ]);
      }
      await db().query("delete from staff_members where id = $1", [ids.staff]);
      await db().query('delete from "user" where id = $1', [ids.user]);
      await db().query("delete from stores where id = $1", [ids.store]);
      await db().end();
    });

    it("persists trimmed identifiers on create", async () => {
      const customerId = await createCustomer({
        firstName: "  Nguyễn  ",
        lastName: "  Văn A  ",
        phone: "  0901234567  ",
      });

      expect(await rowOf(customerId)).toMatchObject({
        first_name: "Nguyễn",
        last_name: "Văn A",
        phone: "0901234567",
      });
    });

    it("persists trimmed identifiers on update", async () => {
      const customerId = await createCustomer({
        firstName: "An",
        email: `${MARKER}-update@filixer.test`,
      });

      const client = createProcedureClient(customersRouter.updateCustomer, {
        context,
      });
      await client({
        id: customerId,
        firstName: "  Trần  ",
        lastName: "  B  ",
        phone: "  0912345678  ",
      });

      expect(await rowOf(customerId)).toMatchObject({
        first_name: "Trần",
        last_name: "B",
        phone: "0912345678",
      });
    });

    it("allows clearing a name while the customer still has an email", async () => {
      const email = `${MARKER}-clearable@filixer.test`;
      const customerId = await createCustomer({ firstName: "An", email });

      const client = createProcedureClient(customersRouter.updateCustomer, {
        context,
      });
      await client({ id: customerId, firstName: "   " });

      expect(await rowOf(customerId)).toMatchObject({
        first_name: null,
        email,
      });
    });

    it("refuses to clear the last identifier and writes nothing", async () => {
      const email = `${MARKER}-last@filixer.test`;
      const customerId = await createCustomer({ email });

      const client = createProcedureClient(customersRouter.updateCustomer, {
        context,
      });

      await expect(
        client({ id: customerId, email: null, firstName: "   " }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message:
          "At least one of firstName, lastName, email or phone is required",
      });

      // The rejected write must not have touched the row.
      expect(await rowOf(customerId)).toMatchObject({
        first_name: null,
        email,
      });
    });

    it("trims address fields and stores blanks as null", async () => {
      const customerId = await createCustomer({
        firstName: "An",
        email: `${MARKER}-address@filixer.test`,
      });

      const client = createProcedureClient(customersRouter.addCustomerAddress, {
        context,
      });
      const address = await client({
        customerId,
        addressLine1: "  123 Lê Lợi  ",
        city: "  HCM  ",
        province: "  ",
        phone: "  0901234567  ",
      });

      expect(address).toMatchObject({
        addressLine1: "123 Lê Lợi",
        city: "HCM",
        province: null,
        phone: "0901234567",
      });
    });

    it("rejects whitespace-only required address fields", async () => {
      const customerId = await createCustomer({
        firstName: "An",
        email: `${MARKER}-blank-address@filixer.test`,
      });

      const client = createProcedureClient(customersRouter.addCustomerAddress, {
        context,
      });

      await expect(
        client({ customerId, addressLine1: "   ", city: "  " }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      const countRes = await db().query(
        `select count(*)::int as cnt from customer_addresses where customer_id = $1`,
        [customerId],
      );
      expect(countRes.rows[0].cnt).toBe(0);
    });

    it("trims the address nested in createCustomer", async () => {
      const customerId = await createCustomer({
        firstName: "An",
        email: `${MARKER}-nested@filixer.test`,
        address: {
          addressLine1: "  45 Nguyễn Huệ  ",
          city: "  Hà Nội  ",
          province: "  ",
          // Stated explicitly like the form's `toCreateInput` does, so the
          // payload is complete instead of leaning on the schema defaults.
          country: "VN",
          isDefault: true,
        },
      });

      const res = await db().query(
        `select address_line1, city, province from customer_addresses where customer_id = $1`,
        [customerId],
      );
      expect(res.rows[0]).toMatchObject({
        address_line1: "45 Nguyễn Huệ",
        city: "Hà Nội",
        province: null,
      });
    });
  },
);
