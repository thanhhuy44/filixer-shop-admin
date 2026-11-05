import { z } from "zod";

export const DiscountTypeSchema = z.enum([
  "percentage",
  "fixed_amount",
  "free_shipping",
]);
export type DiscountType = z.infer<typeof DiscountTypeSchema>;

export const DiscountAppliesToSchema = z.enum([
  "all_products",
  "specific_collections",
  "specific_products",
]);
export type DiscountAppliesTo = z.infer<typeof DiscountAppliesToSchema>;

export const DiscountMinRequirementSchema = z.enum([
  "none",
  "minimum_amount",
  "minimum_quantity",
]);
export type DiscountMinRequirement = z.infer<
  typeof DiscountMinRequirementSchema
>;

export const DiscountStatusSchema = z.enum([
  "active",
  "scheduled",
  "expired",
  "disabled",
]);
export type DiscountStatus = z.infer<typeof DiscountStatusSchema>;

/**
 * Validates that an input date string is either:
 * 1. Date-only format: YYYY-MM-DD
 * 2. Full ISO 8601 datetime with explicit timezone offset (Z or +/-HH:mm)
 */
export const isValidDateInput = (str: string): boolean => {
  if (typeof str !== "string") return false;
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(str);
  const isIsoWithOffset =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}(:?\d{2})?)$/i.test(
      str,
    );
  if (!isDateOnly && !isIsoWithOffset) return false;
  const d = new Date(str);
  return !Number.isNaN(d.getTime());
};

export const parseDiscountStartDate = (d: Date | string): Date => {
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return new Date(`${d}T00:00:00.000+07:00`);
  }
  return new Date(d);
};

export const parseDiscountEndDate = (d: Date | string): Date => {
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return new Date(`${d}T23:59:59.999+07:00`);
  }
  return new Date(d);
};

export const DiscountDateStringSchema = z
  .string()
  .refine(
    isValidDateInput,
    "Date must be in YYYY-MM-DD format or ISO 8601 with timezone offset",
  );

/**
 * Pure helper function to compute discount status deterministically.
 * Shared between server procedures and client UI badges.
 *
 * Normalizes date-only values according to store timezone (Asia/Ho_Chi_Minh):
 * - startDate: 00:00:00.000+07:00
 * - endDate: 23:59:59.999+07:00
 * Exact millisecond boundary: 1ms before end is active; 1ms after end is expired.
 */
export const discountStatusOf = (
  discount: {
    isActive: boolean;
    startDate: Date | string;
    endDate?: Date | string | null;
  },
  now: Date = new Date(),
): DiscountStatus => {
  if (!discount.isActive) {
    return "disabled";
  }

  const start = parseDiscountStartDate(discount.startDate);
  if (now.getTime() < start.getTime()) {
    return "scheduled";
  }

  if (discount.endDate) {
    const end = parseDiscountEndDate(discount.endDate);
    if (now.getTime() > end.getTime()) {
      return "expired";
    }
  }

  return "active";
};

export const DiscountItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  code: z.string().nullable(),
  isAutomatic: z.boolean(),
  type: DiscountTypeSchema,
  value: z.string(),
  appliesTo: DiscountAppliesToSchema,
  targetIds: z.array(z.string()),
  minRequirementType: DiscountMinRequirementSchema,
  minRequirementValue: z.string().nullable(),
  usageLimitTotal: z.number().int().nullable(),
  usageLimitPerCustomer: z.number().int().nullable(),
  isActive: z.boolean(),
  status: DiscountStatusSchema,
  timesUsed: z.number().int(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DiscountItem = z.infer<typeof DiscountItemSchema>;

export const ListDiscountsInputSchema = z.object({
  q: z.string().optional(),
  type: DiscountTypeSchema.optional(),
  status: DiscountStatusSchema.optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(50),
});
export type ListDiscountsInput = z.infer<typeof ListDiscountsInputSchema>;

export const ListDiscountsOutputSchema = z.object({
  items: z.array(DiscountItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  totalPages: z.number().int(),
});
export type ListDiscountsOutput = z.infer<typeof ListDiscountsOutputSchema>;

export const GetDiscountInputSchema = z.object({
  id: z.string().uuid(),
});
export type GetDiscountInput = z.infer<typeof GetDiscountInputSchema>;

export const CouponCodeSchema = z
  .string()
  .trim()
  .min(3, "Code must be at least 3 characters")
  .max(50, "Code cannot exceed 50 characters")
  .regex(
    /^[A-Za-z0-9_-]+$/,
    "Code must contain only alphanumeric characters, underscores, or hyphens",
  );

export const CreateDiscountInputSchema = z
  .object({
    title: z.string().min(1, "Title is required").max(255),
    isAutomatic: z.boolean().default(false),
    code: z.string().trim().optional().nullable(),
    type: DiscountTypeSchema,
    value: z.number().min(0, "Discount value must be non-negative").default(0),
    appliesTo: DiscountAppliesToSchema.default("all_products"),
    targetIds: z.array(z.string()).default([]),
    minRequirementType: DiscountMinRequirementSchema.default("none"),
    minRequirementValue: z.number().min(0).optional().default(0),
    usageLimitTotal: z.number().int().positive().optional().nullable(),
    usageLimitPerCustomer: z.number().int().positive().optional().nullable(),
    isActive: z.boolean().default(true),
    startDate: DiscountDateStringSchema,
    endDate: DiscountDateStringSchema.optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.isAutomatic) {
      if (
        data.code !== undefined &&
        data.code !== null &&
        data.code.trim() !== ""
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Automatic promotion cannot have a coupon code",
          path: ["code"],
          params: { code: "code_not_allowed" },
        });
      }
    } else {
      if (!data.code || data.code.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Coupon code is required for non-automatic discount vouchers",
          path: ["code"],
          params: { code: "code_required" },
        });
      } else {
        const codeParsed = CouponCodeSchema.safeParse(data.code);
        if (!codeParsed.success) {
          for (const issue of codeParsed.error.issues) {
            ctx.addIssue({
              ...issue,
              path: ["code"],
            });
          }
        }
      }
    }
  })
  .refine(
    (data) => {
      if (data.type === "percentage" && data.value > 100) {
        return false;
      }
      return true;
    },
    {
      message: "Percentage discount cannot exceed 100%",
      path: ["value"],
    },
  )
  .refine(
    (data) => {
      if (data.endDate) {
        return (
          parseDiscountEndDate(data.endDate) >
          parseDiscountStartDate(data.startDate)
        );
      }
      return true;
    },
    {
      message: "End date must be after start date",
      path: ["endDate"],
    },
  );
