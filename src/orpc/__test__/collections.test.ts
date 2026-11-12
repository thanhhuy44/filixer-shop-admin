import { createProcedureClient } from "@orpc/server";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  addCollectionProducts,
  buildRuleCondition,
  buildSmartCollectionWhereClause,
  createCollection,
  deleteCollection,
  escapeLikePattern,
  getCollection,
  handleCollectionDbError,
  listCollections,
  previewCollectionRule,
  removeCollectionProducts,
  reorderCollectionProducts,
  slugify,
  updateCollection,
} from "@/orpc/router/collections.ts";
import {
  CollectionRuleInputSchema,
  CreateCollectionInputSchema,
  ListCollectionsInputSchema,
  PreviewCollectionRuleInputSchema,
  UpdateCollectionInputSchema,
} from "@/orpc/schema/collection.ts";

const mockUser: AuthenticatedUser = {
  id: "00000000-0000-4000-a000-000000000001",
  email: "staff@example.com",
  name: "Staff Member",
};

const mockStore = {
  id: "10000000-0000-4000-a000-000000000001",
  name: "Filixer Store",
  currency: "VND",
  locale: "vi-VN",
  timezone: "Asia/Ho_Chi_Minh",
  contactEmail: "admin@example.com",
  weightUnit: "kg",
  dimensionUnit: "cm",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

const createMockStaff = (
  role: StaffRole,
  status: "active" | "suspended" = "active",
) => ({
  id: "20000000-0000-4000-a000-000000000001",
  userId: mockUser.id,
  storeId: mockStore.id,
  role,
  status,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
});

describe("Collection Schemas Validation (TASK-3.1)", () => {
  it("validates CreateCollectionInputSchema requires title", () => {
    const invalid = CreateCollectionInputSchema.safeParse({ title: "" });
    expect(invalid.success).toBe(false);

    const valid = CreateCollectionInputSchema.safeParse({
      title: "Summer Collection",
      type: "smart",
      rulesMatchPolicy: "all",
      rules: [
        {
          column: "tag",
          relation: "equals",
          condition: "summer",
        },
      ],
    });
    expect(valid.success).toBe(true);
  });

  it("validates UpdateCollectionInputSchema requires valid UUID", () => {
    const invalid = UpdateCollectionInputSchema.safeParse({
      id: "non-uuid",
      title: "New Title",
    });
    expect(invalid.success).toBe(false);

    const valid = UpdateCollectionInputSchema.safeParse({
      id: "30000000-0000-4000-a000-000000000001",
      title: "Updated Title",
    });
    expect(valid.success).toBe(true);
  });

  it("validates ListCollectionsInputSchema defaults", () => {
    const parsed = ListCollectionsInputSchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);
    expect(parsed.type).toBe("all");
    expect(parsed.status).toBe("all");
    expect(parsed.q).toBe("");
  });

  it("validates PreviewCollectionRuleInputSchema requires at least one rule", () => {
    const invalid = PreviewCollectionRuleInputSchema.safeParse({
      rules: [],
    });
    expect(invalid.success).toBe(false);

    const valid = PreviewCollectionRuleInputSchema.safeParse({
      rules: [
        {
          column: "title",
          relation: "contains",
          condition: "T-Shirt",
        },
      ],
    });
    expect(valid.success).toBe(true);
  });

  it("validates price condition must be a non-negative number", () => {
    const invalidAbc = CollectionRuleInputSchema.safeParse({
      column: "price",
      relation: "greater_than",
      condition: "abc",
    });
    expect(invalidAbc.success).toBe(false);

    const invalidNegative = CollectionRuleInputSchema.safeParse({
      column: "price",
      relation: "less_than",
      condition: "-50",
    });
    expect(invalidNegative.success).toBe(false);

    const invalidZero = CollectionRuleInputSchema.safeParse({
      column: "price",
      relation: "greater_than",
      condition: "0",
    });
    expect(invalidZero.success).toBe(false);

    const invalidEmpty = CollectionRuleInputSchema.safeParse({
      column: "price",
      relation: "equals",
      condition: "   ",
    });
    expect(invalidEmpty.success).toBe(false);

    const validNumber = CollectionRuleInputSchema.safeParse({
      column: "price",
      relation: "greater_than",
      condition: "500000",
    });
    expect(validNumber.success).toBe(true);
  });

  it("enforces column × relation matrix (§4.10) in CollectionRuleInputSchema", () => {
    // Unsupported pairs must fail validation
    expect(
      CollectionRuleInputSchema.safeParse({
        column: "title",
        relation: "greater_than",
        condition: "A",
      }).success,
    ).toBe(false);

    expect(
      CollectionRuleInputSchema.safeParse({
        column: "tag",
        relation: "less_than",
        condition: "Z",
      }).success,
    ).toBe(false);

    expect(
      CollectionRuleInputSchema.safeParse({
        column: "price",
        relation: "contains",
        condition: "500",
      }).success,
    ).toBe(false);

    expect(
      CollectionRuleInputSchema.safeParse({
        column: "vendor",
        relation: "less_than",
        condition: "Nike",
      }).success,
    ).toBe(false);

    // Supported pairs must pass validation
    expect(
      CollectionRuleInputSchema.safeParse({
        column: "title",
        relation: "contains",
        condition: "Shirt",
      }).success,
    ).toBe(true);

    expect(
      CollectionRuleInputSchema.safeParse({
        column: "vendor",
        relation: "equals",
        condition: "Nike",
      }).success,
    ).toBe(true);

    expect(
      CollectionRuleInputSchema.safeParse({
        column: "tag",
        relation: "equals",
        condition: "summer",
      }).success,
    ).toBe(true);

    expect(
      CollectionRuleInputSchema.safeParse({
        column: "tag",
        relation: "contains",
        condition: "sum",
      }).success,
    ).toBe(true);

    expect(
      CollectionRuleInputSchema.safeParse({
        column: "price",
        relation: "greater_than",
        condition: "100000",
      }).success,
    ).toBe(true);

    expect(
      CollectionRuleInputSchema.safeParse({
        column: "price",
        relation: "less_than",
        condition: "200000",
      }).success,
    ).toBe(true);

    expect(
      CollectionRuleInputSchema.safeParse({
        column: "price",
        relation: "equals",
        condition: "150000",
      }).success,
    ).toBe(true);
  });
});

