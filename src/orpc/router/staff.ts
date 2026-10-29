import { staffProcedure } from "@/orpc/procedure.ts";
import { StaffMeOutputSchema } from "@/orpc/schema.ts";

export const me = staffProcedure
  .output(StaffMeOutputSchema)
  .handler(async ({ context }) => {
    return {
      user: {
        id: context.user.id,
        email: context.user.email,
        name: context.user.name,
        image: context.user.image ?? null,
      },
      staff: {
        id: context.staff.id,
        storeId: context.staff.storeId,
        role: context.staff.role,
        status: context.staff.status,
      },
      store: {
        id: context.store.id,
        name: context.store.name,
        currency: context.store.currency,
        locale: context.store.locale,
        timezone: context.store.timezone,
      },
      permissions: [...context.permissions],
      accessibleModules: [...context.accessibleModules],
    };
  });

export const staffRouter = {
  me,
};
