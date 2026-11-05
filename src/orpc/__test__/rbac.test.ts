import { createProcedureClient } from "@orpc/server";
import { describe, expect, it } from "vitest";

import {
  requireCatalogWrite,
  requireCustomerDirectory,
  requireFinancialView,
  requireModule,
} from "@/orpc/procedure.ts";
import {
  assertModule,
  canAccessCustomerDirectory,
  canAccessModule,
  canAccessSettings,
  canManageStoreFinancials,
  canMutateCatalog,
  canMutateDiscounts,
  canViewFinancials,
  ForbiddenError,
  MODULE_IDS,
  ROLE_MODULES,
  ROLE_PERMISSIONS,
  STAFF_ROLES,
} from "@/orpc/rbac.ts";
import { me } from "@/orpc/router/staff.ts";
import { StaffMeOutputSchema } from "@/orpc/schema.ts";

describe("canonical RBAC model (src/orpc/rbac.ts)", () => {
  it("defines exactly 4 staff roles and 10 modules matching BRD", () => {
    expect(STAFF_ROLES).toEqual([
      "owner",
      "manager",
      "fulfillment",
      "marketing",
    ]);
    expect(MODULE_IDS).toEqual([
      "dashboard",
      "orders",
      "products",
      "collections",
      "inventory",
      "customers",
      "discounts",
      "campaigns",
      "settings",
      "audit_logs",
    ]);
  });

  it("enforces canonical module counts: owner=10, manager=10, fulfillment=4, marketing=6", () => {
    expect(ROLE_MODULES.owner).toHaveLength(10);
    expect(ROLE_MODULES.manager).toHaveLength(10);
    expect(ROLE_MODULES.fulfillment).toHaveLength(4);
    expect(ROLE_MODULES.marketing).toHaveLength(6);
  });

  it("assigns exact accessible modules for fulfillment", () => {
    expect(ROLE_MODULES.fulfillment).toEqual([
      "dashboard",
      "orders",
      "products",
      "inventory",
    ]);
    expect(canAccessModule("fulfillment", "orders")).toBe(true);
    expect(canAccessModule("fulfillment", "products")).toBe(true);
    expect(canAccessModule("fulfillment", "inventory")).toBe(true);
    expect(canAccessModule("fulfillment", "dashboard")).toBe(true);

    expect(canAccessModule("fulfillment", "customers")).toBe(false);
    expect(canAccessModule("fulfillment", "settings")).toBe(false);
    expect(canAccessModule("fulfillment", "audit_logs")).toBe(false);
    expect(canAccessModule("fulfillment", "discounts")).toBe(false);
    expect(canAccessModule("fulfillment", "campaigns")).toBe(false);
    expect(canAccessModule("fulfillment", "collections")).toBe(false);
  });

  it("assigns exact accessible modules for marketing", () => {
    expect(ROLE_MODULES.marketing).toEqual([
      "dashboard",
      "products",
      "collections",
      "customers",
      "discounts",
      "campaigns",
    ]);
    expect(canAccessModule("marketing", "dashboard")).toBe(true);
    expect(canAccessModule("marketing", "products")).toBe(true);
    expect(canAccessModule("marketing", "collections")).toBe(true);
    expect(canAccessModule("marketing", "customers")).toBe(true);
    expect(canAccessModule("marketing", "discounts")).toBe(true);
    expect(canAccessModule("marketing", "campaigns")).toBe(true);

    expect(canAccessModule("marketing", "orders")).toBe(false);
    expect(canAccessModule("marketing", "inventory")).toBe(false);
    expect(canAccessModule("marketing", "settings")).toBe(false);
    expect(canAccessModule("marketing", "audit_logs")).toBe(false);
  });

  it("assertModule throws ForbiddenError on unauthorized access and succeeds on authorized access", () => {
    expect(() => assertModule("marketing", "settings")).toThrow(ForbiddenError);
    expect(() => assertModule("fulfillment", "customers")).toThrow(
      ForbiddenError,
    );
    expect(() => assertModule("owner", "settings")).not.toThrow();
    expect(() => assertModule("manager", "inventory")).not.toThrow();
  });

  it("checks specific capability helpers correctly", () => {
    // Catalog write: owner and manager only
    expect(canMutateCatalog("owner")).toBe(true);
    expect(canMutateCatalog("manager")).toBe(true);
    expect(canMutateCatalog("fulfillment")).toBe(false);
    expect(canMutateCatalog("marketing")).toBe(false);

    // Marketing permissions: collections:read is granted, collections:write is strictly denied (BRD §Role-to-Module)
    expect(ROLE_PERMISSIONS.marketing).toContain("collections:read");
    expect(ROLE_PERMISSIONS.marketing).not.toContain("collections:write");

    // Discounts write: owner, manager, marketing
    expect(canMutateDiscounts("owner")).toBe(true);
    expect(canMutateDiscounts("manager")).toBe(true);
    expect(canMutateDiscounts("marketing")).toBe(true);
    expect(canMutateDiscounts("fulfillment")).toBe(false);

    // Customer directory: owner, manager, marketing (fulfillment is order-scoped only)
    expect(canAccessCustomerDirectory("owner")).toBe(true);
    expect(canAccessCustomerDirectory("manager")).toBe(true);
    expect(canAccessCustomerDirectory("marketing")).toBe(true);
    expect(canAccessCustomerDirectory("fulfillment")).toBe(false);

    // Settings: owner (full) and manager (partial)
    expect(canAccessSettings("owner")).toBe(true);
    expect(canAccessSettings("manager")).toBe(true);
    expect(canAccessSettings("fulfillment")).toBe(false);
    expect(canAccessSettings("marketing")).toBe(false);

    // View store financials: owner and manager
    expect(canViewFinancials("owner")).toBe(true);
    expect(canViewFinancials("manager")).toBe(true);
    expect(canViewFinancials("fulfillment")).toBe(false);
    expect(canViewFinancials("marketing")).toBe(false);

    // Store financials: owner only
    expect(canManageStoreFinancials("owner")).toBe(true);
    expect(canManageStoreFinancials("manager")).toBe(false);
    expect(canManageStoreFinancials("fulfillment")).toBe(false);
    expect(canManageStoreFinancials("marketing")).toBe(false);
  });
});

