import { getTableColumns } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  account,
  collectionProducts,
  collectionRules,
  collections,
  customerAddresses,
  customerNotes,
  customers,
  discounts,
  discountUsageRecords,
  inventoryAdjustments,
  inventoryLevels,
  locations,
  productMedia,
  productOptions,
  productOptionValues,
  products,
  productVariants,
  session,
  staffMembers,
  stores,
  todos,
  user,
  verification,
} from "@/db/schema.ts";

describe("Database timestamptz Configuration (Migration 0009)", () => {
  const allTables = [
    todos,
    stores,
    user,
    staffMembers,
    session,
    account,
    verification,
    products,
    productOptions,
    productOptionValues,
    productVariants,
    productMedia,
    collections,
    collectionRules,
    collectionProducts,
    locations,
    inventoryLevels,
    inventoryAdjustments,
    customers,
    customerAddresses,
    customerNotes,
    discounts,
    discountUsageRecords,
  ];

  it("configures all timestamp columns across schema with withTimezone: true", () => {
    let timestampCount = 0;

    for (const table of allTables) {
      const columns = getTableColumns(table);
      for (const [colName, col] of Object.entries(columns)) {
        if (col.columnType === "PgTimestamp") {
          timestampCount++;
          expect(
            col.withTimezone,
            `Column ${colName} on table ${(table as any)[Symbol.for("drizzle:Name")]} must have withTimezone: true`,
          ).toBe(true);
        }
      }
    }

    // Ensure we checked all 46 timestamp columns across 23 tables in the schema
    expect(timestampCount).toBe(46);
  });

  it("migration 0009 uses USING <col> AT TIME ZONE 'UTC' for non-drifting conversion", () => {
    const journalPath = resolve(process.cwd(), "drizzle/meta/_journal.json");
    const journal = JSON.parse(readFileSync(journalPath, "utf-8"));
    const entry0009 = journal.entries.find((e: any) => e.idx === 9);

    expect(entry0009).toBeDefined();
    const migrationPath = resolve(
      process.cwd(),
      `drizzle/${entry0009.tag}.sql`,
    );
    const sql = readFileSync(migrationPath, "utf-8");

    // Must convert types with explicit UTC conversion
    expect(sql).toContain(
      "SET DATA TYPE timestamp with time zone USING \"created_at\" AT TIME ZONE 'UTC';",
    );
    expect(sql).toContain(
      "SET DATA TYPE timestamp with time zone USING \"updated_at\" AT TIME ZONE 'UTC';",
    );
    expect(sql).toContain(
      "SET DATA TYPE timestamp with time zone USING \"start_date\" AT TIME ZONE 'UTC';",
    );
    expect(sql).toContain(
      "SET DATA TYPE timestamp with time zone USING \"end_date\" AT TIME ZONE 'UTC';",
    );

    // No naked SET DATA TYPE without USING
    const lines = sql.split("--> statement-breakpoint");
    for (const line of lines) {
      if (line.includes("SET DATA TYPE timestamp with time zone")) {
        expect(line).toMatch(/USING "[^"]+" AT TIME ZONE 'UTC'/);
      }
    }
  });
});
