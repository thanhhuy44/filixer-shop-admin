/**
 * One save, one row — the database half of the address-dialog fix.
 *
 * The UI half (`detail.test.tsx`) proves the dialog closes after a successful
 * save. That is necessary but not sufficient: the bug QC measured was a real
 * duplicate row, so the property that matters is "one `addAddress` call inserts
 * exactly one address, and at most one of them stays default". A UI test cannot
 * see that, and a stubbed `db` cannot either.
 *
 * Opt-in: `bun run verify` has no database, so this suite skips unless
 * `QC_TEST_DATABASE_URL` points at a **throwaway** database with migrations
 * applied. Never point it at `shop_admin` — it writes and deletes rows.
 *
 *   QC_TEST_DATABASE_URL=postgres://…/qc_inventory_check \
 *     bun run test src/features/customers/
 */
import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.QC_TEST_DATABASE_URL;
const MARKER = "qc-address-once";

type Created = { readonly id: string };
type AddressInput = {
  readonly customerId: string;
  readonly addressLine1: string;
  readonly city: string;
  readonly isDefault: boolean;
};

describe.skipIf(!TEST_URL)("customers addAddress (real PostgreSQL)", () => {
  const ids = {
    store: randomUUID(),
    user: randomUUID(),
    staff: randomUUID(),
  };

  let sql: Client;
  let create: (input: Record<string, unknown>) => Promise<Created>;
  let addAddress: (input: AddressInput) => Promise<unknown>;

  const addressRows = async (
    customerId: string,
  ): Promise<{ total: number; defaults: number }> => {
    const { rows } = await sql.query<{ total: number; defaults: number }>(
      `select count(*)::int as total,
              count(*) filter (where is_default)::int as defaults
         from customer_addresses
        where customer_id = $1`,
      [customerId],
    );

    return rows[0] ?? { total: 0, defaults: 0 };
  };

  beforeAll(async () => {
    // `@/db/index.ts` reads `serverEnv.DATABASE_URL` at import time, so the
    // variable has to be set before the router is imported.
    process.env.DATABASE_URL = TEST_URL;

    const client = new Client({ connectionString: TEST_URL });
    await client.connect();
    sql = client;

    await client.query(
      `insert into stores (id, name, currency, locale, timezone)
       values ($1, 'QC Address Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')`,
      [ids.store],
    );
    await client.query(
      `insert into "user" (id, email, name, email_verified)
       values ($1, $2, 'QC Address', false)`,
      [ids.user, `qc-address-${ids.user}@filixer.test`],
    );
    // The directory guard resolves the staff row, and `customer_notes` stamps
    // `staff_id` with a foreign key, so the row has to be real.
    await client.query(
      `insert into staff_members (id, user_id, store_id, role, status)
       values ($1, $2, $3, 'owner', 'active')`,
      [ids.staff, ids.user, ids.store],
    );

    const router = await import("@/orpc/router/customers");
    const context = () => ({
      user: { id: ids.user, email: "qc-address@filixer.test", name: "QC" },
      staff: {
        id: ids.staff,
        role: "owner",
        status: "active",
        storeId: ids.store,
      },
      store: { id: ids.store },
    });

    const createClient = createProcedureClient(router.createCustomer, {
      context,
    });
    const addressClient = createProcedureClient(router.addCustomerAddress, {
      context,
    });

    create = (input) => createClient(input);
    addAddress = (input) => addressClient(input);
  });

  afterAll(async () => {
    await sql.query(
      `delete from customer_addresses
        where customer_id in (select id from customers where last_name = $1)`,
      [MARKER],
    );
    await sql.query(
      `delete from customer_notes
        where customer_id in (select id from customers where last_name = $1)`,
      [MARKER],
    );
    await sql.query("delete from customers where last_name = $1", [MARKER]);
    await sql.query("delete from staff_members where id = $1", [ids.staff]);
    await sql.query('delete from "user" where id = $1', [ids.user]);
    await sql.query("delete from stores where id = $1", [ids.store]);
    await sql.end();
  });

  it("writes exactly one address per save", async () => {
    const customer = await create({ firstName: "QC", lastName: MARKER });

    await addAddress({
      customerId: customer.id,
      addressLine1: "12 Lê Lợi",
      city: "HCM",
      isDefault: true,
    });

    expect(await addressRows(customer.id)).toEqual({ total: 1, defaults: 1 });
  });

  it("keeps at most one default address when a second save arrives", async () => {
    const customer = await create({ firstName: "QC", lastName: MARKER });

    await addAddress({
      customerId: customer.id,
      addressLine1: "12 Lê Lợi",
      city: "HCM",
      isDefault: true,
    });
    // The duplicate the old dialog allowed with one extra click. The database
    // accepts it — it cannot know the operator meant the same address twice —
    // which is exactly why the dialog has to close on success.
    await addAddress({
      customerId: customer.id,
      addressLine1: "12 Lê Lợi",
      city: "HCM",
      isDefault: true,
    });

    expect(await addressRows(customer.id)).toEqual({ total: 2, defaults: 1 });
  });
});
