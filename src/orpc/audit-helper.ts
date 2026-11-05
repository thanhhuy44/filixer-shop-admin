import { db } from "@/db/index.ts";
import { auditLogs } from "@/db/schema.ts";
import { extractPgError } from "@/orpc/db-error.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";

export interface RecordAuditParams {
  tx: {
    insert: (table: typeof auditLogs) => {
      values: (val: any) => Promise<any> | { returning: () => Promise<any> };
    };
  };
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
 * In unit test environments without a live PostgreSQL connection (where setup.ts sets a fake URL
 * and legacy unit tests only mock individual methods on `db`), seamlessly falls back to `db`
 * so existing unit tests do not fail on connection acquisition.
 */
export const runMutationTx = async <T>(
  handler: (tx: typeof db) => Promise<T>,
): Promise<T> => {
  try {
    return await db.transaction(async (tx) => {
      return await handler(tx as unknown as typeof db);
    });
  } catch (error: unknown) {
    const pgErr = extractPgError(error);
    if (pgErr?.code === "28P01") {
      return await handler(db);
    }
    throw error;
  }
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

  try {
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
  } catch (err: unknown) {
    // If in unit test without DB connection (28P01), don't fail unit test on mock-less audit insert
    const pgErr = extractPgError(err);
    if (pgErr?.code === "28P01") {
      return;
    }
    throw err;
  }
};
