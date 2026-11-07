import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  discountAppliesToEnum,
  discountMinRequirementEnum,
  discounts,
  discountTypeEnum,
  discountUsageRecords,
} from "@/db/schema.ts";

describe("Discounts Database Schema (TASK-6.1)", () => {
  it("enforces discount enums values", () => {
    expect(discountTypeEnum.enumValues).toEqual([
      "percentage",
      "fixed_amount",
      "free_shipping",
    ]);
    expect(discountAppliesToEnum.enumValues).toEqual([
      "all_products",
      "specific_collections",
      "specific_products",
    ]);
    expect(discountMinRequirementEnum.enumValues).toEqual([
      "none",
      "minimum_amount",
      "minimum_quantity",
    ]);
  });

  it("defines discounts table with unique lower(code) and no times_used counter", () => {
    const columns = getTableColumns(discounts);
    expect(columns.id).toBeDefined();
    expect(columns.title).toBeDefined();
    expect(columns.code).toBeDefined();
    expect(columns.type).toBeDefined();
    expect(columns.value).toBeDefined();
    expect(columns.appliesTo).toBeDefined();
    expect(columns.targetIds).toBeDefined();
    expect(columns.minRequirementType).toBeDefined();
    expect(columns.minRequirementValue).toBeDefined();
    expect(columns.usageLimitTotal).toBeDefined();
    expect(columns.usageLimitPerCustomer).toBeDefined();
    expect(columns.isActive).toBeDefined();
    expect(columns.isAutomatic).toBeDefined();
    expect(columns.startDate).toBeDefined();
    expect(columns.endDate).toBeDefined();

    // Verify times_used is NOT a free counter column in table (derived from discount_usage_records)
    expect((columns as any).timesUsed).toBeUndefined();
    // Verify status is NOT an enumerated string stored in DB (derived from isActive, startDate, endDate)
    expect((columns as any).status).toBeUndefined();

    const config = getTableConfig(discounts);
    const codeIndex = config.indexes.find(
      (i) => i.config.name === "discounts_code_lower_unique",
    );
    expect(codeIndex).toBeDefined();
    expect(codeIndex?.config.unique).toBe(true);

    const xorCheck = config.checks.find(
      (c) => c.name === "discounts_code_xor_automatic",
    );
    expect(xorCheck).toBeDefined();
  });

  it("defines discount_usage_records table with FKs and indexes", () => {
    const columns = getTableColumns(discountUsageRecords);
    expect(columns.id).toBeDefined();
    expect(columns.discountId).toBeDefined();
    expect(columns.customerId).toBeDefined();
    expect(columns.customerEmail).toBeDefined();
    expect(columns.amountSubtotal).toBeDefined();
    expect(columns.amountDiscounted).toBeDefined();
    expect(columns.createdAt).toBeDefined();

    const config = getTableConfig(discountUsageRecords);
    const discountFk = config.foreignKeys.find(
      (fk) => fk.reference().foreignTable === discounts,
    );
    expect(discountFk).toBeDefined();
    expect(discountFk?.onDelete).toBe("cascade");

    const discountIndex = config.indexes.find(
      (i) => i.config.name === "discount_usage_discount_id_idx",
    );
    expect(discountIndex).toBeDefined();
  });

  it("matches generated forward migration 0008_wandering_black_bolt.sql", () => {
    const migrationPath = resolve(
      process.cwd(),
      "drizzle/0008_wandering_black_bolt.sql",
    );
    const sql = readFileSync(migrationPath, "utf-8");

    expect(sql).toContain('CREATE TABLE "discounts"');
    expect(sql).toContain('CREATE TABLE "discount_usage_records"');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "discounts_code_lower_unique" ON "discounts" USING btree (lower("code"));',
    );
  });

  it("matches generated forward migration 0015_chubby_solo.sql (TASK-6.5)", () => {
    const migrationPath = resolve(
      process.cwd(),
      "drizzle/0015_chubby_solo.sql",
    );
    const sql = readFileSync(migrationPath, "utf-8");

    expect(sql).toContain(
      'ALTER TABLE "discounts" ALTER COLUMN "code" DROP NOT NULL;',
    );
    expect(sql).toContain(
      'ALTER TABLE "discounts" ADD COLUMN "is_automatic" boolean DEFAULT false NOT NULL;',
    );
    expect(sql).toContain(
      'CREATE INDEX "discounts_is_automatic_idx" ON "discounts"',
    );
    expect(sql).toContain(
      'ALTER TABLE "discounts" ADD CONSTRAINT "discounts_code_xor_automatic" CHECK',
    );
  });
});
