import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  collectionProducts,
  collectionRuleColumnEnum,
  collectionRuleRelationEnum,
  collectionRules,
  collectionRulesMatchPolicyEnum,
  collections,
  collectionTypeEnum,
  products,
} from "@/db/schema.ts";

describe("Collections Database Schema (TASK-3.1)", () => {
  it("enforces collection enums matching BRD § 2", () => {
    expect(collectionTypeEnum.enumValues).toEqual(["manual", "smart"]);
    expect(collectionRulesMatchPolicyEnum.enumValues).toEqual(["all", "any"]);
    expect(collectionRuleColumnEnum.enumValues).toEqual([
      "tag",
      "price",
      "vendor",
      "title",
    ]);
    expect(collectionRuleRelationEnum.enumValues).toEqual([
      "equals",
      "contains",
      "greater_than",
      "less_than",
    ]);
  });

  it("defines collections table with required columns and indexes", () => {
    const columns = getTableColumns(collections);
    expect(columns.id).toBeDefined();
    expect(columns.title).toBeDefined();
    expect(columns.slug).toBeDefined();
    expect(columns.description).toBeDefined();
    expect(columns.type).toBeDefined();
    expect(columns.rulesMatchPolicy).toBeDefined();
    expect(columns.imageUrl).toBeDefined();
    expect(columns.isPublished).toBeDefined();
    expect(columns.createdAt).toBeDefined();
    expect(columns.updatedAt).toBeDefined();

    const config = getTableConfig(collections);
    expect(
      config.indexes.find((i) => i.config.name === "collections_type_idx"),
    ).toBeDefined();
    expect(
      config.indexes.find(
        (i) => i.config.name === "collections_is_published_idx",
      ),
    ).toBeDefined();
  });

  it("defines collection_rules table with cascade FK to collections", () => {
    const columns = getTableColumns(collectionRules);
    expect(columns.id).toBeDefined();
    expect(columns.collectionId).toBeDefined();
    expect(columns.column).toBeDefined();
    expect(columns.relation).toBeDefined();
    expect(columns.condition).toBeDefined();
    expect(columns.createdAt).toBeDefined();

    const config = getTableConfig(collectionRules);
    const fk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "collection_id"),
    );
    expect(fk).toBeDefined();
    expect(fk?.onDelete).toBe("cascade");
  });

  it("defines collection_products join table with composite PK and cascade FKs", () => {
    const columns = getTableColumns(collectionProducts);
    expect(columns.collectionId).toBeDefined();
    expect(columns.productId).toBeDefined();
    expect(columns.position).toBeDefined();
    expect(columns.createdAt).toBeDefined();

    const config = getTableConfig(collectionProducts);
    expect(config.primaryKeys).toHaveLength(1);
    expect(config.primaryKeys[0]?.columns.map((c) => c.name)).toEqual([
      "collection_id",
      "product_id",
    ]);

    const collectionFk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "collection_id"),
    );
    expect(collectionFk).toBeDefined();
    expect(collectionFk?.onDelete).toBe("cascade");

    const productFk = config.foreignKeys.find((k) =>
      k.reference().columns.some((c) => c.name === "product_id"),
    );
    expect(productFk).toBeDefined();
    expect(productFk?.onDelete).toBe("cascade");
  });

  it("verifies products table now carries tags array column", () => {
    const columns = getTableColumns(products);
    expect(columns.tags).toBeDefined();
  });

  it("verifies migration 0005 contains DDL for collections, rules, collection_products, and products.tags", () => {
    const migrationPath = resolve(
      process.cwd(),
      "drizzle/0005_dizzy_iron_lad.sql",
    );
    const sql = readFileSync(migrationPath, "utf-8");

    expect(sql).toContain(`CREATE TABLE "collections"`);
    expect(sql).toContain(`CREATE TABLE "collection_rules"`);
    expect(sql).toContain(`CREATE TABLE "collection_products"`);
    expect(sql).toContain(`ALTER TABLE "products" ADD COLUMN "tags" text[]`);
    expect(sql).toContain(
      `CONSTRAINT "collection_products_collection_id_product_id_pk" PRIMARY KEY("collection_id","product_id")`,
    );
    expect(sql).toContain(
      `CONSTRAINT "collections_slug_unique" UNIQUE("slug")`,
    );
  });
});
