import { z } from "zod";

export const ShippingRateTypeSchema = z.enum([
  "flat",
  "price_based",
  "weight_based",
]);
export type ShippingRateType = z.infer<typeof ShippingRateTypeSchema>;

export const CreateShippingZoneInputSchema = z.object({
  name: z.string().trim().min(1, "Zone name is required").max(100),
  countries: z
    .array(
      z
        .string()
        .trim()
        .length(2, "Country code must be 2 characters (ISO-3166 alpha-2)"),
    )
    .min(1, "At least one country is required"),
});
export type CreateShippingZoneInput = z.infer<
  typeof CreateShippingZoneInputSchema
>;

export const UpdateShippingZoneInputSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100).optional(),
  countries: z
    .array(
      z
        .string()
        .trim()
        .length(2, "Country code must be 2 characters (ISO-3166 alpha-2)"),
    )
    .min(1)
    .optional(),
});
export type UpdateShippingZoneInput = z.infer<
  typeof UpdateShippingZoneInputSchema
>;

export const ShippingZoneOutputSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  countries: z.array(z.string()),
  ratesCount: z.number().int().default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ShippingZoneOutput = z.infer<typeof ShippingZoneOutputSchema>;

export const CreateShippingRateInputSchema = z
  .object({
    zoneId: z.string().uuid(),
    name: z.string().trim().min(1, "Rate name is required").max(100),
    type: ShippingRateTypeSchema,
    price: z.number().min(0, "Shipping fee must be non-negative"),
    minValue: z.number().min(0).nullable().optional(),
    maxValue: z.number().min(0).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.type === "flat") {
        return data.minValue == null && data.maxValue == null;
      }
      if (data.minValue != null && data.maxValue != null) {
        return data.maxValue >= data.minValue;
      }
      return true;
    },
    {
      message:
        "Flat rates cannot have thresholds; tiered rates require maxValue >= minValue",
      path: ["maxValue"],
    },
  );
export type CreateShippingRateInput = z.infer<
  typeof CreateShippingRateInputSchema
>;

export const UpdateShippingRateInputSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().trim().min(1).max(100).optional(),
    type: ShippingRateTypeSchema.optional(),
    price: z.number().min(0).optional(),
    minValue: z.number().min(0).nullable().optional(),
    maxValue: z.number().min(0).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.type === "flat") {
        return data.minValue == null && data.maxValue == null;
      }
      if (data.minValue != null && data.maxValue != null) {
        return data.maxValue >= data.minValue;
      }
      return true;
    },
    {
      message:
        "Flat rates cannot have thresholds; tiered rates require maxValue >= minValue",
      path: ["maxValue"],
    },
  );
export type UpdateShippingRateInput = z.infer<
  typeof UpdateShippingRateInputSchema
>;

export const ShippingRateOutputSchema = z.object({
  id: z.string().uuid(),
  zoneId: z.string().uuid(),
  name: z.string(),
  type: ShippingRateTypeSchema,
  price: z.number(),
  minValue: z.number().nullable(),
  maxValue: z.number().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ShippingRateOutput = z.infer<typeof ShippingRateOutputSchema>;

export const CalculateShippingFeeInputSchema = z.object({
  country: z.string().length(2).default("VN"),
  subtotal: z.number().min(0),
  weightKg: z.number().min(0).optional(),
});
export type CalculateShippingFeeInput = z.infer<
  typeof CalculateShippingFeeInputSchema
>;

export const CalculateShippingFeeOutputSchema = z.object({
  rateId: z.string().uuid(),
  fee: z.number(),
  rates: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      type: ShippingRateTypeSchema,
      price: z.number(),
    }),
  ),
});
export type CalculateShippingFeeOutput = z.infer<
  typeof CalculateShippingFeeOutputSchema
>;
