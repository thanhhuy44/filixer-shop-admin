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
  CreateCustomerAddressInputSchema,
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

describe("createCustomer requires at least one identifier (TASK-15.9)", () => {
  const ownerContext = () => ({
    user: mockUser,
    staff: createMockStaff("owner"),
    store: mockStore,
  });

  // Every one of these used to reach the insert and create a row nobody could
  // find again; the schema only enforced `max()`, so blank payloads passed.
  // `{ email: "" }` is caught by the format check before the cross-field rule
  // can speak, which is the better message for that case — hence the per-case
  // expectation of which field the issue is attributed to.
  it.each([
    ["an empty payload", {}, ["firstName"], /at least one/i],
    [
      "a whitespace-only first name",
      { firstName: "   " },
      ["firstName"],
      /at least one/i,
    ],
    [
      "a whitespace-only last name",
      { lastName: "\t \n" },
      ["firstName"],
      /at least one/i,
    ],
    ["an empty email", { email: "" }, ["email"], /invalid email/i],
    [
      "every identifier explicitly null",
      { firstName: null, lastName: null, email: null, phone: null },
      ["firstName"],
      /at least one/i,
    ],
    [
      "only tags and a note",
      { tags: ["VIP"], note: "walk-in on Sundays" },
      ["firstName"],
      /at least one/i,
    ],
  ])("rejects %s", (_label, payload, expectedPath, expectedMessage) => {
    const parsed = CreateCustomerInputSchema.safeParse(payload);

    expect(parsed.success).toBe(false);
    if (parsed.success) return;

    const [issue] = parsed.error.issues;
    expect(issue.path).toEqual(expectedPath);
    expect(issue.message).toMatch(expectedMessage);
  });

  // The rule is "at least one", not "all" — each identifier on its own is a
  // legitimate customer (walk-in with a phone, online with an email only).
  it.each([
    ["a first name", { firstName: "An" }],
    ["a last name", { lastName: "Nguyễn" }],
    ["an email", { email: "an@example.com" }],
    ["a phone", { phone: "0901234567" }],
  ])("still accepts a payload with only %s", (_label, payload) => {
    expect(CreateCustomerInputSchema.safeParse(payload).success).toBe(true);
  });

  it("trims identifiers so padding alone never satisfies the rule", () => {
    const parsed = CreateCustomerInputSchema.parse({
      firstName: "  An  ",
      email: "  an@example.com  ",
    });

    expect(parsed.firstName).toBe("An");
    expect(parsed.email).toBe("an@example.com");
  });

  it("returns BAD_REQUEST and never opens a transaction for an empty payload", async () => {
    const client = createProcedureClient(createCustomer, {
      context: ownerContext,
    });
    const transactionSpy = vi.spyOn(db, "transaction");
    const insertSpy = vi.spyOn(db, "insert");

    await expect(client({})).rejects.toMatchObject({ code: "BAD_REQUEST" });

    expect(transactionSpy).not.toHaveBeenCalled();
    expect(insertSpy).not.toHaveBeenCalled();

    transactionSpy.mockRestore();
    insertSpy.mockRestore();
  });
});

describe("customer write paths trim at the schema boundary (TASK-15.14)", () => {
  // `.min(1)` alone counts "   " as a three-character value, so a blank street
  // line used to be accepted and padded values were stored verbatim.
  it.each([
    [
      "a whitespace-only street line",
      { addressLine1: "   ", city: "HCM" },
      ["addressLine1"],
    ],
    [
      "a whitespace-only city",
      { addressLine1: "1 Lê Lợi", city: "  " },
      ["city"],
    ],
  ])("rejects %s", (_label, payload, expectedPath) => {
    const parsed = CreateCustomerAddressInputSchema.safeParse(payload);

    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.issues[0].path).toEqual(expectedPath);
  });

  it("trims every address field and defaults the country", () => {
    const parsed = CreateCustomerAddressInputSchema.parse({
      firstName: "  An  ",
      lastName: "  Nguyễn  ",
      company: "  Filixer  ",
      addressLine1: "  123 Lê Lợi  ",
      addressLine2: "  Tầng 2  ",
      city: "  HCM  ",
      province: "  ",
      postalCode: "  70000  ",
      phone: "  0901234567  ",
    });

    expect(parsed).toMatchObject({
      firstName: "An",
      lastName: "Nguyễn",
      company: "Filixer",
      addressLine1: "123 Lê Lợi",
      addressLine2: "Tầng 2",
      city: "HCM",
      province: "",
      country: "VN",
      postalCode: "70000",
      phone: "0901234567",
    });
  });

  it("trims update identifiers but leaves the last-identifier rule to the handler", () => {
    const id = "70000000-0000-4000-a000-000000000001";

    const parsed = UpdateCustomerInputSchema.parse({
      id,
      firstName: "  Nguyễn  ",
      email: "  an@example.com  ",
      phone: "  0901234567  ",
    });
    expect(parsed).toMatchObject({
      firstName: "Nguyễn",
      email: "an@example.com",
      phone: "0901234567",
    });

    // Deliberately accepted here: whether clearing a name is legal depends on
    // the stored row, so `updateCustomer` decides after loading the customer.
    expect(
      UpdateCustomerInputSchema.parse({ id, firstName: "   " }).firstName,
    ).toBe("");
  });
});