describe("Pure Rule Engine (TASK-3.1)", () => {
  it("escapes wildcard characters (%, _, \\) in LIKE queries", () => {
    expect(escapeLikePattern("100% Cotton")).toBe("100\\% Cotton");
    expect(escapeLikePattern("item_1")).toBe("item\\_1");
    expect(escapeLikePattern("path\\file")).toBe("path\\\\file");
  });

  it("builds SQL condition for title_contains and title_equals", () => {
    const condContains = buildRuleCondition({
      column: "title",
      relation: "contains",
      condition: "Shirt",
    });
    expect(condContains).toBeDefined();

    const condEquals = buildRuleCondition({
      column: "title",
      relation: "equals",
      condition: "Classic T-Shirt",
    });
    expect(condEquals).toBeDefined();
  });

  it("builds SQL condition for tag_equals and tag_contains", () => {
    const condTag = buildRuleCondition({
      column: "tag",
      relation: "equals",
      condition: "summer",
    });
    expect(condTag).toBeDefined();

    const condTagContains = buildRuleCondition({
      column: "tag",
      relation: "contains",
      condition: "sum",
    });
    expect(condTagContains).toBeDefined();
  });

  it("builds SQL condition comparing MIN(price) for price rules with scalar subquery", () => {
    const pgDialect = new PgDialect();

    const condPriceGt = buildRuleCondition({
      column: "price",
      relation: "greater_than",
      condition: "500000",
    });
    const queryGt = pgDialect.sqlToQuery(condPriceGt);
    expect(queryGt.sql).toContain("SELECT MIN(pv.price::numeric) FROM");
    expect(queryGt.sql).toContain("> $1::numeric");
    expect(queryGt.params).toEqual([500000]);

    const condPriceLt = buildRuleCondition({
      column: "price",
      relation: "less_than",
      condition: "200000",
    });
    const queryLt = pgDialect.sqlToQuery(condPriceLt);
    expect(queryLt.sql).toContain("SELECT MIN(pv.price::numeric) FROM");
    expect(queryLt.sql).toContain("< $1::numeric");
    expect(queryLt.params).toEqual([200000]);
  });

  it("combines rules with AND (rulesMatchPolicy = all) and strictly enforces status = active", () => {
    const pgDialect = new PgDialect();
    const where = buildSmartCollectionWhereClause(
      [
        { column: "title", relation: "contains", condition: "Shirt" },
        { column: "price", relation: "greater_than", condition: "500000" },
      ],
      "all",
    );
    const query = pgDialect.sqlToQuery(where);
    expect(query.sql).toContain('"products"."status" = $1');
    expect(query.sql).toContain("LIKE lower($2) ESCAPE '\\'");
    expect(query.sql).toContain("SELECT MIN(pv.price::numeric)");
    expect(query.sql).toContain("and");
    expect(query.params).toEqual(["active", "%Shirt%", 500000]);
  });

  it("combines rules with OR (rulesMatchPolicy = any) and strictly enforces status = active", () => {
    const pgDialect = new PgDialect();
    const where = buildSmartCollectionWhereClause(
      [
        { column: "vendor", relation: "equals", condition: "Nike" },
        { column: "vendor", relation: "equals", condition: "Adidas" },
      ],
      "any",
    );
    const query = pgDialect.sqlToQuery(where);
    expect(query.sql).toContain('"products"."status" = $1');
    expect(query.sql).toContain("or");
    expect(query.params).toEqual(["active", "Nike", "Adidas"]);
  });

  it("returns 1=0 (matches nothing) when smart collection rules array is empty", () => {
    const pgDialect = new PgDialect();
    const where = buildSmartCollectionWhereClause([], "all");
    const query = pgDialect.sqlToQuery(where);
    expect(query.sql).toBe("1 = 0");
    expect(query.params).toEqual([]);
  });
});

