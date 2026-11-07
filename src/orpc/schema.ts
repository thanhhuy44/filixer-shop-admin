import { z } from "zod";

import { MODULE_IDS, STAFF_ROLES } from "@/orpc/rbac.ts";

export const TodoSchema = z.object({
  id: z.number().int().min(1),
  name: z.string(),
});

export const StaffRoleSchema = z.enum(STAFF_ROLES);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const StaffModuleSchema = z.enum(MODULE_IDS);
export type StaffModule = z.infer<typeof StaffModuleSchema>;

export const StaffMeOutputSchema = z.object({
  user: z.object({
    id: z.string(),
    email: z.string().email(),
    name: z.string(),
    image: z.string().nullable().optional(),
  }),
  staff: z.object({
    id: z.string().uuid(),
    storeId: z.string().uuid(),
    role: StaffRoleSchema,
    status: z.enum(["active", "invited", "suspended"]),
  }),
  store: z.object({
    id: z.string().uuid(),
    name: z.string(),
    currency: z.string().length(3),
    locale: z.string(),
    timezone: z.string(),
  }),
  permissions: z.array(z.string()),
  accessibleModules: z.array(StaffModuleSchema),
});
export type StaffMeOutput = z.infer<typeof StaffMeOutputSchema>;

export * from "./schema/product.ts";
export * from "./schema/collection.ts";
export * from "./schema/order.ts";
export * from "./schema/shipping.ts";
export * from "./schema/tax.ts";
export * from "./schema/payment.ts";
export * from "./schema/campaign.ts";
export * from "./schema/dashboard.ts";
export * from "./schema/audit.ts";
