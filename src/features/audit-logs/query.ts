import { keepPreviousData } from "@tanstack/react-query";

import { orpc } from "@/orpc/client";

import type { AuditSearch } from "./schema";

/**
 * The one place that turns the audit URL into a procedure input.
 *
 * Unset filters are **omitted**, not sent as empty strings: the contract treats
 * `action: ""` and `action: "all"` as "no filter" anyway, so sending them would
 * only split the cache between two keys that fetch the same rows.
 */

interface AuditInput {
  readonly q?: string;
  readonly action?: string;
  readonly entityType?: string;
  readonly actorId?: string;
  readonly from?: string;
  readonly to?: string;
  readonly page: number;
  readonly pageSize: number;
}

const auditInput = (search: AuditSearch): AuditInput => ({
  ...(search.q === "" ? {} : { q: search.q }),
  ...(search.action === "all" ? {} : { action: search.action }),
  ...(search.entityType === "all" ? {} : { entityType: search.entityType }),
  ...(search.actorId === undefined ? {} : { actorId: search.actorId }),
  ...(search.from === undefined ? {} : { from: search.from }),
  ...(search.to === undefined ? {} : { to: search.to }),
  page: search.page,
  pageSize: search.pageSize,
});

/**
 * `placeholderData: keepPreviousData` keeps the previous page on screen while
 * the next one loads, so paging and filtering do not collapse the table to a
 * skeleton and back (CLS budget, spec §5.1).
 *
 * `retry: false` for the same reason the other lists use it: a 403 does not
 * become a 200 on the third attempt.
 */
export const auditLogsQueryOptions = (search: AuditSearch) => ({
  ...orpc.audit.listAuditLogs.queryOptions({ input: auditInput(search) }),
  retry: false,
  placeholderData: keepPreviousData,
});
