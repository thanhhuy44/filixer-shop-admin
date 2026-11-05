import { and, eq, ilike, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { db } from "@/db/index.ts";
import { auditLogs } from "@/db/schema.ts";
import { buildAuditDateBounds } from "@/orpc/date-window.ts";
import { requireModule } from "@/orpc/procedure.ts";
import {
  listAuditLogsInputSchema,
  listAuditLogsOutputSchema,
} from "@/orpc/schema/audit.ts";

/**
 * auditLogs.list / audit.listAuditLogs: Read-only query for system audit logs.
 * Protected by requireModule("audit_logs"): Accessible only by Owner & Manager.
 * Rejects Fulfillment & Marketing with 403 FORBIDDEN.
 */
export const listAuditLogs = requireModule("audit_logs")
  .input(listAuditLogsInputSchema)
  .output(listAuditLogsOutputSchema)
  .handler(async ({ input, context }) => {
    const timezone = context.store.timezone;
    const conditions: SQL[] = [];

    if (input.action && input.action !== "all") {
      conditions.push(eq(auditLogs.action, input.action));
    }

    if (input.entityType && input.entityType !== "all") {
      conditions.push(eq(auditLogs.entityType, input.entityType));
    }

    if (input.actorId) {
      conditions.push(eq(auditLogs.staffId, input.actorId));
    }

    if (input.from || input.to) {
      const dateBounds = buildAuditDateBounds(
        auditLogs.occurredAt,
        timezone,
        input.from,
        input.to,
      );
      if (dateBounds) {
        conditions.push(dateBounds);
      }
    }

    if (input.q) {
      const q = input.q.trim();
      const searchPattern = `%${q}%`;
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          q,
        );

      if (isUuid) {
        const uuidFilter = or(
          ilike(auditLogs.actorName, searchPattern),
          ilike(auditLogs.actorEmail, searchPattern),
          ilike(auditLogs.ip, searchPattern),
          ilike(auditLogs.action, searchPattern),
          ilike(auditLogs.entityType, searchPattern),
          eq(auditLogs.entityId, q),
          eq(auditLogs.staffId, q),
        );
        if (uuidFilter) conditions.push(uuidFilter);
      } else {
        const textFilter = or(
          ilike(auditLogs.actorName, searchPattern),
          ilike(auditLogs.actorEmail, searchPattern),
          ilike(auditLogs.ip, searchPattern),
          ilike(auditLogs.action, searchPattern),
          ilike(auditLogs.entityType, searchPattern),
        );
        if (textFilter) conditions.push(textFilter);
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Count total matching records
    const totalRes = await db
      .select({
        count: sql<number>`COUNT(*)::int`.as("count"),
      })
      .from(auditLogs)
      .where(whereClause);
    const total = totalRes[0]?.count ?? 0;

    // Fetch paginated records ordered by occurred_at DESC (NULLS LAST aligns with audit_logs_occurred_at_idx)
    const offset = (input.page - 1) * input.pageSize;
    const rows = await db
      .select()
      .from(auditLogs)
      .where(whereClause)
      .orderBy(sql`${auditLogs.occurredAt} desc nulls last`)
      .limit(input.pageSize)
      .offset(offset);

    const items = rows.map((r) => ({
      id: r.id,
      occurredAt: r.occurredAt.toISOString(),
      staffId: r.staffId,
      actorName: r.actorName,
      actorEmail: r.actorEmail,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      oldValues: (r.oldValues as Record<string, unknown> | null) ?? null,
      newValues: (r.newValues as Record<string, unknown> | null) ?? null,
      ip: r.ip,
      userAgent: r.userAgent,
    }));

    return {
      items,
      total,
      page: input.page,
      pageSize: input.pageSize,
      totalPages: Math.ceil(total / input.pageSize),
    };
  });

export const auditRouter = {
  listAuditLogs,
  list: listAuditLogs,
};

export const auditLogsRouter = {
  list: listAuditLogs,
  listAuditLogs,
};
