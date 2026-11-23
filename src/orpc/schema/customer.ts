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

/**
 * Trimmed at the edge (TASK-15.14): the stored value must never carry padding,
 * and a required field has to reject whitespace — `.min(1)` alone counts
 * `"   "` as a value of length 3, which is how a blank street line used to be
 * accepted.
 */
export const CreateCustomerAddressInputSchema = z.object({
  firstName: z.string().trim().max(100).optional().nullable(),
  lastName: z.string().trim().max(100).optional().nullable(),
  company: z.string().trim().max(255).optional().nullable(),
  addressLine1: z.string().trim().min(1, "Address line 1 is required").max(255),
  addressLine2: z.string().trim().max(255).optional().nullable(),
  city: z.string().trim().min(1, "City is required").max(100),
  province: z.string().trim().max(100).optional().nullable(),
  country: z.string().trim().max(2).default("VN"),
  postalCode: z.string().trim().max(20).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  isDefault: z.boolean().default(true),
});
export type CreateCustomerAddressInput = z.infer<
  typeof CreateCustomerAddressInputSchema
>;

/**
 * A customer record is only useful if somebody can be found or reached again,
 * so creating one needs at least one identifier. TASK-15.9: `createCustomer({})`
 * used to return 200 and insert an all-null row, because every field was
 * optional with no cross-field rule (only `max()`), and a whitespace-only name
 * slipped through the same way.
 *
 * The rule is "at least one", not "all": a phone-only walk-in customer and an
 * email-only online customer are both legitimate records.
 */
export const CUSTOMER_IDENTIFIER_FIELDS = [
  "firstName",
  "lastName",
  "email",
  "phone",
] as const;

export type CustomerIdentifierField =
  (typeof CUSTOMER_IDENTIFIER_FIELDS)[number];

/**
 * One wording for one rule: the create path reports it as a Zod issue, the
 * update path as a `BAD_REQUEST` (it can only decide after reading the stored
 * row), and both must say the same thing (TASK-15.14).
 */
export const CUSTOMER_IDENTIFIER_REQUIRED_MESSAGE =
  "At least one of firstName, lastName, email or phone is required";

export const hasCustomerIdentifier = (
  input: Partial<Record<CustomerIdentifierField, string | null | undefined>>,
): boolean =>
  CUSTOMER_IDENTIFIER_FIELDS.some(
    (field) => (input[field] ?? "").trim() !== "",
  );

export const CreateCustomerInputSchema = z
  .object({
    // Trimmed at the edge so "at least one identifier" means non-blank and the
    // stored value never carries padding — the handler can then map "" to null.
    firstName: z.string().trim().max(100).optional().nullable(),
    lastName: z.string().trim().max(100).optional().nullable(),
    email: z
      .string()
      .trim()
      .email("Invalid email format")
      .optional()
      .nullable(),
    phone: z.string().trim().max(30).optional().nullable(),
    tags: ProductTagsSchema.optional(),
    note: z.string().max(2000).optional().nullable(),
    address: CreateCustomerAddressInputSchema.optional().nullable(),
  })
  .superRefine((value, ctx) => {
    if (hasCustomerIdentifier(value)) return;
    ctx.addIssue({
      code: "custom",
      // Attributed to the first identifier so a form has a field to render the
      // message on; the text still names all four so an API caller sees the rule.
      path: ["firstName"],
      input: value.firstName ?? null,
      message: CUSTOMER_IDENTIFIER_REQUIRED_MESSAGE,
    });
  });
export type CreateCustomerInput = z.infer<typeof CreateCustomerInputSchema>;

/**
 * Trimmed like the create schema (TASK-15.14). The "at least one identifier"
 * rule is **not** here: whether clearing a name is legal depends on the stored
 * row (an email on file keeps the customer reachable), so `updateCustomer`
 * decides it after loading the record.
 */
export const UpdateCustomerInputSchema = z.object({
  id: z.string().uuid(),
  firstName: z.string().trim().max(100).optional().nullable(),
  lastName: z.string().trim().max(100).optional().nullable(),
  email: z.string().trim().email("Invalid email format").optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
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
