import { db } from "@/db/index.ts";
import { auditLogs } from "@/db/schema.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";

export type AuditTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];
export type AuditTx = typeof db | AuditTransaction;

export interface RecordAuditParams {
  tx: AuditTx;
  context: {
    user?: AuthenticatedUser;
    staff?: { id: string };
    headers?: Headers;
  };
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
}

/**
 * Executes a mutation handler within a database transaction.
 */
export const runMutationTx = async <T>(
  handler: (tx: AuditTx) => Promise<T>,
): Promise<T> => {
  return await db.transaction(async (tx) => {
    return await handler(tx);
  });
};

/**
 * Computes the shallow delta between two objects, retaining only keys whose values changed.
 */
export const computeDiff = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): {
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
} => {
  const oldDiff: Record<string, unknown> = {};
  const newDiff: Record<string, unknown> = {};

  const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of allKeys) {
    const valBefore = before[key];
    const valAfter = after[key];
    if (JSON.stringify(valBefore) !== JSON.stringify(valAfter)) {
      if (valBefore !== undefined) oldDiff[key] = valBefore;
      if (valAfter !== undefined) newDiff[key] = valAfter;
    }
  }

  return {
    oldValues: Object.keys(oldDiff).length > 0 ? oldDiff : null,
    newValues: Object.keys(newDiff).length > 0 ? newDiff : null,
  };
};

/**
 * Inserts an immutable audit log record using the provided transaction client.
 * MANDATORY: Must be passed `tx` (not `db`) to enforce atomic transaction rollback.
 */
export const recordAuditLog = async ({
  tx,
  context,
  action,
  entityType,
  entityId,
  oldValues,
  newValues,
}: RecordAuditParams): Promise<void> => {
  const staffId = context.staff?.id ?? null;
  const actorName = context.user?.name || "System Staff";
  const actorEmail = context.user?.email || null;
  const ip =
    context.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    context.headers?.get("x-real-ip") ||
    null;
  const userAgent = context.headers?.get("user-agent") || null;

  await tx.insert(auditLogs).values({
    staffId,
    actorName,
    actorEmail,
    action,
    entityType,
    entityId: entityId ?? null,
    oldValues: oldValues ?? null,
    newValues: newValues ?? null,
    ip,
    userAgent,
  });
};
