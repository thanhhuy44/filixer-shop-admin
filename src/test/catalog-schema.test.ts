import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  MAX_VARIANTS_PER_PRODUCT,
  productMedia,
  productMediaTypeEnum,
  productOptions,
  productOptionValues,
  products,
  productStatusEnum,
  productVariants,
} from "@/db/schema.ts";

describe("Catalog Database Schema (TASK-2.1)", () => {
  it("enforces product status enum values", () => {
    expect(productStatusEnum.enumValues).toEqual([
      "draft",
      "active",
      "archived",
    ]);
  });

  it("enforces product media type enum values", () => {
    expect(productMediaTypeEnum.enumValues).toEqual(["image", "video"]);
  });

  it("exports the 100 variants hard ceiling constant", () => {
    expect(MAX_VARIANTS_PER_PRODUCT).toBe(100);
  });

  it("defines products table with required columns and index", () => {
    const columns = getTableColumns(products);
    expect(columns.id).toBeDefined();
    expect(columns.title).toBeDefined();
    expect(columns.slug).toBeDefined();
    expect(columns.description).toBeDefined();
    expect(columns.vendor).toBeDefined();
    expect(columns.productType).toBeDefined();
    expect(columns.status).toBeDefined();
    expect(columns.createdAt).toBeDefined();
    expect(columns.updatedAt).toBeDefined();

    const config = getTableConfig(products);
    const statusIndex = config.indexes.find(
      (idx) => idx.config.name === "products_status_idx",
    );
    expect(statusIndex).toBeDefined();
  });

  it("defines product_options table with cascade delete on product", () => {
    const columns = getTableColumns(productOptions);
    expect(columns.id).toBeDefined();
    expect(columns.productId).toBeDefined();
    expect(columns.name).toBeDefined();
    expect(columns.position).toBeDefined();

    const config = getTableConfig(productOptions);
    const fk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "product_id"),
    );
    expect(fk).toBeDefined();
    expect(fk?.onDelete).toBe("cascade");
  });

  it("defines product_option_values table with cascade delete on option", () => {
    const columns = getTableColumns(productOptionValues);
    expect(columns.id).toBeDefined();
    expect(columns.optionId).toBeDefined();
    expect(columns.value).toBeDefined();
    expect(columns.position).toBeDefined();

    const config = getTableConfig(productOptionValues);
    const fk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "option_id"),
    );
    expect(fk).toBeDefined();
    expect(fk?.onDelete).toBe("cascade");
  });

  it("enforces unique constraint on (product_id, sku) and sku/barcode indices on product_variants", () => {
    const columns = getTableColumns(productVariants);
    expect(columns.id).toBeDefined();
    expect(columns.productId).toBeDefined();
    expect(columns.title).toBeDefined();
    expect(columns.sku).toBeDefined();
    expect(columns.barcode).toBeDefined();
    expect(columns.price).toBeDefined();
    expect(columns.compareAtPrice).toBeDefined();
    expect(columns.costPrice).toBeDefined();
    expect(columns.weight).toBeDefined();

    const config = getTableConfig(productVariants);
    const uniqueConstraint = config.uniqueConstraints.find(
      (u) => u.name === "product_variants_product_id_sku_unique",
    );
    expect(uniqueConstraint).toBeDefined();
    expect(uniqueConstraint?.columns.map((c) => c.name)).toEqual([
      "product_id",
      "sku",
    ]);

    const skuIndex = config.indexes.find(
      (idx) => idx.config.name === "product_variants_sku_idx",
    );
    expect(skuIndex).toBeDefined();

    const barcodeIndex = config.indexes.find(
      (idx) => idx.config.name === "product_variants_barcode_idx",
    );
    expect(barcodeIndex).toBeDefined();

    const lowerSkuUniqueIndex = config.indexes.find(
      (idx) => idx.config.name === "product_variants_sku_lower_unique",
    );
    expect(lowerSkuUniqueIndex).toBeDefined();
    expect(lowerSkuUniqueIndex?.config.unique).toBe(true);

    const fk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "product_id"),
    );
    expect(fk?.onDelete).toBe("cascade");
  });

  it("defines product_media table with set null on variant delete and cascade on product", () => {
    const columns = getTableColumns(productMedia);
    expect(columns.id).toBeDefined();
    expect(columns.productId).toBeDefined();
    expect(columns.variantId).toBeDefined();
    expect(columns.url).toBeDefined();
    expect(columns.altText).toBeDefined();
    expect(columns.position).toBeDefined();
    expect(columns.mediaType).toBeDefined();

    const config = getTableConfig(productMedia);
    const productFk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "product_id"),
    );
    expect(productFk?.onDelete).toBe("cascade");

    const variantFk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "variant_id"),
    );
    expect(variantFk?.onDelete).toBe("set null");
  });

  it("generates migration 0003 containing required tables, constraints, and indexes", () => {
    const migrationPath = resolve(
      process.cwd(),
      "drizzle/0003_uneven_blazing_skull.sql",
    );
    const sql = readFileSync(migrationPath, "utf-8");

    expect(sql).toContain(`CREATE TABLE "products"`);
    expect(sql).toContain(`CREATE TABLE "product_options"`);
    expect(sql).toContain(`CREATE TABLE "product_option_values"`);
    expect(sql).toContain(`CREATE TABLE "product_variants"`);
    expect(sql).toContain(`CREATE TABLE "product_media"`);
    expect(sql).toContain(
      `CONSTRAINT "product_variants_product_id_sku_unique"`,
    );
    expect(sql).toContain(`CREATE INDEX "products_status_idx"`);
    expect(sql).toContain(`CREATE INDEX "product_variants_sku_idx"`);
    expect(sql).toContain(`CREATE INDEX "product_variants_barcode_idx"`);
  });

  it("generates migration 0004 containing unique index on lower(sku)", () => {
    const migrationPath = resolve(
      process.cwd(),
      "drizzle/0004_safe_titania.sql",
    );
    const sql = readFileSync(migrationPath, "utf-8");

    expect(sql).toContain(
      `CREATE UNIQUE INDEX "product_variants_sku_lower_unique" ON "product_variants" USING btree (lower("sku"));`,
    );
  });
});
