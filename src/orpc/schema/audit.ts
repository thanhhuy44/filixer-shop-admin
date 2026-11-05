import { z } from "zod";

export const listAuditLogsInputSchema = z
  .object({
    q: z.string().trim().optional(),
    action: z.string().trim().optional(),
    entityType: z.string().trim().optional(),
    actorId: z.string().uuid().optional(),
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (expected YYYY-MM-DD)")
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (expected YYYY-MM-DD)")
      .optional(),
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(100).default(50),
  })
  .superRefine((data, ctx) => {
    if (data.from && data.to) {
      if (data.from > data.to) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "from date must be less than or equal to to date",
          params: { code: "date_range_invalid" },
        });
        return;
      }
      const fromDate = new Date(`${data.from}T00:00:00Z`);
      const toDate = new Date(`${data.to}T00:00:00Z`);
      const diffDays = Math.round(
        (toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (diffDays > 366) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Date range cannot exceed 366 days",
          params: { code: "date_range_too_wide" },
        });
      }
    }
  });

export type ListAuditLogsInput = z.infer<typeof listAuditLogsInputSchema>;

export const auditLogItemSchema = z.object({
  id: z.string().uuid(),
  occurredAt: z.string(),
  staffId: z.string().uuid().nullable().optional(),
  actorName: z.string(),
  actorEmail: z.string().nullable().optional(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().uuid().nullable().optional(),
  oldValues: z.record(z.string(), z.unknown()).nullable().optional(),
  newValues: z.record(z.string(), z.unknown()).nullable().optional(),
  ip: z.string().nullable().optional(),
  userAgent: z.string().nullable().optional(),
});
export type AuditLogItem = z.infer<typeof auditLogItemSchema>;

export const listAuditLogsOutputSchema = z.object({
  items: z.array(auditLogItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  totalPages: z.number().int().min(0),
});
export type ListAuditLogsOutput = z.infer<typeof listAuditLogsOutputSchema>;