export type CreateDiscountInput = z.infer<typeof CreateDiscountInputSchema>;

export const UpdateDiscountInputSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string().min(1, "Title is required").max(255).optional(),
    isAutomatic: z.boolean().optional(),
    code: z.string().trim().optional().nullable(),
    type: DiscountTypeSchema.optional(),
    value: z.number().min(0).optional(),
    appliesTo: DiscountAppliesToSchema.optional(),
    targetIds: z.array(z.string()).optional(),
    minRequirementType: DiscountMinRequirementSchema.optional(),
    minRequirementValue: z.number().min(0).optional().nullable(),
    usageLimitTotal: z.number().int().positive().optional().nullable(),
    usageLimitPerCustomer: z.number().int().positive().optional().nullable(),
    isActive: z.boolean().optional(),
    startDate: DiscountDateStringSchema.optional(),
    endDate: DiscountDateStringSchema.optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (
      data.code !== undefined &&
      data.code !== null &&
      data.code.trim() !== ""
    ) {
      const codeParsed = CouponCodeSchema.safeParse(data.code);
      if (!codeParsed.success) {
        for (const issue of codeParsed.error.issues) {
          ctx.addIssue({
            ...issue,
            path: ["code"],
          });
        }
      }
    }
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return (
          parseDiscountEndDate(data.endDate) >
          parseDiscountStartDate(data.startDate)
        );
      }
      return true;
    },
    {
      message: "End date must be after start date",
      path: ["endDate"],
    },
  );
export type UpdateDiscountInput = z.infer<typeof UpdateDiscountInputSchema>;

export const CouponCartItemInputSchema = z.object({
  productId: z.string().uuid("Product ID must be a valid UUID"),
  variantId: z.string().uuid("Variant ID must be a valid UUID").optional(),
  title: z.string().optional(),
  sku: z.string().optional(),
  price: z.number().min(0, "Price must be non-negative"),
  quantity: z.number().int().min(1, "Quantity must be at least 1"),
});
export type CouponCartItemInput = z.infer<typeof CouponCartItemInputSchema>;

export const ValidateCouponCodeInputSchema = z.object({
  code: z.string().min(1, "Coupon code is required"),
  cartSubtotal: z.number().min(0, "Subtotal must be non-negative").default(0),
  cartQuantity: z.number().int().min(0).default(1),
  customerId: z.string().uuid().optional().nullable(),
  customerEmail: z.string().email().optional().nullable(),
  items: z.array(CouponCartItemInputSchema).optional(),
});
export type ValidateCouponCodeInput = z.infer<
  typeof ValidateCouponCodeInputSchema
>;

export const ValidateCouponCodeOutputSchema = z.object({
  valid: z.boolean(),
  discount: z.object({
    id: z.string().uuid(),
    title: z.string(),
    code: z.string(),
    type: DiscountTypeSchema,
    value: z.string(),
    discountAmount: z.string(),
    appliesTo: DiscountAppliesToSchema.optional(),
  }),
});
export type ValidateCouponCodeOutput = z.infer<
  typeof ValidateCouponCodeOutputSchema
>;