describe("Slugify & DB Conflict Mapping", () => {
  it("normalizes diacritics and special characters in slugify", () => {
    expect(slugify("Bộ Sưu Tập Mùa Hè 2026!")).toBe("bo-suu-tap-mua-he-2026");
  });

  it("maps collections_slug_unique 23505 error to CONFLICT with field slug", () => {
    const pgError = {
      code: "23505",
      constraint: "collections_slug_unique",
    };
    expect(() => handleCollectionDbError(pgError)).toThrowError(
      expect.objectContaining({
        code: "CONFLICT",
        message: "Collection handle/slug already exists",
        data: { field: "slug" },
      }),
    );
  });

  it("unwraps DrizzleQueryError.cause when mapping collection slug conflicts", () => {
    const error = new Error("Failed query: INSERT INTO collections");
    (error as any).cause = {
      code: "23505",
      constraint: "collections_slug_unique",
    };
    expect(() => handleCollectionDbError(error)).toThrowError(
      expect.objectContaining({
        code: "CONFLICT",
        message: "Collection handle/slug already exists",
        data: { field: "slug" },
      }),
    );
  });
});

describe("RBAC Permissions on Collections Procedures", () => {
  it("allows marketing, manager, and owner to list/view collections, forbids fulfillment", async () => {
    const mockFindMany = vi
      .spyOn(db.query.collections, "findMany")
      .mockResolvedValue([]);
    const mockSelect = vi.spyOn(db, "select").mockReturnValue({
      from: () => ({ where: async () => [{ count: 0 }] }),
    } as any);

    const clientMarketing = createProcedureClient(listCollections, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });
    const res = await clientMarketing({ page: 1, limit: 10 });
    expect(res.items).toEqual([]);

    const clientFulfillment = createProcedureClient(listCollections, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });
    await expect(
      clientFulfillment({ page: 1, limit: 10 }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    mockFindMany.mockRestore();
    mockSelect.mockRestore();
  });

  it("forbids marketing and fulfillment from creating, updating, or deleting collections", async () => {
    const clientMarketing = createProcedureClient(createCollection, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    await expect(
      clientMarketing({ title: "New Collection" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining("has view-only access to catalog"),
    });

    const clientFulfillmentUpdate = createProcedureClient(updateCollection, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    await expect(
      clientFulfillmentUpdate({
        id: "40000000-0000-4000-a000-000000000001",
        title: "Updated",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const clientMarketingDelete = createProcedureClient(deleteCollection, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    await expect(
      clientMarketingDelete({
        id: "40000000-0000-4000-a000-000000000001",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("allows marketing to preview smart collection rule counts", async () => {
    const clientMarketing = createProcedureClient(previewCollectionRule, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    const countSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async () => [{ count: 7 }],
      }),
    } as any);

    const res = await clientMarketing({
      rulesMatchPolicy: "all",
      rules: [{ column: "tag", relation: "equals", condition: "summer" }],
      sampleLimit: 0,
    });

    expect(res.count).toBe(7);
    countSpy.mockRestore();
  });
});

describe("Collection CRUD Operations via Mocks", () => {
  it("creates a smart collection with rules and returns metadata", async () => {
    const client = createProcedureClient(createCollection, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockCreated = {
      id: "50000000-0000-4000-a000-000000000001",
      title: "Smart Summer",
      slug: "smart-summer",
      type: "smart" as const,
      isPublished: true,
      createdAt: new Date("2026-10-30T10:00:00Z"),
      updatedAt: new Date("2026-10-30T10:00:00Z"),
    };

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockResolvedValueOnce(mockCreated);

    const res = await client({
      title: "Smart Summer",
      type: "smart",
      rulesMatchPolicy: "all",
      rules: [
        { column: "tag", relation: "equals", condition: "summer" },
        { column: "price", relation: "greater_than", condition: "100000" },
      ],
    });

    expect(res.id).toBe(mockCreated.id);
    expect(res.title).toBe("Smart Summer");
    expect(res.type).toBe("smart");

    txSpy.mockRestore();
  });

  it("creates a manual collection with linked products", async () => {
    const client = createProcedureClient(createCollection, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("manager"),
        store: mockStore,
      }),
    });

    const mockCreated = {
      id: "50000000-0000-4000-a000-000000000002",
      title: "Featured Items",
      slug: "featured-items",
      type: "manual" as const,
      isPublished: true,
      createdAt: new Date("2026-10-30T10:00:00Z"),
      updatedAt: new Date("2026-10-30T10:00:00Z"),
    };

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockResolvedValueOnce(mockCreated);

    const res = await client({
      title: "Featured Items",
      type: "manual",
      productIds: [
        "60000000-0000-4000-a000-000000000001",
        "60000000-0000-4000-a000-000000000002",
      ],
    });

    expect(res.title).toBe("Featured Items");
    expect(res.type).toBe("manual");

    txSpy.mockRestore();
  });

  it("updates collection metadata and rules", async () => {
    const client = createProcedureClient(updateCollection, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const findFirstSpy = vi
      .spyOn(db.query.collections, "findFirst")
      .mockResolvedValueOnce({
        id: "50000000-0000-4000-a000-000000000001",
      } as any);

    const mockUpdated = {
      id: "50000000-0000-4000-a000-000000000001",
      title: "Updated Title",
      slug: "updated-title",
      type: "smart" as const,
      isPublished: false,
      createdAt: new Date("2026-10-30T10:00:00Z"),
      updatedAt: new Date("2026-10-30T11:00:00Z"),
    };

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockResolvedValueOnce(mockUpdated);

    const res = await client({
      id: "50000000-0000-4000-a000-000000000001",
      title: "Updated Title",
      isPublished: false,
    });

    expect(res.title).toBe("Updated Title");
    expect(res.isPublished).toBe(false);

    findFirstSpy.mockRestore();
    txSpy.mockRestore();
  });

  it("throws NOT_FOUND when updating non-existent collection", async () => {
    const client = createProcedureClient(updateCollection, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const findFirstSpy = vi
      .spyOn(db.query.collections, "findFirst")
      .mockResolvedValueOnce(undefined);

    await expect(
      client({
        id: "70000000-0000-4000-a000-000000000001",
        title: "Non-existent",
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Collection not found",
    });

    findFirstSpy.mockRestore();
  });

  it("deletes a collection", async () => {
    const client = createProcedureClient(deleteCollection, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockDeleted = {
      id: "80000000-0000-4000-a000-000000000001",
      title: "To Delete",
      slug: "to-delete",
      type: "manual" as const,
      isPublished: true,
      createdAt: new Date("2026-10-30T10:00:00Z"),
      updatedAt: new Date("2026-10-30T10:00:00Z"),
    };

    const deleteSpy = vi.spyOn(db, "delete").mockReturnValueOnce({
      where: () => ({
        returning: async () => [mockDeleted],
      }),
    } as any);

    const res = await client({ id: mockDeleted.id });
    expect(res.id).toBe(mockDeleted.id);
    deleteSpy.mockRestore();
  });

  it("rejects manual product additions to a smart collection with BAD_REQUEST", async () => {
    const client = createProcedureClient(addCollectionProducts, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => {
        const mockTx = {
          query: {
            collections: {
              findFirst: async () => ({
                id: "90000000-0000-4000-a000-000000000001",
                type: "smart",
              }),
            },
          },
        };
        return cb(mockTx);
      });

    await expect(
      client({
        collectionId: "90000000-0000-4000-a000-000000000001",
        productIds: ["60000000-0000-4000-a000-000000000001"],
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Cannot manually add products to a smart collection",
    });

    txSpy.mockRestore();
  });

  it("reorders collection products by updating position in transaction", async () => {
    const client = createProcedureClient(reorderCollectionProducts, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => {
        const mockTx = {
          update: () => ({
            set: () => ({
              where: () => ({
                returning: async () => [
                  { productId: "60000000-0000-4000-a000-000000000001" },
                ],
              }),
            }),
          }),
        };
        return cb(mockTx);
      });

    const res = await client({
      collectionId: "90000000-0000-4000-a000-000000000001",
      productPositions: [
        { productId: "60000000-0000-4000-a000-000000000001", position: 1 },
      ],
    });

    expect(res.success).toBe(true);
    txSpy.mockRestore();
  });

  it("throws NOT_FOUND when reordering a product that does not belong to the collection", async () => {
    const client = createProcedureClient(reorderCollectionProducts, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => {
        const mockTx = {
          update: () => ({
            set: () => ({
              where: () => ({
                returning: async () => [],
              }),
            }),
          }),
        };
        return cb(mockTx);
      });

    await expect(
      client({
        collectionId: "90000000-0000-4000-a000-000000000001",
        productPositions: [
          { productId: "99999999-0000-4000-a000-000000000001", position: 0 },
        ],
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    txSpy.mockRestore();
  });

  it("removes products from manual collection", async () => {
    const client = createProcedureClient(removeCollectionProducts, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const deleteSpy = vi.spyOn(db, "delete").mockReturnValueOnce({
      where: async () => [],
    } as any);

    const res = await client({
      collectionId: "90000000-0000-4000-a000-000000000001",
      productIds: ["60000000-0000-4000-a000-000000000001"],
    });

    expect(res.success).toBe(true);
    deleteSpy.mockRestore();
  });

  it("getCollection returns full detail for manual collection with pagination", async () => {
    const client = createProcedureClient(getCollection, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockDetail = {
      id: "90000000-0000-4000-a000-000000000001",
      title: "Manual Collection",
      slug: "manual-collection",
      description: "Description",
      type: "manual" as const,
      rulesMatchPolicy: "all" as const,
      imageUrl: null,
      isPublished: true,
      createdAt: new Date("2026-10-30T10:00:00Z"),
      updatedAt: new Date("2026-10-30T10:00:00Z"),
      rules: [],
    };

    const findFirstSpy = vi
      .spyOn(db.query.collections, "findFirst")
      .mockResolvedValueOnce(mockDetail);

    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async () => [{ count: 0 }],
      }),
    } as any);

    const findManyLinksSpy = vi
      .spyOn(db.query.collectionProducts, "findMany")
      .mockResolvedValueOnce([]);

    const res = await client({ id: mockDetail.id, page: 1, limit: 50 });
    expect(res.id).toBe(mockDetail.id);
    expect(res.title).toBe("Manual Collection");
    expect(res.type).toBe("manual");
    expect(res.products).toEqual({
      items: [],
      total: 0,
      page: 1,
      limit: 50,
      totalPages: 1,
    });

    findFirstSpy.mockRestore();
    selectSpy.mockRestore();
    findManyLinksSpy.mockRestore();
  });

  it("listCollections calculates smart counts via single batched aggregation (0 N+1)", async () => {
    const client = createProcedureClient(listCollections, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockCollections = [
      {
        id: "50000000-0000-4000-a000-000000000001",
        title: "Smart Col 1",
        slug: "smart-col-1",
        description: null,
        type: "smart" as const,
        rulesMatchPolicy: "all" as const,
        imageUrl: null,
        isPublished: true,
        createdAt: new Date("2026-10-30T10:00:00Z"),
        updatedAt: new Date("2026-10-30T10:00:00Z"),
        rules: [{ column: "title", relation: "contains", condition: "Shirt" }],
        products: [],
      },
      {
        id: "50000000-0000-4000-a000-000000000002",
        title: "Smart Col 2",
        slug: "smart-col-2",
        description: null,
        type: "smart" as const,
        rulesMatchPolicy: "any" as const,
        imageUrl: null,
        isPublished: true,
        createdAt: new Date("2026-10-30T10:00:00Z"),
        updatedAt: new Date("2026-10-30T10:00:00Z"),
        rules: [{ column: "vendor", relation: "equals", condition: "Nike" }],
        products: [],
      },
    ];

    const countSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async () => [{ count: 2 }],
      }),
    } as any);

    const findManySpy = vi
      .spyOn(db.query.collections, "findMany")
      .mockResolvedValueOnce(mockCollections);

    const executeSpy = vi.spyOn(db, "execute").mockResolvedValueOnce({
      rows: [{ c_0: 42, c_1: 7 }],
      command: "SELECT",
      rowCount: 1,
      oid: 0,
      fields: [],
    });

    const res = await client({});
    expect(res.items).toHaveLength(2);
    expect(res.items[0].productCount).toBe(42);
    expect(res.items[1].productCount).toBe(7);
    expect(executeSpy).toHaveBeenCalledTimes(1);

    countSpy.mockRestore();
    findManySpy.mockRestore();
    executeSpy.mockRestore();
  });

  it("escapes wildcard characters in listCollections q search query", async () => {
    const client = createProcedureClient(listCollections, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    let passedWhere: any;
    const countSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async (w: any) => {
          passedWhere = w;
          return [{ count: 0 }];
        },
      }),
    } as any);

    const findManySpy = vi
      .spyOn(db.query.collections, "findMany")
      .mockResolvedValueOnce([]);

    await client({ q: "100%_special" });

    const pgDialect = new PgDialect();
    const query = pgDialect.sqlToQuery(passedWhere);
    expect(query.sql).toContain(
      'unaccent("collections"."title") ILIKE unaccent($1)',
    );
    expect(query.sql).toContain(
      'unaccent("collections"."slug") ILIKE unaccent($2)',
    );
    expect(query.params).toEqual(["%100\\%\\_special%", "%100\\%\\_special%"]);

    countSpy.mockRestore();
    findManySpy.mockRestore();
  });
});
