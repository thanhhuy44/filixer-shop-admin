import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  addCustomerAddress,
  addCustomerNote,
  createCustomer,
  getCustomerDetail,
  listCustomers,
  updateCustomer,
} from "@/orpc/router/customers.ts";
import {
  CreateCustomerInputSchema,
  ListCustomersInputSchema,
  UpdateCustomerInputSchema,
} from "@/orpc/schema/customer.ts";

const mockUser: AuthenticatedUser = {
  id: "00000000-0000-4000-a000-000000000001",
  email: "staff@filixer.uk",
  name: "Staff Member",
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

describe("Customer Schemas Validation (TASK-5.1)", () => {
  it("validates ListCustomersInputSchema defaults", () => {
    const parsed = ListCustomersInputSchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(50);
  });

  it("validates tags deduplication and limits on CreateCustomerInputSchema", () => {
    const duplicateTags = CreateCustomerInputSchema.safeParse({
      firstName: "An",
      lastName: "Nguyen",
      email: "an@example.com",
      tags: ["VIP", "vip"],
    });
    expect(duplicateTags.success).toBe(false);

    const valid = CreateCustomerInputSchema.safeParse({
      firstName: "An",
      lastName: "Nguyen",
      email: "an@example.com",
      tags: ["VIP", "wholesale"],
    });
    expect(valid.success).toBe(true);
  });

  it("allows nullable email on CreateCustomerInputSchema", () => {
    const withoutEmail = CreateCustomerInputSchema.safeParse({
      firstName: "Binh",
      phone: "0901234567",
    });
    expect(withoutEmail.success).toBe(true);
  });

  it("validates UpdateCustomerInputSchema requires uuid id", () => {
    const invalidId = UpdateCustomerInputSchema.safeParse({
      id: "not-a-uuid",
      firstName: "Updated",
    });
    expect(invalidId.success).toBe(false);

    const valid = UpdateCustomerInputSchema.safeParse({
      id: "70000000-0000-4000-a000-000000000001",
      firstName: "Updated",
    });
    expect(valid.success).toBe(true);
  });
});

describe("RBAC Permissions on Customer Procedures (TASK-5.1)", () => {
  it("allows marketing role to access customer directory", async () => {
    const client = createProcedureClient(listCustomers, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [{ total: 0 }],
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: () => ({
                offset: async () => [],
              }),
            }),
          }),
        }),
      } as any);

    const res = await client({});
    expect(res.items).toEqual([]);
    selectSpy.mockRestore();
  });

  it("forbids fulfillment role from accessing customer directory across all 6 procedures", async () => {
    const context = () => ({
      user: mockUser,
      staff: createMockStaff("fulfillment"),
      store: mockStore,
    });

    const clientList = createProcedureClient(listCustomers, { context });
    const clientGet = createProcedureClient(getCustomerDetail, { context });
    const clientCreate = createProcedureClient(createCustomer, { context });
    const clientUpdate = createProcedureClient(updateCustomer, { context });
    const clientAddAddr = createProcedureClient(addCustomerAddress, {
      context,
    });
    const clientAddNote = createProcedureClient(addCustomerNote, { context });

    const expectedError = {
      code: "FORBIDDEN",
      message: expect.stringContaining(
        "customer access is limited to order context only",
      ),
    };

    await expect(clientList({})).rejects.toMatchObject(expectedError);
    await expect(
      clientGet({ id: "90000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject(expectedError);
    await expect(clientCreate({ firstName: "Test" })).rejects.toMatchObject(
      expectedError,
    );
    await expect(
      clientUpdate({ id: "90000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject(expectedError);
    await expect(
      clientAddAddr({
        customerId: "90000000-0000-4000-a000-000000000001",
        addressLine1: "123 St",
        city: "HCM",
      }),
    ).rejects.toMatchObject(expectedError);
    await expect(
      clientAddNote({
        customerId: "90000000-0000-4000-a000-000000000001",
        body: "Note",
      }),
    ).rejects.toMatchObject(expectedError);
  });
});

describe("Customer CRUD Procedures (TASK-5.1)", () => {
  it("listCustomers returns formatted items with totalOrders=0 and totalSpent=0.00", async () => {
    const client = createProcedureClient(listCustomers, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockCustomer = {
      id: "70000000-0000-4000-a000-000000000001",
      firstName: "Chi",
      lastName: "Tran",
      email: "chi.tran@example.com",
      phone: "0912345678",
      tags: ["retail"],
      createdAt: new Date("2026-02-01T00:00:00Z"),
      updatedAt: new Date("2026-02-01T00:00:00Z"),
    };

    const mockAddress = {
      id: "80000000-0000-4000-a000-000000000001",
      customerId: mockCustomer.id,
      firstName: "Chi",
      lastName: "Tran",
      company: null,
      addressLine1: "456 Le Duan",
      addressLine2: null,
      city: "Da Nang",
      province: "Da Nang",
      country: "VN",
      postalCode: null,
      phone: "0912345678",
      isDefault: true,
      createdAt: new Date("2026-02-01T00:00:00Z"),
      updatedAt: new Date("2026-02-01T00:00:00Z"),
    };

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [{ total: 1 }],
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: () => ({
                offset: async () => [mockCustomer],
              }),
            }),
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [mockAddress],
        }),
      } as any);

    const res = await client({ q: "Chi" });
    expect(res.total).toBe(1);
    expect(res.items).toHaveLength(1);
    const item = res.items[0];
    expect(item.firstName).toBe("Chi");
    expect(item.totalOrders).toBe(0);
    expect(item.totalSpent).toBe("0.00");
    expect(item.defaultAddress?.addressLine1).toBe("456 Le Duan");

    selectSpy.mockRestore();
  });

  it("createCustomer maps 23505 unique email error to CONFLICT", async () => {
    const client = createProcedureClient(createCustomer, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const txSpy = vi.spyOn(db, "transaction").mockImplementation(async () => {
      const err = new Error("Failed query");
      (err as any).cause = {
        code: "23505",
        constraint: "customers_email_lower_unique",
      };
      throw err;
    });

    await expect(
      client({
        firstName: "Dung",
        email: "dung@example.com",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "A customer with this email already exists",
      data: { field: "email" },
    });

    txSpy.mockRestore();
  });

  it("createCustomer re-throws non-whitelisted database errors", async () => {
    const client = createProcedureClient(createCustomer, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const txSpy = vi.spyOn(db, "transaction").mockImplementation(async () => {
      const err = new Error("Foreign key violation");
      (err as any).cause = {
        code: "23503",
        constraint: "customers_store_id_fk",
      };
      throw err;
    });

    await expect(
      client({
        firstName: "Dung",
        email: "dung@example.com",
      }),
    ).rejects.toThrow("Foreign key violation");

    txSpy.mockRestore();
  });

  it("getCustomerDetail rejects with NOT_FOUND when customer does not exist", async () => {
    const client = createProcedureClient(getCustomerDetail, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const findSpy = vi
      .spyOn(db.query.customers, "findFirst")
      .mockResolvedValueOnce(undefined);

    await expect(
      client({ id: "90000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    findSpy.mockRestore();
  });

  it("addCustomerNote appends staff note and returns record", async () => {
    const client = createProcedureClient(addCustomerNote, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const mockCustomer = { id: "70000000-0000-4000-a000-000000000001" };
    const mockNote = {
      id: "60000000-0000-4000-a000-000000000001",
      customerId: mockCustomer.id,
      staffId: mockUser.id,
      body: "Customer requested priority delivery",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const findSpy = vi
      .spyOn(db.query.customers, "findFirst")
      .mockResolvedValueOnce(mockCustomer as any);

    const insertSpy = vi.spyOn(db, "insert").mockReturnValueOnce({
      values: () => ({
        returning: async () => [mockNote],
      }),
    } as any);

    const res = await client({
      customerId: mockCustomer.id,
      body: "Customer requested priority delivery",
    });

    expect(res.body).toBe("Customer requested priority delivery");
    expect(res.staffId).toBe(mockUser.id);
    expect(res.staffName).toBe(mockUser.name);

    findSpy.mockRestore();
    insertSpy.mockRestore();
  });
});