describe("staff.me procedure & server-side RBAC guards", () => {
  const mockUser = {
    id: "a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d",
    email: "owner@filixer.uk",
    name: "Alex Store Owner",
    image: null,
  };

  const mockStore = {
    id: "11111111-2222-4333-8444-555555555555",
    name: "Filixer Flagship Store",
    contactEmail: "admin@filixer.uk",
    currency: "VND",
    locale: "vi-VN",
    timezone: "Asia/Ho_Chi_Minh",
    weightUnit: "kg",
    dimensionUnit: "cm",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const createMockStaff = (
    role: "owner" | "manager" | "fulfillment" | "marketing",
    status: "active" | "invited" | "suspended" = "active",
  ) => ({
    id: "99999999-8888-4777-8666-555555555555",
    userId: mockUser.id,
    storeId: mockStore.id,
    role,
    status,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  it("staff.me returns profile strictly matching StaffMeOutputSchema", async () => {
    const caller = createProcedureClient(me, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });

    const result = await caller();
    const validated = StaffMeOutputSchema.parse(result);
    expect(validated.user.email).toBe("owner@filixer.uk");
    expect(validated.staff.role).toBe("owner");
    expect(validated.store.currency).toBe("VND");
    expect(validated.accessibleModules).toHaveLength(10);
    expect(validated.permissions).toContain("*");
  });

  it("staff.me returns 4 accessible modules for fulfillment role", async () => {
    const caller = createProcedureClient(me, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    const result = await caller();
    expect(result.accessibleModules).toEqual([
      "dashboard",
      "orders",
      "products",
      "inventory",
    ]);
  });

  it("staff.me returns 6 accessible modules for marketing role", async () => {
    const caller = createProcedureClient(me, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    const result = await caller();
    expect(result.accessibleModules).toEqual([
      "dashboard",
      "products",
      "collections",
      "customers",
      "discounts",
      "campaigns",
    ]);
  });

  it("requireModule throws FORBIDDEN for unauthorized roles", async () => {
    const settingsProc = requireModule("settings").handler(async () => ({
      ok: true,
    }));

    const marketingCaller = createProcedureClient(settingsProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });

    await expect(marketingCaller()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const fulfillmentCaller = createProcedureClient(settingsProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });

    await expect(fulfillmentCaller()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const managerCaller = createProcedureClient(settingsProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("manager"),
        store: mockStore,
      }),
    });
    const managerRes = await managerCaller();
    expect(managerRes.ok).toBe(true);

    const ownerCaller = createProcedureClient(settingsProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });
    const ownerRes = await ownerCaller();
    expect(ownerRes.ok).toBe(true);
  });

  it("requireCatalogWrite throws FORBIDDEN for view-only roles", async () => {
    const updateProductProc = requireCatalogWrite.handler(async () => ({
      updated: true,
    }));

    const fulfillmentCaller = createProcedureClient(updateProductProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });
    await expect(fulfillmentCaller()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const marketingCaller = createProcedureClient(updateProductProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });
    await expect(marketingCaller()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const managerCaller = createProcedureClient(updateProductProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("manager"),
        store: mockStore,
      }),
    });
    const managerRes = await managerCaller();
    expect(managerRes.updated).toBe(true);
  });

  it("requireCustomerDirectory throws FORBIDDEN for order-scoped fulfillment role", async () => {
    const listCustomersProc = requireCustomerDirectory.handler(async () => ({
      customers: [],
    }));

    const fulfillmentCaller = createProcedureClient(listCustomersProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });
    await expect(fulfillmentCaller()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const marketingCaller = createProcedureClient(listCustomersProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });
    const marketingRes = await marketingCaller();
    expect(marketingRes.customers).toEqual([]);
  });

  it("requireFinancialView permits owner and manager, rejects fulfillment and marketing with FORBIDDEN", async () => {
    const viewFinancialsProc = requireFinancialView.handler(async () => ({
      financials: true,
    }));

    const fulfillmentCaller = createProcedureClient(viewFinancialsProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("fulfillment"),
        store: mockStore,
      }),
    });
    await expect(fulfillmentCaller()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Role 'fulfillment' is not authorized to view store financials",
    });

    const marketingCaller = createProcedureClient(viewFinancialsProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing"),
        store: mockStore,
      }),
    });
    await expect(marketingCaller()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Role 'marketing' is not authorized to view store financials",
    });

    const managerCaller = createProcedureClient(viewFinancialsProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("manager"),
        store: mockStore,
      }),
    });
    const managerRes = await managerCaller();
    expect(managerRes.financials).toBe(true);

    const ownerCaller = createProcedureClient(viewFinancialsProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      }),
    });
    const ownerRes = await ownerCaller();
    expect(ownerRes.financials).toBe(true);
  });

  it("staffProcedure throws FORBIDDEN when staff status is suspended", async () => {
    const testProc = requireModule("dashboard").handler(async () => ({
      ok: true,
    }));

    const suspendedCaller = createProcedureClient(testProc, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("owner", "suspended"),
        store: mockStore,
      }),
    });

    await expect(suspendedCaller()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Staff account is suspended",
    });
  });
});
