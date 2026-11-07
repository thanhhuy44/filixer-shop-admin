/**
 * TASK-4.4 — inventory concurrency against a **real** PostgreSQL.
 *
 * The unit suite beside it (`src/orpc/__test__/inventory.test.ts`) stubs `db`,
 * so it cannot prove the one property that keeps stock honest: two adjustments
 * arriving at the same instant must not lose one. This file runs the **real**
 * procedures through the app's own pool against a real database and asserts the
 * outcome (row value, ledger rows, the quantity each call reported) rather than
 * asserting how the lock was taken. An atomic `quantity + delta` would pass
 * just as well, which is deliberate.
 *
 * Opt-in: `bun run verify` has no database, so the suite skips unless
 * `QC_TEST_DATABASE_URL` points at a **throwaway** database with migrations
 * applied. Never point it at `shop_admin` — this test writes and deletes rows.
 *
 *   QC_TEST_DATABASE_URL=postgres://…/qc_inventory_check \
 *     bun run test src/features/inventory/
 *
 * It runs under the shared jsdom environment like every other suite: the global
 * `src/test/setup.ts` touches `window`, so a node-only suite dies before its
 * first test. `pg` works there because jsdom still runs on Node.
 */
import { createProcedureClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.QC_TEST_DATABASE_URL;
const MARKER = "qc-task-4.4-concurrency";

type AdjustInput = {
  readonly variantId: string;
  readonly locationId: string;
  readonly delta: number;
  readonly reason:
    | "received"
    | "damaged"
    | "inventory_count"
    | "fulfillment"
    | "correction"
    | "transfer";
  readonly note?: string;
};

type AdjustOutput = {
  readonly quantity: number;
  readonly adjustmentId: string;
};

type TransferInput = {
  readonly variantId: string;
  readonly fromLocationId: string;
  readonly toLocationId: string;
  readonly quantity: number;
  readonly note?: string;
};

type TransferOutput = {
  readonly from: { readonly locationId: string; readonly quantity: number };
  readonly to: { readonly locationId: string; readonly quantity: number };
  readonly referenceId: string;
};

describe.skipIf(!TEST_URL)(
  "inventory concurrency (real PostgreSQL, TASK-4.4)",
  () => {
    const ids = {
      store: randomUUID(),
      user: randomUUID(),
      staff: randomUUID(),
      product: randomUUID(),
      variant: randomUUID(),
      locationA: randomUUID(),
      locationB: randomUUID(),
    };

    let sql: Client;
    let dispose: () => Promise<void>;
    let adjust: (input: AdjustInput) => Promise<AdjustOutput>;
    let transfer: (input: TransferInput) => Promise<TransferOutput>;

    const quantityAt = async (locationId: string): Promise<number> => {
      const { rows } = await sql.query<{ quantity: number }>(
        "select quantity from inventory_levels where variant_id = $1 and location_id = $2",
        [ids.variant, locationId],
      );

      if (!rows[0]) {
        throw new Error(`no inventory_levels row for location ${locationId}`);
      }

      return rows[0].quantity;
    };

    const ledgerCount = async (): Promise<number> => {
      const { rows } = await sql.query<{ count: number }>(
        "select count(*)::int as count from inventory_adjustments where variant_id = $1",
        [ids.variant],
      );

      return rows[0].count;
    };

    // Leaves the throwaway database as it found it; ordered for the FKs.
    const cleanup = async (client: Client): Promise<void> => {
      await client.query(
        "delete from inventory_adjustments where variant_id = $1",
        [ids.variant],
      );
      await client.query("delete from inventory_levels where variant_id = $1", [
        ids.variant,
      ]);
      await client.query("delete from product_variants where id = $1", [
        ids.variant,
      ]);
      await client.query("delete from products where id = $1", [ids.product]);
      await client.query("delete from locations where id = any($1::uuid[])", [
        [ids.locationA, ids.locationB],
      ]);
      await client.query("delete from staff_members where id = $1", [
        ids.staff,
      ]);
      await client.query('delete from "user" where id = $1', [ids.user]);
      await client.query("delete from stores where id = $1", [ids.store]);
      await client.end();
    };

    beforeAll(async () => {
      // `@/db/index.ts` builds its pool from `serverEnv.DATABASE_URL` at import
      // time, so the variable must be set before the router is imported — hence
      // the dynamic import below instead of a top-level one.
      process.env.DATABASE_URL = TEST_URL;

      const client = new Client({ connectionString: TEST_URL });
      await client.connect();
      sql = client;
      dispose = async () => {
        await cleanup(client);
      };

      await client.query(
        `insert into stores (id, name, currency, locale, timezone)
         values ($1, 'QC Concurrency Store', 'VND', 'vi-VN', 'Asia/Ho_Chi_Minh')`,
        [ids.store],
      );
      await client.query(
        `insert into "user" (id, email, name, email_verified)
         values ($1, $2, 'QC Concurrency', false)`,
        [ids.user, `qc-concurrency-${ids.user}@filixer.test`],
      );
      // `adjustLevel` stamps `context.staff.id` and that column has a foreign
      // key, so the guard's staff row has to exist — a fake id would violate it.
      await client.query(
        `insert into staff_members (id, user_id, store_id, role, status)
         values ($1, $2, $3, 'owner', 'active')`,
        [ids.staff, ids.user, ids.store],
      );
      await client.query(
        `insert into products (id, title, slug, status)
         values ($1, 'QC Concurrency Product', $2, 'active')`,
        [ids.product, `qc-concurrency-${ids.product}`],
      );
      await client.query(
        `insert into product_variants (id, product_id, title, sku, price)
         values ($1, $2, 'Default', $3, 1000)`,
        [ids.variant, ids.product, `QC-${ids.variant.slice(0, 8)}`],
      );
      await client.query(
        `insert into locations (id, name) values ($1, 'QC A'), ($2, 'QC B')`,
        [ids.locationA, ids.locationB],
      );

      const router = await import("@/orpc/router/inventory");
      const context = () => ({
        user: {
          id: ids.user,
          email: "qc-concurrency@filixer.test",
          name: "QC",
        },
        staff: {
          id: ids.staff,
          role: "owner",
          status: "active",
          storeId: ids.store,
        },
        store: { id: ids.store },
      });

      const adjustClient = createProcedureClient(router.adjustLevel, {
        context,
      });
      const transferClient = createProcedureClient(router.transferStock, {
        context,
      });

      adjust = (input) => adjustClient(input);
      transfer = (input) => transferClient(input);
    });

    afterAll(async () => {
      await dispose();
    });

    it("twenty simultaneous adjustments lose no update", async () => {
      await sql.query(
        `insert into inventory_levels (variant_id, location_id, quantity)
         values ($1, $2, 0)
         on conflict (variant_id, location_id) do update set quantity = 0`,
        [ids.variant, ids.locationA],
      );

      const runs = await Promise.all(
        Array.from({ length: 20 }, () =>
          adjust({
            variantId: ids.variant,
            locationId: ids.locationA,
            delta: 1,
            reason: "correction",
            note: MARKER,
          }),
        ),
      );

      expect(await quantityAt(ids.locationA)).toBe(20);

      // Each call must report its own step (1..20). Duplicates would mean two
      // calls read the same starting quantity — the lost update this guards.
      const reported = runs.map((run) => run.quantity).sort((a, b) => a - b);
      expect(reported).toEqual(
        Array.from({ length: 20 }, (_, index) => index + 1),
      );

      const { rows } = await sql.query<{ count: number; total: number }>(
        `select count(*)::int as count, coalesce(sum(delta), 0)::int as total
           from inventory_adjustments
          where variant_id = $1 and location_id = $2 and note = $3`,
        [ids.variant, ids.locationA, MARKER],
      );
      expect(rows[0]).toEqual({ count: 20, total: 20 });
    });

    it("transfer moves stock atomically and pairs the ledger rows", async () => {
      await sql.query(
        `insert into inventory_levels (variant_id, location_id, quantity)
         values ($1, $2, 0) on conflict (variant_id, location_id) do nothing`,
        [ids.variant, ids.locationB],
      );

      const fromBefore = await quantityAt(ids.locationA);
      const toBefore = await quantityAt(ids.locationB);

      const moved = await transfer({
        variantId: ids.variant,
        fromLocationId: ids.locationA,
        toLocationId: ids.locationB,
        quantity: 4,
        note: MARKER,
      });

      expect(await quantityAt(ids.locationA)).toBe(fromBefore - 4);
      expect(await quantityAt(ids.locationB)).toBe(toBefore + 4);
      expect(moved.from.quantity).toBe(fromBefore - 4);
      expect(moved.to.quantity).toBe(toBefore + 4);

      const { rows } = await sql.query<{ delta: number; reason: string }>(
        `select delta, reason from inventory_adjustments
          where reference_id = $1 order by delta`,
        [moved.referenceId],
      );
      expect(rows.map((row) => row.delta)).toEqual([-4, 4]);
      expect(rows.every((row) => row.reason === "transfer")).toBe(true);
    });

    it("refuses an adjustment that would go below zero and writes nothing", async () => {
      const before = await quantityAt(ids.locationA);
      const ledgerBefore = await ledgerCount();

      await expect(
        adjust({
          variantId: ids.variant,
          locationId: ids.locationA,
          delta: -(before + 1),
          reason: "damaged",
          note: MARKER,
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        data: { code: "INSUFFICIENT_STOCK" },
      });

      expect(await quantityAt(ids.locationA)).toBe(before);
      expect(await ledgerCount()).toBe(ledgerBefore);
    });

    it("allows an adjustment that lands exactly on zero", async () => {
      const before = await quantityAt(ids.locationA);

      const landed = await adjust({
        variantId: ids.variant,
        locationId: ids.locationA,
        delta: -before,
        reason: "correction",
        note: MARKER,
      });

      expect(landed.quantity).toBe(0);
      expect(await quantityAt(ids.locationA)).toBe(0);
    });
  },
);
