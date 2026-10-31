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
 * Pure helper function to compute discount status deterministically.
 * Shared between server procedures and client UI badges.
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

  const start = new Date(discount.startDate);
  if (now.getTime() < start.getTime()) {
    return "scheduled";
  }

  if (discount.endDate) {
    const end = new Date(discount.endDate);
    if (now.getTime() > end.getTime()) {
      return "expired";
    }
  }

  return "active";
};

export const DiscountItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  code: z.string(),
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

export const CreateDiscountInputSchema = z
  .object({
    title: z.string().min(1, "Title is required").max(255),
    code: z
      .string()
      .min(3, "Code must be at least 3 characters")
      .max(50, "Code cannot exceed 50 characters")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "Code must contain only alphanumeric characters, underscores, or hyphens",
      ),
    type: DiscountTypeSchema,
    value: z.number().min(0, "Discount value must be non-negative").default(0),
    appliesTo: DiscountAppliesToSchema.default("all_products"),
    targetIds: z.array(z.string()).default([]),
    minRequirementType: DiscountMinRequirementSchema.default("none"),
    minRequirementValue: z.number().min(0).optional().default(0),
    usageLimitTotal: z.number().int().positive().optional().nullable(),
    usageLimitPerCustomer: z.number().int().positive().optional().nullable(),
    isActive: z.boolean().default(true),
    startDate: z.string(),
    endDate: z.string().optional().nullable(),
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
        return new Date(data.endDate) > new Date(data.startDate);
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
    code: z
      .string()
      .min(3, "Code must be at least 3 characters")
      .max(50, "Code cannot exceed 50 characters")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "Code must contain only alphanumeric characters, underscores, or hyphens",
      )
      .optional(),
    type: DiscountTypeSchema.optional(),
    value: z.number().min(0).optional(),
    appliesTo: DiscountAppliesToSchema.optional(),
    targetIds: z.array(z.string()).optional(),
    minRequirementType: DiscountMinRequirementSchema.optional(),
    minRequirementValue: z.number().min(0).optional().nullable(),
    usageLimitTotal: z.number().int().positive().optional().nullable(),
    usageLimitPerCustomer: z.number().int().positive().optional().nullable(),
    isActive: z.boolean().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional().nullable(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return new Date(data.endDate) > new Date(data.startDate);
      }
      return true;
    },
    {
      message: "End date must be after start date",
      path: ["endDate"],
    },
  );
export type UpdateDiscountInput = z.infer<typeof UpdateDiscountInputSchema>;

export const ValidateCouponCodeInputSchema = z.object({
  code: z.string().min(1, "Coupon code is required"),
  cartSubtotal: z.number().min(0, "Subtotal must be non-negative"),
  cartQuantity: z.number().int().min(0).default(1),
  customerId: z.string().uuid().optional().nullable(),
  customerEmail: z.string().email().optional().nullable(),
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
  }),
});
export type ValidateCouponCodeOutput = z.infer<
  typeof ValidateCouponCodeOutputSchema
>;
