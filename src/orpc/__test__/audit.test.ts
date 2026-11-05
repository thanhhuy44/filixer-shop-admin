import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  auditLogsRouter,
  auditRouter,
  listAuditLogs,
} from "@/orpc/router/audit.ts";
import {
  listAuditLogsInputSchema,
  listAuditLogsOutputSchema,
} from "@/orpc/schema/audit.ts";

const mockUser: AuthenticatedUser = {
  id: "00000000-0000-4000-a000-000000000001",
  email: "owner@filixer.uk",
  name: "Alex Store Owner",
};

const mockStore = {
  id: "10000000-0000-4000-a000-000000000001",
  name: "Filixer Store",
  currency: "VND",
  locale: "vi-VN",
  timezone: "Asia/Ho_Chi_Minh",
  contactEmail: "admin@filixer.uk",
  weightUnit: "kg",
  dimensionUnit: "cm",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

const createMockStaff = (
  role: StaffRole,
  status: "active" | "suspended" = "active",
) => ({
  id: "20000000-0000-4000-a000-000000000001",
  userId: mockUser.id,
  storeId: mockStore.id,
  role,
  status,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
});

describe("Audit Logs Schema Validation (TASK-10.1b)", () => {
  it("validates ListAuditLogsInputSchema defaults", () => {
    const parsed = listAuditLogsInputSchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(50);
    expect(parsed.q).toBeUndefined();
    expect(parsed.action).toBeUndefined();
    expect(parsed.entityType).toBeUndefined();
    expect(parsed.actorId).toBeUndefined();
  });

  it("rejects date range where from > to", () => {
    expect(() =>
      listAuditLogsInputSchema.parse({
        from: "2026-11-10",
        to: "2026-11-01",
      }),
    ).toThrow();
  });

  it("rejects date range exceeding 366 days", () => {
    expect(() =>
      listAuditLogsInputSchema.parse({
        from: "2025-01-01",
        to: "2026-02-01",
      }),
    ).toThrow();
  });

  it("validates ListAuditLogsOutputSchema structure", () => {
    const sample = {
      items: [
        {
          id: "30000000-0000-4000-a000-000000000001",
          occurredAt: new Date().toISOString(),
          staffId: "20000000-0000-4000-a000-000000000001",
          actorName: "Alex Store Owner",
          actorEmail: "owner@filixer.uk",
          action: "product.update_price",
          entityType: "product",
          entityId: "40000000-0000-4000-a000-000000000001",
          oldValues: { price: 200000 },
          newValues: { price: 250000 },
          ip: "127.0.0.1",
          userAgent: "Mozilla/5.0",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 50,
      totalPages: 1,
    };

    const parsed = listAuditLogsOutputSchema.parse(sample);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].action).toBe("product.update_price");
  });
});

describe("Audit Logs Procedure RBAC & Aliases (TASK-10.1b)", () => {
  it("router exports both audit.listAuditLogs and auditLogs.list aliases", () => {
    expect(auditRouter.listAuditLogs).toBe(listAuditLogs);
    expect(auditRouter.list).toBe(listAuditLogs);
    expect(auditLogsRouter.list).toBe(listAuditLogs);
    expect(auditLogsRouter.listAuditLogs).toBe(listAuditLogs);
  });

  it("strictly throws 403 FORBIDDEN for fulfillment and marketing roles", async () => {
    const fulfillmentClient = createProcedureClient(listAuditLogs, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    await expect(fulfillmentClient({})).rejects.toMatchObject({
      code: "FORBIDDEN",
      message:
        "Role 'fulfillment' is not authorized to access module 'audit_logs'",
    });

    const marketingClient = createProcedureClient(listAuditLogs, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    await expect(marketingClient({})).rejects.toMatchObject({
      code: "FORBIDDEN",
      message:
        "Role 'marketing' is not authorized to access module 'audit_logs'",
    });
  });

  it("throws 403 FORBIDDEN for suspended staff account", async () => {
    const suspendedClient = createProcedureClient(listAuditLogs, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner", "suspended"),
        store: mockStore,
      }),
    });

    await expect(suspendedClient({})).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Staff account is suspended",
    });
  });

  it("throws 401 UNAUTHORIZED when no user session is present", async () => {
    const unauthedClient = createProcedureClient(listAuditLogs, {
      context: () => ({}),
    });

    await expect(unauthedClient({})).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("permits owner and manager and queries DB with proper pagination and filters", async () => {
    let selectCalls = 0;
    const createQueryMock = (resolveValue: any) => {
      const builder: any = {
        from: vi.fn(() => builder),
        where: vi.fn(() => builder),
        orderBy: vi.fn(() => builder),
        limit: vi.fn(() => builder),
        offset: vi.fn(() => builder),
        then: (onfulfilled: any, onrejected: any) =>
          Promise.resolve(resolveValue).then(onfulfilled, onrejected),
      };
      return builder;
    };

    const mockRow = {
      id: "30000000-0000-4000-a000-000000000001",
      occurredAt: new Date("2026-11-05T08:00:00Z"),
      staffId: "20000000-0000-4000-a000-000000000001",
      actorName: "Alex Store Owner",
      actorEmail: "owner@filixer.uk",
      action: "order.refund",
      entityType: "order",
      entityId: "40000000-0000-4000-a000-000000000002",
      oldValues: { amount: 0 },
      newValues: { amount: 150000 },
      ip: "10.0.0.1",
      userAgent: "Chrome",
    };

    const selectMock = vi.spyOn(db, "select").mockImplementation((() => {
      selectCalls++;
      if (selectCalls % 2 === 1) {
        // total count query
        return createQueryMock([{ count: 1 }]);
      }
      // items query
      return createQueryMock([mockRow]);
    }) as any);

    try {
      // 1. Test Manager caller
      const managerClient = createProcedureClient(listAuditLogs, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("manager"),
          store: mockStore,
        }),
      });

      const resManager = await managerClient({
        action: "order.refund",
        entityType: "order",
        actorId: "20000000-0000-4000-a000-000000000001",
        from: "2026-11-01",
        to: "2026-11-05",
        page: 1,
        pageSize: 50,
      });

      expect(resManager).toBeDefined();
      expect(resManager.total).toBe(1);
      expect(resManager.items).toHaveLength(1);
      expect(resManager.items[0].action).toBe("order.refund");
      expect(resManager.items[0].actorName).toBe("Alex Store Owner");
      expect(resManager.page).toBe(1);
      expect(resManager.pageSize).toBe(50);
      expect(resManager.totalPages).toBe(1);

      // 2. Test Owner caller with query string (q)
      const ownerClient = createProcedureClient(listAuditLogs, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff("owner"),
          store: mockStore,
        }),
      });

      const resOwner = await ownerClient({
        q: "Alex",
        page: 1,
        pageSize: 20,
      });

      expect(resOwner).toBeDefined();
      expect(resOwner.total).toBe(1);
      expect(resOwner.items).toHaveLength(1);
    } finally {
      selectMock.mockRestore();
    }
  });
});
