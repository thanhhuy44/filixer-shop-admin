import { ORPCError } from "@orpc/server";

export interface PgDatabaseError {
  code: string;
  constraint?: string;
  detail?: string;
  table?: string;
  schema?: string;
}

/**
 * Traverses an error and its nested cause chain (e.g. DrizzleQueryError.cause)
 * to locate the underlying PostgreSQL driver error with a 5-character SQLSTATE code.
 */
export const extractPgError = (error: unknown): PgDatabaseError | null => {
  if (typeof error !== "object" || error === null) {
    return null;
  }

  let curr: unknown = error;
  while (curr && typeof curr === "object") {
    const candidate = curr as Record<string, unknown>;
    if (
      typeof candidate.code === "string" &&
      /^[0-9A-Z]{5}$/.test(candidate.code)
    ) {
      return {
        code: candidate.code,
        constraint:
          typeof candidate.constraint === "string"
            ? candidate.constraint
            : undefined,
        detail:
          typeof candidate.detail === "string" ? candidate.detail : undefined,
        table:
          typeof candidate.table === "string" ? candidate.table : undefined,
        schema:
          typeof candidate.schema === "string" ? candidate.schema : undefined,
      };
    }
    curr = "cause" in candidate ? candidate.cause : null;
  }

  return null;
};

/**
 * Maps Postgres unique violations for customers.
 * Whitelist: customers_email_lower_unique -> CONFLICT { field: "email" }.
 * All other errors are re-thrown (yielding 500).
 */
export const handleCustomerDbError = (error: unknown): never => {
  const pgError = extractPgError(error);
  if (pgError?.code === "23505") {
    const constraint = pgError.constraint ?? "";
    if (constraint === "customers_email_lower_unique") {
      throw new ORPCError("CONFLICT", {
        message: "A customer with this email already exists",
        data: { field: "email" },
      });
    }
  }
  throw error;
};

/**
 * Maps Postgres unique violations for products & variants.
 * Whitelist:
 * - product_variants_sku_lower_unique | product_variants_product_id_sku_unique -> CONFLICT { field: "sku" }
 * - products_slug_unique -> CONFLICT { field: "slug" }
 * All other errors are re-thrown (yielding 500).
 */
export const handleProductDbError = (error: unknown): never => {
  const pgError = extractPgError(error);
  if (pgError?.code === "23505") {
    const constraint = pgError.constraint ?? "";
    if (
      constraint === "product_variants_sku_lower_unique" ||
      constraint === "product_variants_product_id_sku_unique"
    ) {
      throw new ORPCError("CONFLICT", {
        message: "SKU already exists in catalog",
        data: { field: "sku" },
      });
    }
    if (constraint === "products_slug_unique") {
      throw new ORPCError("CONFLICT", {
        message: "Product slug already exists",
        data: { field: "slug" },
      });
    }
  }
  throw error;
};

/**
 * Maps Postgres unique violations for collections.
 * Whitelist: collections_slug_unique -> CONFLICT { field: "slug" }.
 * All other errors are re-thrown (yielding 500).
 */
export const handleCollectionDbError = (error: unknown): never => {
  const pgError = extractPgError(error);
  if (pgError?.code === "23505") {
    const constraint = pgError.constraint ?? "";
    if (constraint === "collections_slug_unique") {
      throw new ORPCError("CONFLICT", {
        message: "Collection handle/slug already exists",
        data: { field: "slug" },
      });
    }
  }
  throw error;
};

/**
 * Maps Postgres unique violations for discounts.
 * Whitelist: discounts_code_lower_unique -> CONFLICT { field: "code" }.
 * All other errors are re-thrown (yielding 500).
 */
export const handleDiscountDbError = (error: unknown): never => {
  const pgError = extractPgError(error);
  if (pgError?.code === "23505") {
    const constraint = pgError.constraint ?? "";
    if (constraint === "discounts_code_lower_unique") {
      throw new ORPCError("CONFLICT", {
        message: "A discount with this code already exists",
        data: { field: "code" },
      });
    }
  }
  throw error;
};

/**
 * Maps Postgres unique & check violations for orders.
 * Whitelist:
 * - orders_order_number_unique (23505) -> CONFLICT { field: "orderNumber" }
 * - order_items_fulfilled_quantity_range (23514) -> UNPROCESSABLE_CONTENT { constraint: "order_items_fulfilled_quantity_range" }
 * All other errors are re-thrown (yielding 500).
 */
export const handleOrderDbError = (error: unknown): never => {
  const pgError = extractPgError(error);
  if (pgError?.code === "23505") {
    const constraint = pgError.constraint ?? "";
    if (constraint === "orders_order_number_unique") {
      throw new ORPCError("CONFLICT", {
        message: "Order number already exists",
        data: { field: "orderNumber" },
      });
    }
  }
  if (pgError?.code === "23514") {
    const constraint = pgError.constraint ?? "";
    if (constraint === "order_items_fulfilled_quantity_range") {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "Fulfilled quantity cannot exceed ordered item quantity",
        data: { constraint: "order_items_fulfilled_quantity_range" },
      });
    }
  }
  throw error;
};

/**
 * Maps Postgres check & foreign key violations for campaigns and promotional banners.
 * Whitelist:
 * - campaigns_date_range_valid (23514) -> UNPROCESSABLE_CONTENT { field: "endsAt", reason: "date_range_valid" }
 * - campaign_banners_date_range_valid (23514) -> UNPROCESSABLE_CONTENT { field: "endsAt", reason: "date_range_valid" }
 * - campaigns_budget_non_negative (23514) -> UNPROCESSABLE_CONTENT { field: "budget", reason: "budget_non_negative" }
 * - campaign_banners_position_non_negative (23514) -> UNPROCESSABLE_CONTENT { field: "position", reason: "position_non_negative" }
 * All other errors are re-thrown (yielding 500).
 */
export const handleCampaignDbError = (error: unknown): never => {
  const pgError = extractPgError(error);
  if (pgError?.code === "23514") {
    const constraint = pgError.constraint ?? "";
    if (
      constraint === "campaigns_date_range_valid" ||
      constraint === "campaign_banners_date_range_valid"
    ) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "End date must be greater than or equal to start date",
        data: { field: "endsAt", reason: "date_range_valid" },
      });
    }
    if (constraint === "campaigns_budget_non_negative") {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "Budget must be greater than or equal to zero",
        data: { field: "budget", reason: "budget_non_negative" },
      });
    }
    if (constraint === "campaign_banners_position_non_negative") {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "Banner position must be greater than or equal to zero",
        data: { field: "position", reason: "position_non_negative" },
      });
    }
  }
  throw error;
};
