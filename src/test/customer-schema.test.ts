import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { customerAddresses, customerNotes, customers } from "@/db/schema.ts";

describe("Customer Database Schema (TASK-5.1)", () => {
  it("defines customers table with nullable email, tags, and partial unique index", () => {
    const columns = getTableColumns(customers);
    expect(columns.id).toBeDefined();
    expect(columns.firstName).toBeDefined();
    expect(columns.lastName).toBeDefined();
    expect(columns.email).toBeDefined();
    expect(columns.phone).toBeDefined();
    expect(columns.tags).toBeDefined();
    expect(columns.createdAt).toBeDefined();
    expect(columns.updatedAt).toBeDefined();

    // Verify note is NOT in customers table (timeline moved to customer_notes)
    expect((columns as any).note).toBeUndefined();
    // Verify total_orders and total_spent are NOT stored in table (deferred to Phase 7 aggregation)
    expect((columns as any).totalOrders).toBeUndefined();
    expect((columns as any).totalSpent).toBeUndefined();

    const config = getTableConfig(customers);
    const emailIndex = config.indexes.find(
      (i) => i.config.name === "customers_email_lower_unique",
    );
    expect(emailIndex).toBeDefined();
    expect(emailIndex?.config.unique).toBe(true);
    expect(emailIndex?.config.where).toBeDefined();
  });

  it("defines customer_addresses table with FK cascade and partial unique default index", () => {
    const columns = getTableColumns(customerAddresses);
    expect(columns.id).toBeDefined();
    expect(columns.customerId).toBeDefined();
    expect(columns.firstName).toBeDefined();
    expect(columns.lastName).toBeDefined();
    expect(columns.company).toBeDefined();
    expect(columns.addressLine1).toBeDefined();
    expect(columns.addressLine2).toBeDefined();
    expect(columns.city).toBeDefined();
    expect(columns.province).toBeDefined();
    expect(columns.country).toBeDefined();
    expect(columns.postalCode).toBeDefined();
    expect(columns.phone).toBeDefined();
    expect(columns.isDefault).toBeDefined();
    expect(columns.createdAt).toBeDefined();
    expect(columns.updatedAt).toBeDefined();

    const config = getTableConfig(customerAddresses);
    const defaultIndex = config.indexes.find(
      (i) => i.config.name === "customer_addresses_customer_id_default_unique",
    );
    expect(defaultIndex).toBeDefined();
    expect(defaultIndex?.config.unique).toBe(true);
    expect(defaultIndex?.config.where).toBeDefined();

    const customerFk = config.foreignKeys.find(
      (fk) => fk.reference().foreignTable === customers,
    );
    expect(customerFk).toBeDefined();
    expect(customerFk?.onDelete).toBe("cascade");
  });

  it("defines customer_notes table with FKs and indexes", () => {
    const columns = getTableColumns(customerNotes);
    expect(columns.id).toBeDefined();
    expect(columns.customerId).toBeDefined();
    expect(columns.staffId).toBeDefined();
    expect(columns.body).toBeDefined();
    expect(columns.createdAt).toBeDefined();
    expect(columns.updatedAt).toBeDefined();

    const config = getTableConfig(customerNotes);
    const customerFk = config.foreignKeys.find(
      (fk) => fk.reference().foreignTable === customers,
    );
    expect(customerFk).toBeDefined();
    expect(customerFk?.onDelete).toBe("cascade");

    const customerIndex = config.indexes.find(
      (i) => i.config.name === "customer_notes_customer_id_idx",
    );
    expect(customerIndex).toBeDefined();
  });

  it("matches generated forward migration 0007_youthful_tana_nile.sql", () => {
    const migrationPath = resolve(
      process.cwd(),
      "drizzle/0007_youthful_tana_nile.sql",
    );
    const sql = readFileSync(migrationPath, "utf-8");

    expect(sql).toContain('CREATE TABLE "customers"');
    expect(sql).toContain('CREATE TABLE "customer_addresses"');
    expect(sql).toContain('CREATE TABLE "customer_notes"');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "customers_email_lower_unique" ON "customers" USING btree (lower("email")) WHERE "customers"."email" is not null;',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "customer_addresses_customer_id_default_unique" ON "customer_addresses" USING btree ("customer_id") WHERE "customer_addresses"."is_default" = true;',
    );
  });
});
