import { z } from "zod";

import { DiscountTypeSchema } from "./discount.ts";

export const CartItemInputSchema = z.object({
  productId: z.string().uuid("Product ID must be a valid UUID"),
  variantId: z.string().uuid("Variant ID must be a valid UUID").optional(),
  title: z.string().min(1, "Item title is required"),
  sku: z.string().optional(),
  price: z.number().min(0, "Price must be non-negative"),
  quantity: z.number().int().min(1, "Quantity must be at least 1"),
});
export type CartItemInput = z.infer<typeof CartItemInputSchema>;

export const EvaluateCartPromotionsInputSchema = z.object({
  items: z.array(CartItemInputSchema).min(1, "Cart cannot be empty"),
  shippingFee: z
    .number()
    .min(0, "Shipping fee must be non-negative")
    .optional(),
  customerId: z.string().uuid().optional().nullable(),
  customerEmail: z.string().email().optional().nullable(),
});
export type EvaluateCartPromotionsInput = z.infer<
  typeof EvaluateCartPromotionsInputSchema
>;

export const LineItemDiscountAllocationSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional(),
  allocatedAmount: z.string(),
});
export type LineItemDiscountAllocation = z.infer<
  typeof LineItemDiscountAllocationSchema
>;

export const EvaluatedPromotionSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  type: DiscountTypeSchema,
  value: z.string(),
  amount: z.string(),
});
export type EvaluatedPromotion = z.infer<typeof EvaluatedPromotionSchema>;

export const EvaluateCartPromotionsOutputSchema = z.object({
  applied: z.boolean(),
  discountAmount: z.string(),
  kind: DiscountTypeSchema.nullable(),
  promotion: EvaluatedPromotionSchema.nullable(),
  allocations: z.array(LineItemDiscountAllocationSchema),
});
export type EvaluateCartPromotionsOutput = z.infer<
  typeof EvaluateCartPromotionsOutputSchema
>;
