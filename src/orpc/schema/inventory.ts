import { z } from "zod";

import { INVENTORY_REASONS } from "@/db/schema.ts";

export const InventoryReasonSchema = z.enum(INVENTORY_REASONS);
export type InventoryReason = z.infer<typeof InventoryReasonSchema>;

export const LocationSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  addressLine1: z.string().nullable().optional(),
  addressLine2: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  country: z.string(),
  isActive: z.boolean(),
  isFulfillmentOrigin: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Location = z.infer<typeof LocationSchema>;

export const ListLocationsOutputSchema = z.array(LocationSchema);

export const CreateLocationInputSchema = z.object({
  name: z.string().min(1, "Location name is required").max(255),
  addressLine1: z.string().optional().nullable(),
  addressLine2: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  country: z.string().default("VN"),
  isFulfillmentOrigin: z.boolean().default(true),
});
export type CreateLocationInput = z.infer<typeof CreateLocationInputSchema>;

export const LOW_STOCK_THRESHOLD = 5;

export const ListInventoryLevelsInputSchema = z.object({
  productId: z.string().uuid().optional(),
  locationId: z.string().uuid().optional(),
  q: z.string().optional(),
  stockStatus: z.enum(["all", "low", "out", "in"]).default("all"),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(50),
});
export type ListInventoryLevelsInput = z.infer<
  typeof ListInventoryLevelsInputSchema
>;

export const InventoryLevelItemSchema = z.object({
  id: z.string().uuid(),
  variantId: z.string().uuid(),
  locationId: z.string().uuid(),
  productId: z.string().uuid(),
  productTitle: z.string(),
  imageUrl: z.string().nullable().optional(),
  variantLabel: z.string().nullable().optional(),
  sku: z.string(),
  barcode: z.string().nullable().optional(),
  quantity: z.number().int(),
  committed: z.number().int(),
  available: z.number().int(),
  updatedAt: z.string(),
});
export type InventoryLevelItem = z.infer<typeof InventoryLevelItemSchema>;

export const ListInventoryLevelsOutputSchema = z.object({
  items: z.array(InventoryLevelItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  totalPages: z.number().int(),
});
export type ListInventoryLevelsOutput = z.infer<
  typeof ListInventoryLevelsOutputSchema
>;

export const AdjustLevelInputSchema = z.object({
  variantId: z.string().uuid(),
  locationId: z.string().uuid(),
  delta: z
    .number()
    .int()
    .refine((val) => val !== 0, "Delta cannot be 0"),
  reason: InventoryReasonSchema,
  note: z.string().max(500).optional(),
});
export type AdjustLevelInput = z.infer<typeof AdjustLevelInputSchema>;

export const AdjustLevelOutputSchema = z.object({
  quantity: z.number().int(),
  adjustmentId: z.string().uuid(),
});
export type AdjustLevelOutput = z.infer<typeof AdjustLevelOutputSchema>;

export const TransferStockInputSchema = z
  .object({
    variantId: z.string().uuid(),
    fromLocationId: z.string().uuid(),
    toLocationId: z.string().uuid(),
    quantity: z
      .number()
      .int()
      .positive("Transfer quantity must be greater than 0"),
    note: z.string().max(500).optional(),
  })
  .refine((data) => data.fromLocationId !== data.toLocationId, {
    message: "Source and destination locations must be different",
    path: ["toLocationId"],
  });
export type TransferStockInput = z.infer<typeof TransferStockInputSchema>;

export const TransferStockOutputSchema = z.object({
  from: z.object({
    locationId: z.string().uuid(),
    quantity: z.number().int(),
  }),
  to: z.object({
    locationId: z.string().uuid(),
    quantity: z.number().int(),
  }),
  referenceId: z.string().uuid(),
});
export type TransferStockOutput = z.infer<typeof TransferStockOutputSchema>;

export const ListAdjustmentsInputSchema = z.object({
  variantId: z.string().uuid().optional(),
  locationId: z.string().uuid().optional(),
  referenceId: z.string().uuid().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(50),
});
export type ListAdjustmentsInput = z.infer<typeof ListAdjustmentsInputSchema>;

export const InventoryAdjustmentItemSchema = z.object({
  id: z.string().uuid(),
  variantId: z.string().uuid(),
  locationId: z.string().uuid(),
  staffId: z.string().uuid().nullable().optional(),
  delta: z.number().int(),
  reason: InventoryReasonSchema,
  note: z.string().nullable().optional(),
  referenceId: z.string().uuid().nullable().optional(),
  previousQuantity: z.number().int(),
  newQuantity: z.number().int(),
  createdAt: z.string(),
});
export type InventoryAdjustmentItem = z.infer<
  typeof InventoryAdjustmentItemSchema
>;

export const ListAdjustmentsOutputSchema = z.object({
  items: z.array(InventoryAdjustmentItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  totalPages: z.number().int(),
});
export type ListAdjustmentsOutput = z.infer<typeof ListAdjustmentsOutputSchema>;
