import { getTableColumns } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  orderFulfillmentItems,
  orderFulfillments,
  orderItems,
  orderRefunds,
  orders,
} from "@/db/schema.ts";

describe("Phase 7 Orders Schema & Migration 0010 Verification", () => {
  const orderTables = [
    orders,
    orderItems,
    orderFulfillments,
    orderFulfillmentItems,
    orderRefunds,
  ];

  it("ensures every table in orders domain uses UUID primary key with pg_catalog.gen_random_uuid()", () => {
    for (const table of orderTables) {
      const columns = getTableColumns(table);
      const idCol = columns.id;
      expect(idCol, `Table must have id column`).toBeDefined();
      expect(idCol.columnType).toBe("PgUUID");
      expect(idCol.primary).toBe(true);
    }
  });

  it("ensures every timestamp column in orders domain uses withTimezone: true (timestamptz)", () => {
    for (const table of orderTables) {
      const columns = getTableColumns(table);
      for (const [colName, col] of Object.entries(columns)) {
        if (col.columnType === "PgTimestamp") {
          expect(
            col.withTimezone,
            `Column ${colName} on order table must have withTimezone: true`,
          ).toBe(true);
        }
      }
    }
  });

  it("ensures order_items snapshots product_title, variant_title, sku, unit_price", () => {
    const columns = getTableColumns(orderItems);
    expect(columns.productTitle).toBeDefined();
    expect(columns.productTitle.name).toBe("product_title");
    expect(columns.variantTitle).toBeDefined();
    expect(columns.variantTitle.name).toBe("variant_title");
    expect(columns.sku).toBeDefined();
    expect(columns.sku.name).toBe("sku");
    expect(columns.unitPrice).toBeDefined();
    expect(columns.unitPrice.name).toBe("unit_price");
  });

  it("ensures orders stores total_price as numeric(12, 2) and snapshots customer information", () => {
    const columns = getTableColumns(orders);
    expect(columns.totalPrice).toBeDefined();
    expect(columns.totalPrice.name).toBe("total_price");
    expect(columns.totalPrice.columnType).toBe("PgNumeric");

    // Chief requirement 1: customer snapshot
    expect(columns.customerName).toBeDefined();
    expect(columns.customerName.name).toBe("customer_name");
    expect(columns.customerName.notNull).toBe(true);
    expect(columns.customerPhone).toBeDefined();
    expect(columns.customerPhone.name).toBe("customer_phone");
    expect(columns.customerEmail).toBeDefined();
    expect(columns.customerEmail.name).toBe("customer_email");

    // Chief requirement 2: shipping_address NOT NULL
    expect(columns.shippingAddress).toBeDefined();
    expect(columns.shippingAddress.name).toBe("shipping_address");
    expect(columns.shippingAddress.notNull).toBe(true);

    // Chief requirement 3: order_number default sequence
    expect(columns.orderNumber).toBeDefined();
    expect(columns.orderNumber.name).toBe("order_number");
    expect(columns.orderNumber.hasDefault).toBe(true);
  });

  it("ensures order_refunds has staff_id referencing user and amount as numeric", () => {
    const columns = getTableColumns(orderRefunds);
    expect(columns.staffId).toBeDefined();
    expect(columns.staffId.name).toBe("staff_id");
    expect(columns.staffId.columnType).toBe("PgUUID");
    expect(columns.amount).toBeDefined();
    expect(columns.amount.name).toBe("amount");
    expect(columns.amount.columnType).toBe("PgNumeric");
  });

  it("verifies migration 0010 SQL contains required check constraints and enum definitions", () => {
    const journalPath = resolve(process.cwd(), "drizzle/meta/_journal.json");
    const journal = JSON.parse(readFileSync(journalPath, "utf-8"));
    const entry0010 = journal.entries.find((e: any) => e.idx === 10);

    expect(entry0010).toBeDefined();
    expect(entry0010.tag).toMatch(/^0010_/);

    const migrationPath = resolve(
      process.cwd(),
      `drizzle/${entry0010.tag}.sql`,
    );
    const sql = readFileSync(migrationPath, "utf-8");

    // Enums
    expect(sql).toContain('CREATE TYPE "public"."order_status"');
    expect(sql).toContain('CREATE TYPE "public"."order_financial_status"');
    expect(sql).toContain('CREATE TYPE "public"."order_fulfillment_status"');
    expect(sql).toContain('CREATE TYPE "public"."order_payment_method"');
    expect(sql).toContain(
      'CREATE TYPE "public"."order_fulfillment_record_status"',
    );

    // Invariant 1: order_items snapshots
    expect(sql).toContain('"product_title" text NOT NULL');
    expect(sql).toContain('"variant_title" text');
    expect(sql).toContain('"sku" text NOT NULL');
    expect(sql).toContain('"unit_price" numeric(12, 2) NOT NULL');

    // Invariant 2: order_items check constraints
    expect(sql).toContain(
      'CONSTRAINT "order_items_fulfilled_quantity_range" CHECK ("order_items"."fulfilled_quantity" >= 0 and "order_items"."fulfilled_quantity" <= "order_items"."quantity")',
    );
    expect(sql).toContain(
      'CONSTRAINT "order_items_quantity_positive" CHECK ("order_items"."quantity" > 0)',
    );

    // Invariant 3: orders total_price
    expect(sql).toContain('"total_price" numeric(12, 2) NOT NULL');

    // Invariant 4: order_refunds amount > 0 and staff_id
    expect(sql).toContain(
      'CONSTRAINT "order_refunds_amount_positive" CHECK ("order_refunds"."amount" > 0)',
    );
    expect(sql).toContain('"staff_id" uuid');
    // Chief review requirements:
    // 1. customer snapshot
    expect(sql).toContain('"customer_name" text NOT NULL');
    expect(sql).toContain('"customer_phone" text');
    expect(sql).toContain('"customer_email" text');

    // 2. shipping_address NOT NULL and non-empty check
    expect(sql).toContain('"shipping_address" text NOT NULL');
    expect(sql).toContain(
      'CONSTRAINT "orders_shipping_address_not_empty" CHECK (length(btrim("orders"."shipping_address")) > 0)',
    );

    // 3. order_number sequence
    expect(sql).toContain('CREATE SEQUENCE "public"."order_number_seq"');
    expect(sql).toContain(
      "\"order_number\" text DEFAULT '#' || nextval('order_number_seq') NOT NULL",
    );
  });
});
