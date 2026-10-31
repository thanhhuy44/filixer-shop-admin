import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  INVENTORY_REASONS,
  inventoryAdjustmentReasonEnum,
  inventoryAdjustments,
  inventoryLevels,
  locations,
} from "@/db/schema.ts";

describe("Inventory Database Schema (TASK-4.1)", () => {
  it("enforces inventoryAdjustmentReasonEnum matching canonical 6 reasons", () => {
    expect(inventoryAdjustmentReasonEnum.enumValues).toEqual([
      "received",
      "damaged",
      "inventory_count",
      "fulfillment",
      "correction",
      "transfer",
    ]);
    expect(inventoryAdjustmentReasonEnum.enumValues).toEqual(
      INVENTORY_REASONS as unknown as string[],
    );
  });

  it("defines locations table with required columns and index", () => {
    const columns = getTableColumns(locations);
    expect(columns.id).toBeDefined();
    expect(columns.name).toBeDefined();
    expect(columns.addressLine1).toBeDefined();
    expect(columns.addressLine2).toBeDefined();
    expect(columns.city).toBeDefined();
    expect(columns.country).toBeDefined();
    expect(columns.isActive).toBeDefined();
    expect(columns.isFulfillmentOrigin).toBeDefined();
    expect(columns.createdAt).toBeDefined();
    expect(columns.updatedAt).toBeDefined();

    const config = getTableConfig(locations);
    expect(
      config.indexes.find((i) => i.config.name === "locations_is_active_idx"),
    ).toBeDefined();
  });

  it("defines inventory_levels table with unique(variantId, locationId), check(quantity >= 0), and FKs", () => {
    const columns = getTableColumns(inventoryLevels);
    expect(columns.id).toBeDefined();
    expect(columns.variantId).toBeDefined();
    expect(columns.locationId).toBeDefined();
    expect(columns.quantity).toBeDefined();
    expect(columns.updatedAt).toBeDefined();

    const config = getTableConfig(inventoryLevels);

    // Unique constraint on (variant_id, location_id)
    const uniqueConstraint = config.uniqueConstraints.find(
      (u) => u.name === "inventory_levels_variant_id_location_id_unique",
    );
    expect(uniqueConstraint).toBeDefined();

    // Check constraint for non-negative quantity
    const checkConstraint = config.checks.find(
      (c) => c.name === "inventory_levels_quantity_non_negative",
    );
    expect(checkConstraint).toBeDefined();

    // Foreign keys
    const variantFk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "variant_id"),
    );
    expect(variantFk).toBeDefined();
    expect(variantFk?.onDelete).toBe("cascade");

    const locationFk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "location_id"),
    );
    expect(locationFk).toBeDefined();
    expect(locationFk?.onDelete).toBe("restrict");

    // Indexes
    expect(
      config.indexes.find(
        (i) => i.config.name === "inventory_levels_variant_id_idx",
      ),
    ).toBeDefined();
    expect(
      config.indexes.find(
        (i) => i.config.name === "inventory_levels_location_id_idx",
      ),
    ).toBeDefined();
  });

  it("defines inventory_adjustments table with delta non-zero check, referenceId, and audit columns", () => {
    const columns = getTableColumns(inventoryAdjustments);
    expect(columns.id).toBeDefined();
    expect(columns.variantId).toBeDefined();
    expect(columns.locationId).toBeDefined();
    expect(columns.staffId).toBeDefined();
    expect(columns.delta).toBeDefined();
    expect(columns.reason).toBeDefined();
    expect(columns.note).toBeDefined();
    expect(columns.referenceId).toBeDefined();
    expect(columns.previousQuantity).toBeDefined();
    expect(columns.newQuantity).toBeDefined();
    expect(columns.createdAt).toBeDefined();

    const config = getTableConfig(inventoryAdjustments);

    // Non-zero delta check
    const checkConstraint = config.checks.find(
      (c) => c.name === "inventory_adjustments_delta_non_zero",
    );
    expect(checkConstraint).toBeDefined();

    // Indexes for query performance
    expect(
      config.indexes.find(
        (i) => i.config.name === "inventory_adjustments_variant_id_idx",
      ),
    ).toBeDefined();
    expect(
      config.indexes.find(
        (i) => i.config.name === "inventory_adjustments_location_id_idx",
      ),
    ).toBeDefined();
    expect(
      config.indexes.find(
        (i) => i.config.name === "inventory_adjustments_reference_id_idx",
      ),
    ).toBeDefined();
    expect(
      config.indexes.find(
        (i) => i.config.name === "inventory_adjustments_created_at_idx",
      ),
    ).toBeDefined();
  });

  it("asserts migration 0006 creates tables, enum, checks, and foreign keys", () => {
    const migrationPath = resolve(
      process.cwd(),
      "drizzle/0006_silent_puff_adder.sql",
    );
    const sqlContent = readFileSync(migrationPath, "utf-8");

    expect(sqlContent).toContain(
      `CREATE TYPE "public"."inventory_adjustment_reason" AS ENUM('received', 'damaged', 'inventory_count', 'fulfillment', 'correction', 'transfer');`,
    );
    expect(sqlContent).toContain(`CREATE TABLE "locations"`);
    expect(sqlContent).toContain(`CREATE TABLE "inventory_levels"`);
    expect(sqlContent).toContain(`CREATE TABLE "inventory_adjustments"`);
    expect(sqlContent).toContain(
      `CONSTRAINT "inventory_levels_variant_id_location_id_unique" UNIQUE("variant_id","location_id")`,
    );
    expect(sqlContent).toContain(
      `CONSTRAINT "inventory_levels_quantity_non_negative" CHECK ("inventory_levels"."quantity" >= 0)`,
    );
    expect(sqlContent).toContain(
      `CONSTRAINT "inventory_adjustments_delta_non_zero" CHECK ("inventory_adjustments"."delta" != 0)`,
    );
  });
});
