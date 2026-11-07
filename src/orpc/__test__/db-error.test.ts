import { ORPCError } from "@orpc/server";
import { describe, expect, it } from "vitest";

import {
  extractPgError,
  handleCollectionDbError,
  handleCustomerDbError,
  handleDiscountDbError,
  handleOrderDbError,
  handleProductDbError,
} from "@/orpc/db-error.ts";

describe("PostgreSQL Error Extractor (extractPgError)", () => {
  it("extracts pg error properties from a direct error object", () => {
    const directPgError = {
      code: "23505",
      constraint: "customers_email_lower_unique",
      detail: "Key (lower(email))=(alice@example.com) already exists.",
    };

    const extracted = extractPgError(directPgError);
    expect(extracted).toEqual({
      code: "23505",
      constraint: "customers_email_lower_unique",
      detail: "Key (lower(email))=(alice@example.com) already exists.",
      table: undefined,
      schema: undefined,
    });
  });

  it("unwraps DrizzleQueryError.cause correctly", () => {
    const drizzleError = new Error("Failed query: INSERT INTO customers ...");
    (drizzleError as any).cause = {
      code: "23505",
      constraint: "customers_email_lower_unique",
      detail: "Key (lower(email))=(alice@example.com) already exists.",
    };

    const extracted = extractPgError(drizzleError);
    expect(extracted).toEqual({
      code: "23505",
      constraint: "customers_email_lower_unique",
      detail: "Key (lower(email))=(alice@example.com) already exists.",
      table: undefined,
      schema: undefined,
    });
  });

  it("unwraps deeply nested cause chains", () => {
    const outer = {
      message: "Top-level transaction error",
      cause: {
        message: "DrizzleQueryError",
        cause: {
          code: "23505",
          constraint: "product_variants_sku_lower_unique",
        },
      },
    };

    const extracted = extractPgError(outer);
    expect(extracted?.code).toBe("23505");
    expect(extracted?.constraint).toBe("product_variants_sku_lower_unique");
  });

  it("returns null for non-pg errors or missing code", () => {
    expect(extractPgError(null)).toBeNull();
    expect(extractPgError(undefined)).toBeNull();
    expect(extractPgError("string error")).toBeNull();
    expect(extractPgError(12345)).toBeNull();
    expect(extractPgError(new Error("Standard Javascript Error"))).toBeNull();
    expect(extractPgError({ code: "INVALID_CODE_FORMAT" })).toBeNull();
  });
});

describe("Customer DB Error Handler", () => {
  it("maps customers_email_lower_unique to CONFLICT { field: 'email' }", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "customers_email_lower_unique",
    };

    expect(() => handleCustomerDbError(error)).toThrowError(ORPCError);
    try {
      handleCustomerDbError(error);
    } catch (err) {
      const orpcErr = err as ORPCError<any, any>;
      expect(orpcErr.code).toBe("CONFLICT");
      expect(orpcErr.message).toBe("A customer with this email already exists");
      expect(orpcErr.data).toEqual({ field: "email" });
    }
  });

  it("re-throws unwhitelisted constraints to produce 500", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "some_other_unique_constraint",
    };

    expect(() => handleCustomerDbError(error)).toThrow(error);
  });

  it("re-throws non-23505 Postgres errors to produce 500", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23502", // NOT NULL violation
      column: "name",
    };

    expect(() => handleCustomerDbError(error)).toThrow(error);
  });
});

