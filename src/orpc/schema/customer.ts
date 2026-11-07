import { z } from "zod";

import { ProductTagsSchema } from "./product.ts";

export const CustomerAddressSchema = z.object({
  id: z.string().uuid(),
  customerId: z.string().uuid(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  company: z.string().nullable(),
  addressLine1: z.string(),
  addressLine2: z.string().nullable(),
  city: z.string(),
  province: z.string().nullable(),
  country: z.string(),
  postalCode: z.string().nullable(),
  phone: z.string().nullable(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CustomerAddressItem = z.infer<typeof CustomerAddressSchema>;

export const CustomerNoteItemSchema = z.object({
  id: z.string().uuid(),
  customerId: z.string().uuid(),
  staffId: z.string().uuid().nullable(),
  staffName: z.string().nullable(),
  body: z.string(),
  createdAt: z.string(),
});
export type CustomerNoteItem = z.infer<typeof CustomerNoteItemSchema>;

export const CustomerItemSchema = z.object({
  id: z.string().uuid(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  tags: z.array(z.string()),
  totalOrders: z.number().int(), // = 0 in MVP (orders start in Phase 7)
  totalSpent: z.string(), // = "0.00" in MVP (orders start in Phase 7)
  defaultAddress: CustomerAddressSchema.nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CustomerItem = z.infer<typeof CustomerItemSchema>;

export const ListCustomersInputSchema = z.object({
  q: z.string().optional(),
  tag: z.string().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(50),
});
export type ListCustomersInput = z.infer<typeof ListCustomersInputSchema>;

export const ListCustomersOutputSchema = z.object({
  items: z.array(CustomerItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  totalPages: z.number().int(),
});
export type ListCustomersOutput = z.infer<typeof ListCustomersOutputSchema>;

export const GetCustomerDetailInputSchema = z.object({
  id: z.string().uuid(),
});
export type GetCustomerDetailInput = z.infer<
  typeof GetCustomerDetailInputSchema
>;

export const CustomerDetailSchema = CustomerItemSchema.extend({
  addresses: z.array(CustomerAddressSchema),
  notes: z.array(CustomerNoteItemSchema),
});
export type CustomerDetail = z.infer<typeof CustomerDetailSchema>;

export const CreateCustomerAddressInputSchema = z.object({
  firstName: z.string().max(100).optional().nullable(),
  lastName: z.string().max(100).optional().nullable(),
  company: z.string().max(255).optional().nullable(),
  addressLine1: z.string().min(1, "Address line 1 is required").max(255),
  addressLine2: z.string().max(255).optional().nullable(),
  city: z.string().min(1, "City is required").max(100),
  province: z.string().max(100).optional().nullable(),
  country: z.string().max(2).default("VN"),
  postalCode: z.string().max(20).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  isDefault: z.boolean().default(true),
});
export type CreateCustomerAddressInput = z.infer<
  typeof CreateCustomerAddressInputSchema
>;

export const CreateCustomerInputSchema = z.object({
  firstName: z.string().max(100).optional().nullable(),
  lastName: z.string().max(100).optional().nullable(),
  email: z.string().email("Invalid email format").optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  tags: ProductTagsSchema.optional(),
  note: z.string().max(2000).optional().nullable(),
  address: CreateCustomerAddressInputSchema.optional().nullable(),
});
export type CreateCustomerInput = z.infer<typeof CreateCustomerInputSchema>;

export const UpdateCustomerInputSchema = z.object({
  id: z.string().uuid(),
  firstName: z.string().max(100).optional().nullable(),
  lastName: z.string().max(100).optional().nullable(),
  email: z.string().email("Invalid email format").optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  tags: ProductTagsSchema.optional(),
});
export type UpdateCustomerInput = z.infer<typeof UpdateCustomerInputSchema>;

export const AddCustomerAddressInputSchema =
  CreateCustomerAddressInputSchema.extend({
    customerId: z.string().uuid(),
  });
export type AddCustomerAddressInput = z.infer<
  typeof AddCustomerAddressInputSchema
>;

export const AddCustomerNoteInputSchema = z.object({
  customerId: z.string().uuid(),
  body: z.string().min(1, "Note body is required").max(2000),
});
export type AddCustomerNoteInput = z.infer<typeof AddCustomerNoteInputSchema>;
