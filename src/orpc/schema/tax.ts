import { z } from "zod";

export const TaxRateOutputSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  rate: z.number().min(0).max(1),
  country: z.string().length(2),
  province: z.string().nullable(),
  isCompound: z.boolean(),
  isInclusive: z.boolean(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type TaxRateOutput = z.infer<typeof TaxRateOutputSchema>;

export const CreateTaxRateInputSchema = z.object({
  name: z.string().trim().min(1, "Tax rate name is required").max(100),
  rate: z
    .number()
    .min(0, "Rate must be non-negative")
    .max(1, "Rate cannot exceed 100%"),
  country: z.string().trim().length(2).default("VN"),
  province: z.string().trim().nullable().optional(),
  isCompound: z.boolean().default(false),
  isInclusive: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
export type CreateTaxRateInput = z.infer<typeof CreateTaxRateInputSchema>;

export const UpdateTaxRateInputSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100).optional(),
  rate: z.number().min(0).max(1).optional(),
  country: z.string().trim().length(2).optional(),
  province: z.string().trim().nullable().optional(),
  isCompound: z.boolean().optional(),
  isInclusive: z.boolean().optional(),
  isActive: z.boolean().optional(),
});
export type UpdateTaxRateInput = z.infer<typeof UpdateTaxRateInputSchema>;

export const CalculateTaxInputSchema = z.object({
  country: z.string().length(2).default("VN"),
  province: z.string().optional(),
  taxableAmount: z.number().min(0),
});
export type CalculateTaxInput = z.infer<typeof CalculateTaxInputSchema>;

export const CalculateTaxOutputSchema = z.object({
  totalTax: z.number(),
  appliedRates: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      rate: z.number(),
      amount: z.number(),
      isInclusive: z.boolean(),
    }),
  ),
});
export type CalculateTaxOutput = z.infer<typeof CalculateTaxOutputSchema>;
