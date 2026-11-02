import { z } from "zod";

export const PaymentProviderSchema = z.enum(["cod", "bank_transfer", "vnpay"]);
export type PaymentProvider = z.infer<typeof PaymentProviderSchema>;

export const PaymentMethodOutputSchema = z.object({
  id: z.string().uuid(),
  provider: PaymentProviderSchema,
  title: z.string(),
  description: z.string().nullable(),
  isEnabled: z.boolean(),
  settingsJson: z.record(z.string(), z.unknown()),
  updatedAt: z.string(),
});
export type PaymentMethodOutput = z.infer<typeof PaymentMethodOutputSchema>;

export const UpdatePaymentMethodInputSchema = z.object({
  provider: PaymentProviderSchema,
  title: z.string().trim().min(1).optional(),
  description: z.string().trim().nullable().optional(),
  isEnabled: z.boolean().optional(),
  settingsJson: z.record(z.string(), z.unknown()).optional(),
});
export type UpdatePaymentMethodInput = z.infer<
  typeof UpdatePaymentMethodInputSchema
>;
