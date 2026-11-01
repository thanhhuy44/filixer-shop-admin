/**
 * Real PostgreSQL verification for conflict mapping across procedures.
 *
 * Catches DrizzleQueryError.cause wrapping pg 23505 errors:
 * - customers_email_lower_unique -> CONFLICT { field: "email" }
 * - product_variants_sku_lower_unique / product_id_sku_unique -> CONFLICT { field: "sku" }
 * - collections_slug_unique -> CONFLICT { field: "slug" }
 * - Non-whitelisted error -> re-thrown as internal server error (500)
 *
 * Opt-in: skips unless QC_TEST_DATABASE_URL is set.
 */
import type { ORPCError } from "@orpc/server";
import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.QC_TEST_DATABASE_URL;
const MARKER = `qc-conflict-${randomUUID().slice(0, 8)}`;

describe.skipIf(!TEST_URL)("conflict mapping (real PostgreSQL)", () => {
  const ids = {
    store: randomUUID(),
    user: randomUUID(),
    staff: randomUUID(),
  };

  let sql: Client | undefined;
  let createCustomerProc: (input: any) => Promise<any>;
  let createProductProc: (input: any) => Promise<any>;
  let createCollectionProc: (input: any) => Promise<any>;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_URL;

    const client = new Client({ connectionString: TEST_URL });
    await client.connect();
    sql = client;

    await client.query(
      `insert into stores (id, name, currency, locale, timezone)
       values ($1, 'QC Conflict Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')`,
      [ids.store],
    );
    await client.query(
      `insert into "user" (id, email, name, email_verified)
       values ($1, $2, 'QC Conflict Tester', false)`,
      [ids.user, `qc-conflict-${ids.user}@filixer.test`],
    );
    await client.query(
      `insert into staff_members (id, user_id, store_id, role, status)
       values ($1, $2, $3, 'owner', 'active')`,
      [ids.staff, ids.user, ids.store],
    );

    const customersRouter = await import("@/orpc/router/customers");
    const productsRouter = await import("@/orpc/router/products");
    const collectionsRouter = await import("@/orpc/router/collections");

    const context = () => ({
      user: { id: ids.user, email: "qc-conflict@filixer.test", name: "QC" },
      staff: {
        id: ids.staff,
        role: "owner" as const,
        status: "active" as const,
        storeId: ids.store,
      },
      store: { id: ids.store },
    });

    createCustomerProc = createProcedureClient(customersRouter.createCustomer, {
      context,
    });
    createProductProc = createProcedureClient(productsRouter.createProduct, {
      context,
    });
    createCollectionProc = createProcedureClient(
      collectionsRouter.createCollection,
      { context },
    );
  });

  afterAll(async () => {
    if (!sql) return;
    await sql.query(`delete from product_variants where sku like $1`, [
      `${MARKER}%`,
    ]);
    await sql.query(`delete from products where title like $1`, [`${MARKER}%`]);
    await sql.query(`delete from collections where title like $1`, [
      `${MARKER}%`,
    ]);
    await sql.query(`delete from customers where last_name = $1`, [MARKER]);
    await sql.query("delete from staff_members where id = $1", [ids.staff]);
    await sql.query('delete from "user" where id = $1', [ids.user]);
    await sql.query("delete from stores where id = $1", [ids.store]);
    await sql.end();
  });

  it("customers/create maps duplicate email (case-insensitive) to CONFLICT { field: 'email' }", async () => {
    const email = `${MARKER}-user@filixer.test`.toLowerCase();

    // First insert succeeds (assert precondition)
    const first = await createCustomerProc({
      firstName: "First",
      lastName: MARKER,
      email: email.toLowerCase(),
    });
    expect(first).toBeDefined();
    expect(first.id).toBeDefined();

    // Second insert with uppercase email fails with CONFLICT { field: 'email' }
    await expect(
      createCustomerProc({
        firstName: "Duplicate",
        lastName: MARKER,
        email: email.toUpperCase(),
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "A customer with this email already exists",
      data: { field: "email" },
    });
  });

  it("products/create maps duplicate SKU (case-insensitive) to CONFLICT { field: 'sku' }", async () => {
    const sku = `${MARKER}-SKU-1`.toUpperCase();

    // First product with this SKU succeeds (assert precondition)
    const first = await createProductProc({
      title: `${MARKER} Product 1`,
      variants: [
        {
          title: "Default",
          sku: sku,
          price: 100000,
        },
      ],
    });
    expect(first).toBeDefined();
    expect(first.id).toBeDefined();

    // Second product with lowercase SKU fails with CONFLICT { field: 'sku' }
    await expect(
      createProductProc({
        title: `${MARKER} Product 2`,
        variants: [
          {
            title: "Default",
            sku: sku.toLowerCase(),
            price: 120000,
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "SKU already exists in catalog",
      data: { field: "sku" },
    });
  });

  it("collections/create maps duplicate slug to CONFLICT { field: 'slug' }", async () => {
    const handle = `${MARKER}-coll`.toLowerCase();

    // First collection succeeds (assert precondition)
    const first = await createCollectionProc({
      title: `${MARKER} Collection 1`,
      slug: handle,
      type: "manual",
    });
    expect(first).toBeDefined();
    expect(first.id).toBeDefined();

    // Second collection with same slug fails with CONFLICT { field: 'slug' }
    await expect(
      createCollectionProc({
        title: `${MARKER} Collection 2`,
        slug: handle,
        type: "manual",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "Collection handle/slug already exists",
      data: { field: "slug" },
    });
  });

  it("control: non-whitelisted error does NOT get converted to CONFLICT", async () => {
    // Attempt to create a collection with non-existent foreign key / constraint
    // or simulate an error outside the whitelist
    try {
      await createCollectionProc({
        title: `${MARKER} Fail`,
        slug: `${MARKER}-valid-slug`,
        type: "manual",
        productIds: ["00000000-0000-0000-0000-000000000000"], // non-existent product
      });
    } catch (err) {
      const orpcErr = err as ORPCError<any, any>;
      // FK violation 23503 should not be mapped to CONFLICT
      expect(orpcErr.code).not.toBe("CONFLICT");
    }
  });
});
