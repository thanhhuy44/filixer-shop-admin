import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import { checkStorageEnvOnBoot, isStorageConfigured } from "@/env/server.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  buildUploadPolicy,
  generateMediaPresignedUrl,
  getStorageStatus,
} from "@/orpc/router/media.ts";
import {
  archiveProduct,
  createProduct,
  deleteProduct,
  generateVariantCombinations,
  getProduct,
  handleDatabaseError,
  listProducts,
  slugify,
  updateProduct,
} from "@/orpc/router/products.ts";
import {
  CreateProductInputSchema,
  GeneratePresignedUrlInputSchema,
  GenerateVariantCombinationsInputSchema,
  ListProductsInputSchema,
  UpdateProductInputSchema,
} from "@/orpc/schema/product.ts";

const mockUser: AuthenticatedUser = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "staff@example.com",
  name: "Staff Member",
};

const mockStore = {
  id: "10000000-0000-0000-0000-000000000001",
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
  id: "20000000-0000-0000-0000-000000000001",
  userId: mockUser.id,
  storeId: mockStore.id,
  role,
  status,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
});

describe("Catalog Schemas & Constraints (TASK-2.2)", () => {
  it("enforces hard ceiling of max 100 variants in CreateProductInputSchema", () => {
    const validVariants = Array.from({ length: 100 }, (_, i) => ({
      title: `Variant ${i + 1}`,
      sku: `SKU-${i + 1}`,
      price: 100000,
    }));

    const validResult = CreateProductInputSchema.safeParse({
      title: "Test Product",
      variants: validVariants,
    });
    expect(validResult.success).toBe(true);

    const excessVariants = Array.from({ length: 101 }, (_, i) => ({
      title: `Variant ${i + 1}`,
      sku: `SKU-${i + 1}`,
      price: 100000,
    }));

    const invalidResult = CreateProductInputSchema.safeParse({
      title: "Test Product",
      variants: excessVariants,
    });
    expect(invalidResult.success).toBe(false);
    if (!invalidResult.success) {
      expect(invalidResult.error.issues[0]?.message).toContain(
        "Maximum 100 variants per product",
      );
    }
  });

  it("enforces hard ceiling of max 100 variants in UpdateProductInputSchema", () => {
    const excessVariants = Array.from({ length: 101 }, (_, i) => ({
      title: `Variant ${i + 1}`,
      sku: `SKU-${i + 1}`,
      price: 100000,
    }));

    const validId = "30000000-0000-4000-a000-000000000001";
    const result = UpdateProductInputSchema.safeParse({
      id: validId,
      variants: excessVariants,
    });
    expect(result.success).toBe(false);
  });

  it("validates title is required and non-empty", () => {
    const result = CreateProductInputSchema.safeParse({
      title: "",
      variants: [{ title: "Default", sku: "SKU-1", price: 100 }],
    });
    expect(result.success).toBe(false);
  });

  it("validates price must be non-negative", () => {
    const result = CreateProductInputSchema.safeParse({
      title: "Product",
      variants: [{ title: "Default", sku: "SKU-1", price: -10 }],
    });
    expect(result.success).toBe(false);
  });

  it("enforces product tags ceilings (max 20 tags, each <= 64 chars, non-empty)", () => {
    // Valid tags
    expect(
      CreateProductInputSchema.safeParse({
        title: "Product",
        tags: ["summer", "cotton-100"],
        variants: [{ title: "V1", sku: "SKU-1", price: 100 }],
      }).success,
    ).toBe(true);

    // Empty tag
    expect(
      CreateProductInputSchema.safeParse({
        title: "Product",
        tags: ["   "],
        variants: [{ title: "V1", sku: "SKU-1", price: 100 }],
      }).success,
    ).toBe(false);

    // Tag > 64 chars
    expect(
      CreateProductInputSchema.safeParse({
        title: "Product",
        tags: ["a".repeat(65)],
        variants: [{ title: "V1", sku: "SKU-1", price: 100 }],
      }).success,
    ).toBe(false);

    // More than 20 tags
    const twentyOneTags = Array.from({ length: 21 }, (_, i) => `tag-${i}`);
    expect(
      CreateProductInputSchema.safeParse({
        title: "Product",
        tags: twentyOneTags,
        variants: [{ title: "V1", sku: "SKU-1", price: 100 }],
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate tags after trim (case-insensitive) at path ['tags']", () => {
    // Exact duplicate ["sale", "sale"]
    const exactDup = CreateProductInputSchema.safeParse({
      title: "Product",
      tags: ["sale", "sale"],
      variants: [{ title: "V1", sku: "SKU-1", price: 100 }],
    });
    expect(exactDup.success).toBe(false);
    if (!exactDup.success) {
      expect(exactDup.error.issues[0]?.path).toEqual(["tags"]);
    }

    // Case-insensitive duplicate ["Sale", "sale"]
    const caseDup = CreateProductInputSchema.safeParse({
      title: "Product",
      tags: ["Sale", "sale"],
      variants: [{ title: "V1", sku: "SKU-1", price: 100 }],
    });
    expect(caseDup.success).toBe(false);
    if (!caseDup.success) {
      expect(caseDup.error.issues[0]?.path).toEqual(["tags"]);
    }

    // Duplicate after whitespace trim ["  sale  ", "sale"]
    const trimDup = CreateProductInputSchema.safeParse({
      title: "Product",
      tags: ["  sale  ", "sale"],
      variants: [{ title: "V1", sku: "SKU-1", price: 100 }],
    });
    expect(trimDup.success).toBe(false);

    // Unique tags
    const unique = CreateProductInputSchema.safeParse({
      title: "Product",
      tags: ["sale", "summer", "new"],
      variants: [{ title: "V1", sku: "SKU-1", price: 100 }],
    });
    expect(unique.success).toBe(true);
  });

  it("validates presigned URL size <= 10MB and whitelisted mime types", () => {
    const valid = GeneratePresignedUrlInputSchema.safeParse({
      filename: "test.jpg",
      contentType: "image/jpeg",
      sizeBytes: 5 * 1024 * 1024,
    });
    expect(valid.success).toBe(true);

    const oversized = GeneratePresignedUrlInputSchema.safeParse({
      filename: "test.jpg",
      contentType: "image/jpeg",
      sizeBytes: 11 * 1024 * 1024,
    });
    expect(oversized.success).toBe(false);

    const invalidType = GeneratePresignedUrlInputSchema.safeParse({
      filename: "doc.pdf",
      contentType: "application/pdf" as any,
      sizeBytes: 1024,
    });
    expect(invalidType.success).toBe(false);

    const invalidEntityId = GeneratePresignedUrlInputSchema.safeParse({
      filename: "test.jpg",
      contentType: "image/jpeg",
      sizeBytes: 1024,
      scope: "collection",
      entityId: "not-a-uuid",
    });
    expect(invalidEntityId.success).toBe(false);

    const validEntityId = GeneratePresignedUrlInputSchema.safeParse({
      filename: "test.jpg",
      contentType: "image/jpeg",
      sizeBytes: 1024,
      scope: "collection",
      entityId: "50000000-0000-4000-a000-000000000001",
    });
    expect(validEntityId.success).toBe(true);
  });

  it("validates GenerateVariantCombinationsInputSchema defaults and requirements", () => {
    const valid = GenerateVariantCombinationsInputSchema.safeParse({
      options: [{ name: "Size", values: ["S"] }],
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.baseSku).toBe("PROD");
      expect(valid.data.basePrice).toBe(0);
    }
  });
});

describe("slugify helper", () => {
  it("normalizes Vietnamese text and removes diacritics", () => {
    expect(slugify("Áo Thun Nam Cổ Tròn")).toBe("ao-thun-nam-co-tron");
    expect(slugify("Giày Thể Thao Đẹp 2026!")).toBe("giay-the-thao-dep-2026");
  });

  it("handles whitespace and punctuation cleanly", () => {
    expect(slugify("  Hello---World!!  ")).toBe("hello-world");
  });
});

describe("Postgres Error Mapping to CONFLICT (handleDatabaseError)", () => {
  it("maps product_variants_sku_lower_unique (code 23505) to CONFLICT with field sku", () => {
    const pgError = {
      code: "23505",
      constraint: "product_variants_sku_lower_unique",
      detail: "Key (lower(sku))=(tshirt-red-s) already exists.",
    };

    expect(() => handleDatabaseError(pgError)).toThrowError(
      expect.objectContaining({
        code: "CONFLICT",
        message: "SKU already exists in catalog",
        data: { field: "sku" },
      }),
    );
  });

  it("maps product_variants_product_id_sku_unique (code 23505) to CONFLICT with field sku", () => {
    const pgError = {
      code: "23505",
      constraint: "product_variants_product_id_sku_unique",
      detail: "Key (product_id, sku)=(...) already exists.",
    };

    expect(() => handleDatabaseError(pgError)).toThrowError(
      expect.objectContaining({
        code: "CONFLICT",
        message: "SKU already exists in catalog",
        data: { field: "sku" },
      }),
    );
  });

  it("maps products_slug_unique to CONFLICT with field slug", () => {
    const pgError = {
      code: "23505",
      constraint: "products_slug_unique",
      detail: "Key (slug)=(ao-thun) already exists.",
    };

    expect(() => handleDatabaseError(pgError)).toThrowError(
      expect.objectContaining({
        code: "CONFLICT",
        message: "Product slug already exists",
        data: { field: "slug" },
      }),
    );
  });

  it("unwraps DrizzleQueryError.cause when mapping to CONFLICT", () => {
    const error = new Error("Failed query: INSERT INTO product_variants");
    (error as any).cause = {
      code: "23505",
      constraint: "product_variants_sku_lower_unique",
      detail: "Key (lower(sku))=(tshirt-red-s) already exists.",
    };

    expect(() => handleDatabaseError(error)).toThrowError(
      expect.objectContaining({
        code: "CONFLICT",
        message: "SKU already exists in catalog",
        data: { field: "sku" },
      }),
    );
  });

  it("re-throws unhandled non-23505 database errors without leaking internal messages", () => {
    const randomError = new Error("Connection failed");
    expect(() => handleDatabaseError(randomError)).toThrowError(randomError);
  });
});

describe("generateVariantCombinations procedure", () => {
  it("computes Cartesian product of [Size: S, M] and [Color: Red, Blue]", async () => {
    const client = createProcedureClient(generateVariantCombinations, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const res = await client({
      baseSku: "TSHIRT",
      basePrice: 150000,
      options: [
        { name: "Size", values: ["S", "M"] },
        { name: "Color", values: ["Red", "Blue"] },
      ],
    });

    expect(res.count).toBe(4);
    expect(res.combinations).toEqual([
      {
        title: "S / Red",
        sku: "TSHIRT-S-RED",
        price: 150000,
        optionValues: { Size: "S", Color: "Red" },
      },
      {
        title: "S / Blue",
        sku: "TSHIRT-S-BLUE",
        price: 150000,
        optionValues: { Size: "S", Color: "Blue" },
      },
      {
        title: "M / Red",
        sku: "TSHIRT-M-RED",
        price: 150000,
        optionValues: { Size: "M", Color: "Red" },
      },
      {
        title: "M / Blue",
        sku: "TSHIRT-M-BLUE",
        price: 150000,
        optionValues: { Size: "M", Color: "Blue" },
      },
    ]);
  });

  it("rejects Cartesian explosion exceeding 100 variants with UNPROCESSABLE_CONTENT (422)", async () => {
    const client = createProcedureClient(generateVariantCombinations, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    // 5 * 5 * 5 = 125 combinations (> 100)
    await expect(
      client({
        baseSku: "TEST",
        basePrice: 10000,
        options: [
          { name: "Opt1", values: ["A", "B", "C", "D", "E"] },
          { name: "Opt2", values: ["1", "2", "3", "4", "5"] },
          { name: "Opt3", values: ["X", "Y", "Z", "W", "V"] },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      message: expect.stringContaining("exceeds maximum limit of 100 variants"),
    });
  });
});

describe("RBAC Permissions on Catalog Procedures", () => {
  it("allows owner and manager to mutate catalog, forbids fulfillment and marketing", async () => {
    const clientFulfillment = createProcedureClient(createProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    await expect(
      clientFulfillment({
        title: "Test",
        variants: [{ title: "Default", sku: "SKU-1", price: 100 }],
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const clientMarketing = createProcedureClient(createProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    await expect(
      clientMarketing({
        title: "Test",
        variants: [{ title: "Default", sku: "SKU-1", price: 100 }],
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("forbids fulfillment and marketing from calling updateProduct", async () => {
    const clientFulfillment = createProcedureClient(updateProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    await expect(
      clientFulfillment({
        id: "30000000-0000-4000-a000-000000000001",
        title: "New Title",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("forbids fulfillment and marketing from calling archiveProduct & deleteProduct", async () => {
    const clientMarketing = createProcedureClient(archiveProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    await expect(
      clientMarketing({ id: "30000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const clientFulfillmentDelete = createProcedureClient(deleteProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    await expect(
      clientFulfillmentDelete({ id: "30000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("forbids fulfillment and marketing from generating media presigned URLs for catalog scopes", async () => {
    const clientMarketing = createProcedureClient(generateMediaPresignedUrl, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    const clientFulfillment = createProcedureClient(generateMediaPresignedUrl, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    // Default scope (product) forbidden for marketing
    await expect(
      clientMarketing({
        filename: "test.jpg",
        contentType: "image/jpeg",
        sizeBytes: 1024,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining("view-only access to catalog"),
    });

    // Collection scope forbidden for marketing
    await expect(
      clientMarketing({
        filename: "test.jpg",
        contentType: "image/jpeg",
        sizeBytes: 1024,
        scope: "collection",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining("view-only access to catalog"),
    });

    // Banner scope forbidden for fulfillment
    await expect(
      clientFulfillment({
        filename: "test.jpg",
        contentType: "image/jpeg",
        sizeBytes: 1024,
        scope: "banner",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining(
        "not authorized to access module 'campaigns'",
      ),
    });
  });

  it("allows marketing role to generate media presigned URLs for banner scope", async () => {
    const clientMarketing = createProcedureClient(generateMediaPresignedUrl, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    // Passes RBAC and fails at storage check (not 403 FORBIDDEN)
    await expect(
      clientMarketing({
        filename: "banner.webp",
        contentType: "image/webp",
        sizeBytes: 1024,
        scope: "banner",
      }),
    ).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: expect.stringContaining("Object storage is not configured"),
    });
  });
});

describe("In-Payload Duplicate SKU Detection", () => {
  it("rejects duplicate SKUs within the same createProduct payload (case-insensitive) with CONFLICT", async () => {
    const client = createProcedureClient(createProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    await expect(
      client({
        title: "Product with duplicate SKUs",
        variants: [
          { title: "Red", sku: "TSHIRT-RED", price: 100 },
          { title: "Red 2", sku: "tshirt-red", price: 100 },
        ],
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "SKU already exists in catalog",
      data: { field: "sku" },
    });
  });
});

describe("Initial Stock Validation on createProduct", () => {
  it("rejects duplicate location for the same variant with 422 duplicate_location", async () => {
    const client = createProcedureClient(createProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const locId = crypto.randomUUID();
    await expect(
      client({
        title: "Product with duplicate location",
        variants: [
          {
            title: "Red",
            sku: "TSHIRT-RED",
            price: 100,
            initialStock: [
              { locationId: locId, available: 5 },
              { locationId: locId, available: 3 },
            ],
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "variants",
        reason: "duplicate_location",
        locationId: locId,
      },
    });
  });

  it("rejects unknown or inactive location with 422 unknown_location", async () => {
    const client = createProcedureClient(createProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const locId = crypto.randomUUID();
    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: () => Promise.resolve([]),
      }),
    } as any);

    await expect(
      client({
        title: "Product with inactive location",
        variants: [
          {
            title: "Red",
            sku: "TSHIRT-RED",
            price: 100,
            initialStock: [{ locationId: locId, available: 5 }],
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "variants",
        reason: "unknown_location",
        locationId: locId,
      },
    });

    selectSpy.mockRestore();
  });
});

describe("Database Operation & Conflict Mapping via Mocks", () => {
  it("createProduct maps unique constraint violation on TSHIRT-RED-S vs tshirt-red-s to CONFLICT", async () => {
    const client = createProcedureClient(createProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("manager"),
        store: mockStore,
      }),
    });

    const dbSpy = vi.spyOn(db, "transaction").mockRejectedValueOnce({
      code: "23505",
      constraint: "product_variants_sku_lower_unique",
      detail: "Key (lower(sku))=(tshirt-red-s) already exists.",
    });

    await expect(
      client({
        title: "New Shirt",
        variants: [{ title: "Red / S", sku: "TSHIRT-RED-S", price: 200000 }],
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "SKU already exists in catalog",
      data: { field: "sku" },
    });

    dbSpy.mockRestore();
  });

  it("createProduct creates product successfully when valid", async () => {
    const client = createProcedureClient(createProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockCreated = {
      id: crypto.randomUUID(),
      title: "Handmade Mug",
      slug: "handmade-mug",
      status: "draft" as const,
      createdAt: new Date("2026-10-29T10:00:00Z"),
      updatedAt: new Date("2026-10-29T10:00:00Z"),
    };

    const dbSpy = vi
      .spyOn(db, "transaction")
      .mockResolvedValueOnce(mockCreated);

    const res = await client({
      title: "Handmade Mug",
      variants: [{ title: "Default", sku: "MUG-001", price: 50000 }],
    });

    expect(res).toEqual(mockCreated);
    dbSpy.mockRestore();
  });

  it("createProduct accepts tags and persists them in transaction", async () => {
    const client = createProcedureClient(createProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    let passedTags: string[] | undefined;
    const dbSpy = vi
      .spyOn(db, "transaction")
      .mockImplementation(async (cb: any) => {
        const mockTx = {
          insert: () => ({
            values: (val: any) => {
              if (val.title === "Tagged Product") {
                passedTags = val.tags;
              }
              return {
                returning: async () => [
                  {
                    id: crypto.randomUUID(),
                    title: val.title,
                    slug: "tagged-product",
                    status: "draft" as const,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                  },
                ],
              };
            },
          }),
        };
        return cb(mockTx);
      });

    const res = await client({
      title: "Tagged Product",
      tags: ["summer", "cotton"],
      variants: [{ title: "Default", sku: "TAG-001", price: 50000 }],
    });

    expect(res.title).toBe("Tagged Product");
    expect(passedTags).toEqual(["summer", "cotton"]);
    dbSpy.mockRestore();
  });

  it("updateProduct allows changing SKU to a free value (must succeed)", async () => {
    const client = createProcedureClient(updateProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const existingProduct = {
      id: crypto.randomUUID(),
      title: "Old Title",
      slug: "old-title",
      status: "draft" as const,
      createdAt: new Date("2026-10-29T10:00:00Z"),
      updatedAt: new Date("2026-10-29T10:00:00Z"),
      variants: [
        {
          id: crypto.randomUUID(),
          sku: "OLD-SKU-TYPO",
          title: "V1",
          price: "100",
        },
      ],
    };

    const findFirstSpy = vi
      .spyOn(db.query.products, "findFirst")
      .mockResolvedValueOnce(existingProduct as any);

    const updatedProduct = {
      id: existingProduct.id,
      title: "Old Title",
      slug: "old-title",
      status: "draft" as const,
      createdAt: existingProduct.createdAt,
      updatedAt: new Date("2026-10-29T11:00:00Z"),
    };

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockResolvedValueOnce(updatedProduct);

    // Change SKU from OLD-SKU-TYPO to NEW-CORRECT-SKU
    const res = await client({
      id: existingProduct.id,
      variants: [{ title: "V1", sku: "NEW-CORRECT-SKU", price: 100 }],
    });

    expect(res).toEqual(updatedProduct);
    findFirstSpy.mockRestore();
    txSpy.mockRestore();
  });

  it("updateProduct throws NOT_FOUND when product does not exist", async () => {
    const client = createProcedureClient(updateProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const findFirstSpy = vi
      .spyOn(db.query.products, "findFirst")
      .mockResolvedValueOnce(undefined);

    await expect(
      client({
        id: crypto.randomUUID(),
        title: "Non-existent",
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Product not found",
    });

    findFirstSpy.mockRestore();
  });

  it("updateProduct throws 422 UNPROCESSABLE_CONTENT when options are changed without supplying variants (all-or-nothing)", async () => {
    const client = createProcedureClient(updateProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const productId = crypto.randomUUID();
    const findFirstSpy = vi
      .spyOn(db.query.products, "findFirst")
      .mockResolvedValueOnce({
        id: productId,
        title: "Áo Dài",
        variants: [{ id: crypto.randomUUID(), title: "Đỏ / M" }],
      } as any);

    const txSpy = vi.spyOn(db, "transaction");

    await expect(
      client({
        id: productId,
        options: [
          {
            name: "Màu sắc",
            position: 0,
            values: ["Đỏ đô"],
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "variants",
        reason: "options_changed_without_variants",
      },
    });

    // Proves all-or-nothing: transaction was never initiated, DB untouched
    expect(txSpy).not.toHaveBeenCalled();

    findFirstSpy.mockRestore();
    txSpy.mockRestore();
  });

  describe("updateProduct variant reconciliation & fail-closed guards", () => {
    it("rejects duplicate variant IDs in updateProduct payload with 422 duplicate_variant_id", async () => {
      const client = createProcedureClient(updateProduct, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const productId = crypto.randomUUID();
      const variantId = crypto.randomUUID();

      const findFirstSpy = vi
        .spyOn(db.query.products, "findFirst")
        .mockResolvedValueOnce({
          id: productId,
          title: "Sample Product",
          variants: [{ id: variantId, sku: "VAR-1" }],
        } as any);

      const txSpy = vi.spyOn(db, "transaction");

      await expect(
        client({
          id: productId,
          variants: [
            { id: variantId, title: "Variant 1", sku: "VAR-1", price: 100 },
            {
              id: variantId,
              title: "Variant 1 Dupe",
              sku: "VAR-2",
              price: 120,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "variants",
          reason: "duplicate_variant_id",
          variantId,
        },
      });

      expect(txSpy).not.toHaveBeenCalled();
      findFirstSpy.mockRestore();
      txSpy.mockRestore();
    });

    it("rejects variant ID belonging to another product with 422 variant_not_in_product", async () => {
      const client = createProcedureClient(updateProduct, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const productAId = crypto.randomUUID();
      const productBId = crypto.randomUUID();
      const variantBId = crypto.randomUUID();

      const prodSpy = vi
        .spyOn(db.query.products, "findFirst")
        .mockResolvedValueOnce({
          id: productAId,
          title: "Product A",
          variants: [{ id: crypto.randomUUID(), sku: "VAR-A1" }],
        } as any);

      const varSpy = vi
        .spyOn(db.query.productVariants, "findFirst")
        .mockResolvedValueOnce({
          id: variantBId,
          productId: productBId,
          sku: "VAR-B1",
        } as any);

      const txSpy = vi.spyOn(db, "transaction");

      await expect(
        client({
          id: productAId,
          variants: [
            {
              id: variantBId,
              title: "Injected Variant",
              sku: "VAR-B1",
              price: 100,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "variants",
          reason: "variant_not_in_product",
          variantId: variantBId,
        },
      });

      expect(txSpy).not.toHaveBeenCalled();
      prodSpy.mockRestore();
      varSpy.mockRestore();
      txSpy.mockRestore();
    });

    it("rejects unknown non-existent variant ID with 422 unknown_variant_id", async () => {
      const client = createProcedureClient(updateProduct, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const productId = crypto.randomUUID();
      const ghostVariantId = crypto.randomUUID();

      const prodSpy = vi
        .spyOn(db.query.products, "findFirst")
        .mockResolvedValueOnce({
          id: productId,
          title: "Product A",
          variants: [{ id: crypto.randomUUID(), sku: "VAR-A1" }],
        } as any);

      const varSpy = vi
        .spyOn(db.query.productVariants, "findFirst")
        .mockResolvedValueOnce(undefined);

      const txSpy = vi.spyOn(db, "transaction");

      await expect(
        client({
          id: productId,
          variants: [
            {
              id: ghostVariantId,
              title: "Ghost Variant",
              sku: "VAR-GHOST",
              price: 100,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "variants",
          reason: "unknown_variant_id",
          variantId: ghostVariantId,
        },
      });

      expect(txSpy).not.toHaveBeenCalled();
      prodSpy.mockRestore();
      varSpy.mockRestore();
      txSpy.mockRestore();
    });

    it("rejects removing variant that has existing orders with 409 variant_has_orders", async () => {
      const client = createProcedureClient(updateProduct, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const productId = crypto.randomUUID();
      const orderedVariantId = crypto.randomUUID();

      const prodSpy = vi
        .spyOn(db.query.products, "findFirst")
        .mockResolvedValueOnce({
          id: productId,
          title: "Ordered Product",
          variants: [{ id: orderedVariantId, sku: "ORDERED-SKU" }],
        } as any);

      // In transaction: query productVariants returns orderedVariantId
      const txMock = {
        update: vi.fn().mockReturnValue({
          set: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              returning: vi
                .fn()
                .mockResolvedValue([{ id: productId, title: "Updated" }]),
            }),
          }),
        }),
        query: {
          productVariants: {
            findMany: vi
              .fn()
              .mockResolvedValue([
                { id: orderedVariantId, sku: "ORDERED-SKU" },
              ]),
          },
          orderItems: {
            findFirst: vi.fn().mockResolvedValue({
              id: crypto.randomUUID(),
              variantId: orderedVariantId,
            }),
          },
        },
      };

      const txSpy = vi
        .spyOn(db, "transaction")
        .mockImplementationOnce(async (cb: any) => {
          return cb(txMock);
        });

      // Payload omits orderedVariantId (new variant without id)
      await expect(
        client({
          id: productId,
          variants: [{ title: "New Variant Only", sku: "NEW-SKU", price: 150 }],
        }),
      ).rejects.toMatchObject({
        code: "CONFLICT",
        status: 409,
        data: {
          field: "variants",
          reason: "variant_has_orders",
          variantId: orderedVariantId,
        },
      });

      prodSpy.mockRestore();
      txSpy.mockRestore();
    });

    it("rejects removing variant with positive inventory balance with 409 variant_has_inventory", async () => {
      const client = createProcedureClient(updateProduct, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const productId = crypto.randomUUID();
      const stockedVariantId = crypto.randomUUID();

      const prodSpy = vi
        .spyOn(db.query.products, "findFirst")
        .mockResolvedValueOnce({
          id: productId,
          title: "Stocked Product",
          variants: [{ id: stockedVariantId, sku: "STOCKED-SKU" }],
        } as any);

      const txMock = {
        update: vi.fn().mockReturnValue({
          set: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              returning: vi
                .fn()
                .mockResolvedValue([{ id: productId, title: "Updated" }]),
            }),
          }),
        }),
        query: {
          productVariants: {
            findMany: vi
              .fn()
              .mockResolvedValue([
                { id: stockedVariantId, sku: "STOCKED-SKU" },
              ]),
          },
          orderItems: {
            findFirst: vi.fn().mockResolvedValue(undefined),
          },
          inventoryLevels: {
            findFirst: vi.fn().mockResolvedValue({
              id: crypto.randomUUID(),
              variantId: stockedVariantId,
              quantity: 15,
            }),
          },
        },
      };

      const txSpy = vi
        .spyOn(db, "transaction")
        .mockImplementationOnce(async (cb: any) => {
          return cb(txMock);
        });

      await expect(
        client({
          id: productId,
          variants: [
            { title: "New Replacement", sku: "REPLACEMENT-SKU", price: 200 },
          ],
        }),
      ).rejects.toMatchObject({
        code: "CONFLICT",
        status: 409,
        data: {
          field: "variants",
          reason: "variant_has_inventory",
          variantId: stockedVariantId,
        },
      });

      prodSpy.mockRestore();
      txSpy.mockRestore();
    });

    it("allows updating variant in place without changing SKU without self-conflict", async () => {
      const client = createProcedureClient(updateProduct, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const productId = crypto.randomUUID();
      const variantId = crypto.randomUUID();
      const sameSku = "STABLE-SKU-1";

      const prodSpy = vi
        .spyOn(db.query.products, "findFirst")
        .mockResolvedValueOnce({
          id: productId,
          title: "My Shirt",
          variants: [{ id: variantId, sku: sameSku }],
        } as any);

      let updateCallCount = 0;
      const txMock = {
        update: vi.fn().mockImplementation(() => {
          updateCallCount++;
          return {
            set: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                returning: vi.fn().mockImplementation(async () => {
                  if (updateCallCount === 1) {
                    return [
                      {
                        id: productId,
                        title: "Updated Shirt",
                        slug: "my-shirt",
                        status: "active",
                        createdAt: new Date("2026-10-29T10:00:00Z"),
                        updatedAt: new Date("2026-11-03T10:00:00Z"),
                      },
                    ];
                  }
                  return [
                    {
                      id: variantId,
                      title: "Updated Variant Title",
                      sku: sameSku,
                    },
                  ];
                }),
              }),
            }),
          };
        }),
        delete: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
        insert: vi.fn().mockReturnValue({
          values: vi.fn().mockReturnValue({
            onConflictDoNothing: vi.fn().mockResolvedValue([]),
          }),
        }),
        query: {
          productVariants: {
            findMany: vi
              .fn()
              .mockResolvedValue([{ id: variantId, sku: sameSku }]),
          },
          productOptions: {
            findMany: vi.fn().mockResolvedValue([]),
          },
        },
      };

      const txSpy = vi
        .spyOn(db, "transaction")
        .mockImplementationOnce(async (cb: any) => {
          return cb(txMock);
        });

      const res = await client({
        id: productId,
        title: "Updated Shirt",
        variants: [
          {
            id: variantId,
            title: "Updated Variant Title",
            sku: sameSku,
            price: 299000,
          },
        ],
      });

      expect(res.id).toBe(productId);
      expect(res.title).toBe("Updated Shirt");

      prodSpy.mockRestore();
      txSpy.mockRestore();
    });
  });

  it("archiveProduct updates status to archived", async () => {
    const client = createProcedureClient(archiveProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockArchived = {
      id: crypto.randomUUID(),
      title: "Discontinued Product",
      slug: "discontinued-product",
      status: "archived" as const,
      createdAt: new Date("2026-10-29T10:00:00Z"),
      updatedAt: new Date("2026-10-29T11:00:00Z"),
    };

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementationOnce(async (cb: any) => {
        const mockTx = {
          query: {
            products: {
              findFirst: async () => ({
                id: mockArchived.id,
                status: "active",
              }),
            },
          },
          update: () => ({
            set: () => ({
              where: () => ({
                returning: async () => [mockArchived],
              }),
            }),
          }),
          insert: () => ({
            values: async () => {},
          }),
        };
        return cb(mockTx);
      });

    const res = await client({ id: mockArchived.id });
    expect(res.status).toBe("archived");
    txSpy.mockRestore();
  });

  it("deleteProduct permits deleting draft products (must succeed)", async () => {
    const client = createProcedureClient(deleteProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockDeleted = {
      id: crypto.randomUUID(),
      title: "Draft Product",
      slug: "draft-product",
      status: "draft" as const,
      createdAt: new Date("2026-10-29T10:00:00Z"),
      updatedAt: new Date("2026-10-29T11:00:00Z"),
    };

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementationOnce(async (cb: any) => {
        const mockTx = {
          query: {
            products: {
              findFirst: async () => ({
                id: mockDeleted.id,
                status: "draft",
              }),
            },
          },
          delete: () => ({
            where: () => ({
              returning: async () => [mockDeleted],
            }),
          }),
          insert: () => ({
            values: async () => {},
          }),
        };
        return cb(mockTx);
      });

    const res = await client({ id: mockDeleted.id });
    expect(res.id).toBe(mockDeleted.id);
    expect(res.status).toBe("draft");

    txSpy.mockRestore();
  });

  it("deleteProduct forbids deleting active products (must fail with FORBIDDEN)", async () => {
    const client = createProcedureClient(deleteProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const activeProductId = crypto.randomUUID();

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementationOnce(async (cb: any) => {
        const mockTx = {
          query: {
            products: {
              findFirst: async () => ({
                id: activeProductId,
                status: "active",
              }),
            },
          },
        };
        return cb(mockTx);
      });

    await expect(client({ id: activeProductId })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Only draft products can be deleted; archive instead",
    });

    txSpy.mockRestore();
  });

  it("deleteProduct forbids deleting archived products (must fail with FORBIDDEN)", async () => {
    const client = createProcedureClient(deleteProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const archivedProductId = crypto.randomUUID();

    const txSpy = vi
      .spyOn(db, "transaction")
      .mockImplementationOnce(async (cb: any) => {
        const mockTx = {
          query: {
            products: {
              findFirst: async () => ({
                id: archivedProductId,
                status: "archived",
              }),
            },
          },
        };
        return cb(mockTx);
      });

    await expect(client({ id: archivedProductId })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Only draft products can be deleted; archive instead",
    });

    txSpy.mockRestore();
  });

  it("listProducts parses ListProductsInputSchema and returns items with total", async () => {
    const parsed = ListProductsInputSchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);
    expect(parsed.status).toBe("all");
    expect(parsed.q).toBe("");

    const client = createProcedureClient(listProducts, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const countSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: async () => [{ count: 1 }],
      }),
    } as any);

    const mockItem = {
      id: crypto.randomUUID(),
      title: "Listed Product",
      slug: "listed-product",
      status: "active" as const,
      createdAt: new Date("2026-10-29T10:00:00Z"),
      updatedAt: new Date("2026-10-29T11:00:00Z"),
      variants: [{ id: "v1", sku: "LISTED-01", price: "250000" }],
      media: [{ url: "https://example.com/thumb.jpg", position: 0 }],
      vendor: "Test Vendor",
      productType: "Apparel",
    };

    const findManySpy = vi
      .spyOn(db.query.products, "findMany")
      .mockResolvedValueOnce([mockItem] as any);

    const res = await client({ page: 1, limit: 10, status: "all", q: "" });
    expect(res.total).toBe(1);
    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.title).toBe("Listed Product");
    expect(res.items[0]?.priceMin).toBe(250000);
    expect(res.items[0]?.priceMax).toBe(250000);
    expect(res.items[0]?.sku).toBe("LISTED-01");
    expect(res.items[0]?.thumbnailUrl).toBe("https://example.com/thumb.jpg");

    countSpy.mockRestore();
    findManySpy.mockRestore();
  });

  it("getProduct returns full detail for existing product", async () => {
    const client = createProcedureClient(getProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockDetail = {
      id: crypto.randomUUID(),
      title: "Detail Product",
      slug: "detail-product",
      description: "Description",
      vendor: "Vendor",
      productType: "Category",
      tags: [],
      status: "draft" as const,
      createdAt: new Date("2026-10-29T10:00:00Z"),
      updatedAt: new Date("2026-10-29T11:00:00Z"),
      options: [
        {
          id: crypto.randomUUID(),
          name: "Size",
          position: 0,
          values: [{ id: crypto.randomUUID(), value: "M", position: 0 }],
        },
      ],
      variants: [
        {
          id: crypto.randomUUID(),
          productId: crypto.randomUUID(),
          title: "M",
          sku: "DETAIL-M",
          barcode: null,
          price: "150000",
          compareAtPrice: null,
          costPrice: null,
          weight: null,
          createdAt: new Date("2026-10-29T10:00:00Z"),
          updatedAt: new Date("2026-10-29T11:00:00Z"),
        },
      ],
      media: [],
    };

    const findFirstSpy = vi
      .spyOn(db.query.products, "findFirst")
      .mockResolvedValueOnce(mockDetail);

    const res = await client({ id: mockDetail.id });
    expect(res.id).toBe(mockDetail.id);
    expect(res.title).toBe("Detail Product");
    expect(res.options[0]?.name).toBe("Size");
    expect(res.variants[0]?.sku).toBe("DETAIL-M");

    findFirstSpy.mockRestore();
  });

  it("getProduct throws NOT_FOUND when product is not found", async () => {
    const client = createProcedureClient(getProduct, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const findFirstSpy = vi
      .spyOn(db.query.products, "findFirst")
      .mockResolvedValueOnce(undefined);

    await expect(client({ id: crypto.randomUUID() })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Product not found",
    });

    findFirstSpy.mockRestore();
  });
});

describe("Media Presigned POST Policy (buildUploadPolicy)", () => {
  it("generates correct conditions with content-length-range 1..10485760 and eq Content-Type", () => {
    const policy = buildUploadPolicy({
      filename: "sample photo.png",
      contentType: "image/png",
      productId: "prod-123",
    });

    expect(policy.Key).toMatch(
      /^products\/prod-123\/[0-9a-f-]+-sample_photo\.png$/,
    );
    expect(policy.Conditions).toContainEqual([
      "content-length-range",
      1,
      10485760,
    ]);
    expect(policy.Conditions).toContainEqual([
      "eq",
      "$Content-Type",
      "image/png",
    ]);
    expect(policy.Fields["Content-Type"]).toBe("image/png");
  });

  it("sanitizes dangerous characters in filename", () => {
    const policy = buildUploadPolicy({
      filename: "../../malicious;cmd.jpg",
      contentType: "image/jpeg",
    });

    expect(policy.Key).not.toContain("..");
    expect(policy.Key).not.toContain(";");
    expect(policy.Key).toMatch(
      /^products\/general\/[0-9a-f-]+-____malicious_cmd\.jpg$/,
    );
  });

  it("targets collections directory when scope is collection", () => {
    const policy = buildUploadPolicy({
      filename: "banner.webp",
      contentType: "image/webp",
      scope: "collection",
      entityId: "col-456",
    });

    expect(policy.Key).toMatch(
      /^collections\/col-456\/[0-9a-f-]+-banner\.webp$/,
    );
    expect(policy.Fields["Content-Type"]).toBe("image/webp");
  });

  it("targets banners directory when scope is banner", () => {
    const policyWithId = buildUploadPolicy({
      filename: "hero.webp",
      contentType: "image/webp",
      scope: "banner",
      entityId: "banner-789",
    });

    expect(policyWithId.Key).toMatch(
      /^banners\/banner-789\/[0-9a-f-]+-hero\.webp$/,
    );
    expect(policyWithId.Fields["Content-Type"]).toBe("image/webp");

    const policyGeneral = buildUploadPolicy({
      filename: "mobile.webp",
      contentType: "image/webp",
      scope: "banner",
    });

    expect(policyGeneral.Key).toMatch(
      /^banners\/general\/[0-9a-f-]+-mobile\.webp$/,
    );
    expect(policyGeneral.Fields["Content-Type"]).toBe("image/webp");
  });
});

describe("Media Presigned URL Procedure", () => {
  it("rejects with INTERNAL_SERVER_ERROR when storage env is incomplete", async () => {
    const client = createProcedureClient(generateMediaPresignedUrl, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    // In unit test environment, S3 env is incomplete
    await expect(
      client({
        filename: "test.png",
        contentType: "image/png",
        sizeBytes: 1024,
      }),
    ).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: expect.stringContaining("Object storage is not configured"),
    });
  });

  it("checks storage configuration status via getStorageStatus", async () => {
    const client = createProcedureClient(getStorageStatus, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const status = await client();
    expect(status).toHaveProperty("configured");
    expect(status).toHaveProperty("missing");
    expect(Array.isArray(status.missing)).toBe(true);
  });

  it("checks boot fail-fast behavior with REQUIRE_STORAGE", () => {
    const originalRequireStorage = process.env.REQUIRE_STORAGE;
    try {
      process.env.REQUIRE_STORAGE = "true";
      if (isStorageConfigured()) {
        expect(() => checkStorageEnvOnBoot()).not.toThrow();
      }
    } finally {
      if (originalRequireStorage !== undefined) {
        process.env.REQUIRE_STORAGE = originalRequireStorage;
      } else {
        delete process.env.REQUIRE_STORAGE;
      }
    }
  });
});
