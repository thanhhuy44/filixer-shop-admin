/**
 * Role-Based Access Control (RBAC) canonical model — BRD §Role-to-Module Navigation.
 *
 * PURE DATA + PURE FUNCTIONS ONLY:
 * - NO imports from `db`, `serverEnv`, `@orpc/server`, or `auth`.
 * - Safe for client bundle import by `src/features/shell/nav.ts`.
 */

export const STAFF_ROLES = [
  "owner",
  "manager",
  "fulfillment",
  "marketing",
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const MODULE_IDS = [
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
] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

export const ROLE_MODULES: Record<StaffRole, readonly ModuleId[]> = {
  owner: MODULE_IDS,
  manager: MODULE_IDS,
  fulfillment: ["dashboard", "orders", "products", "inventory"],
  marketing: [
    "dashboard",
    "products",
    "collections",
    "customers",
    "discounts",
    "campaigns",
  ],
};

/**
 * Permission strings per role. `*` is the owner wildcard.
 *
 * `settings:partial` (manager) covers **non-financial** store settings only —
 * name, timezone, locales and the like. Payment methods and gateway credentials
 * are store-financial data and are therefore **owner-only** on the server
 * (`canManageStoreFinancials`, enforced by `requireStoreFinancialsWrite`).
 * Decision: BA, 2026-11-12, TASK-15.10 (QC BUG-05) — recorded here so the
 * permission table and the guard cannot drift apart.
 */
export const ROLE_PERMISSIONS: Record<StaffRole, readonly string[]> = {
  owner: ["*"],
  manager: [
    "dashboard:read",
    "orders:read",
    "orders:write",
    "products:read",
    "products:write",
    "collections:read",
    "collections:write",
    "inventory:read",
    "inventory:write",
    "customers:read",
    "customers:write",
    "discounts:read",
    "discounts:write",
    "campaigns:read",
    "campaigns:write",
    "settings:partial",
    "audit_logs:read",
  ],
  fulfillment: [
    "dashboard:read",
    "orders:read",
    "orders:write",
    "products:read",
    "inventory:read",
    "inventory:write",
  ],
  marketing: [
    "dashboard:read",
    "products:read",
    "collections:read",
    "customers:read",
    "customers:write",
    "discounts:read",
    "discounts:write",
    "campaigns:read",
    "campaigns:write",
  ],
};

export const canAccessModule = (role: StaffRole, module: ModuleId): boolean =>
  ROLE_MODULES[role].includes(module);

export const canMutateCatalog = (role: StaffRole): boolean =>
  role === "owner" || role === "manager";

export const canManageOrders = (role: StaffRole): boolean =>
  role === "owner" || role === "manager";

export const canMutateInventory = (role: StaffRole): boolean =>
  role === "owner" || role === "manager" || role === "fulfillment";

export const canAccessCustomerDirectory = (role: StaffRole): boolean =>
  role === "owner" || role === "manager" || role === "marketing";

export const canMutateDiscounts = (role: StaffRole): boolean =>
  role === "owner" || role === "manager" || role === "marketing";

export const canAccessSettings = (role: StaffRole): boolean =>
  role === "owner" || role === "manager";

export const canViewFinancials = (role: StaffRole): boolean =>
  role === "owner" || role === "manager";

/**
 * Owner-only: payment methods and gateway credentials (TASK-15.10). Note the
 * deliberate gap with `canViewFinancials`, which also admits a manager — viewing
 * the configuration is fine, changing the surface that holds credentials is not.
 */
export const canManageStoreFinancials = (role: StaffRole): boolean =>
  role === "owner";

export const getAccessibleModules = (role: StaffRole): readonly ModuleId[] =>
  ROLE_MODULES[role];

export const getRolePermissions = (role: StaffRole): readonly string[] =>
  ROLE_PERMISSIONS[role];

export class ForbiddenError extends Error {
  readonly code = "FORBIDDEN";

  constructor(message = "Access denied") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export const assertModule = (role: StaffRole, module: ModuleId): void => {
  if (!canAccessModule(role, module)) {
    throw new ForbiddenError(
      `Role '${role}' is not authorized to access module '${module}'`,
    );
  }
};