describe("Product DB Error Handler", () => {
  it("maps product_variants_sku_lower_unique to CONFLICT { field: 'sku' }", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "product_variants_sku_lower_unique",
    };

    try {
      handleProductDbError(error);
    } catch (err) {
      const orpcErr = err as ORPCError<any, any>;
      expect(orpcErr.code).toBe("CONFLICT");
      expect(orpcErr.message).toBe("SKU already exists in catalog");
      expect(orpcErr.data).toEqual({ field: "sku" });
    }
  });

  it("maps product_variants_product_id_sku_unique to CONFLICT { field: 'sku' }", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "product_variants_product_id_sku_unique",
    };

    try {
      handleProductDbError(error);
    } catch (err) {
      const orpcErr = err as ORPCError<any, any>;
      expect(orpcErr.code).toBe("CONFLICT");
      expect(orpcErr.data).toEqual({ field: "sku" });
    }
  });

  it("maps products_slug_unique to CONFLICT { field: 'slug' }", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "products_slug_unique",
    };

    try {
      handleProductDbError(error);
    } catch (err) {
      const orpcErr = err as ORPCError<any, any>;
      expect(orpcErr.code).toBe("CONFLICT");
      expect(orpcErr.message).toBe("Product slug already exists");
      expect(orpcErr.data).toEqual({ field: "slug" });
    }
  });

  it("re-throws other constraints and error codes to produce 500", () => {
    const error = new Error("Foreign key violation");
    (error as any).cause = {
      code: "23503",
    };

    expect(() => handleProductDbError(error)).toThrow(error);
  });
});

describe("Collection DB Error Handler", () => {
  it("maps collections_slug_unique to CONFLICT { field: 'slug' }", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "collections_slug_unique",
    };

    try {
      handleCollectionDbError(error);
    } catch (err) {
      const orpcErr = err as ORPCError<any, any>;
      expect(orpcErr.code).toBe("CONFLICT");
      expect(orpcErr.message).toBe("Collection handle/slug already exists");
      expect(orpcErr.data).toEqual({ field: "slug" });
    }
  });

  it("re-throws other constraints to produce 500", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "unwhitelisted_collection_idx",
    };

    expect(() => handleCollectionDbError(error)).toThrow(error);
  });
});

describe("Discount DB Error Handler", () => {
  it("maps discounts_code_lower_unique to CONFLICT { field: 'code' }", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "discounts_code_lower_unique",
    };

    try {
      handleDiscountDbError(error);
    } catch (err) {
      const orpcErr = err as ORPCError<any, any>;
      expect(orpcErr.code).toBe("CONFLICT");
      expect(orpcErr.message).toBe("A discount with this code already exists");
      expect(orpcErr.data).toEqual({ field: "code" });
    }
  });

  it("re-throws other constraints to produce 500", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "other_discount_idx",
    };

    expect(() => handleDiscountDbError(error)).toThrow(error);
  });
});

describe("Order DB Error Handler", () => {
  it("maps orders_order_number_unique to CONFLICT { field: 'orderNumber' }", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23505",
      constraint: "orders_order_number_unique",
    };

    try {
      handleOrderDbError(error);
    } catch (err) {
      const orpcErr = err as ORPCError<any, any>;
      expect(orpcErr.code).toBe("CONFLICT");
      expect(orpcErr.message).toBe("Order number already exists");
      expect(orpcErr.data).toEqual({ field: "orderNumber" });
    }
  });

  it("maps order_items_fulfilled_quantity_range (23514) to UNPROCESSABLE_CONTENT (422)", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23514",
      constraint: "order_items_fulfilled_quantity_range",
    };

    try {
      handleOrderDbError(error);
    } catch (err) {
      const orpcErr = err as ORPCError<any, any>;
      expect(orpcErr.code).toBe("UNPROCESSABLE_CONTENT");
      expect(orpcErr.status).toBe(422);
      expect(orpcErr.message).toBe(
        "Fulfilled quantity cannot exceed ordered item quantity",
      );
      expect(orpcErr.data).toEqual({
        constraint: "order_items_fulfilled_quantity_range",
      });
    }
  });

  it("re-throws unwhitelisted constraints to produce 500", () => {
    const error = new Error("Query failed");
    (error as any).cause = {
      code: "23514",
      constraint: "orders_shipping_address_not_empty",
    };

    expect(() => handleOrderDbError(error)).toThrow(error);
  });
});
