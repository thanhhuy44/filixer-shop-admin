/**
 * Sidebar information architecture — spec §3.1.
 *
 * Pure data + pure functions only: no React, no router, no i18n runtime. The
 * shell components consume `visibleSectionsFor(role)` and resolve `labelKey`
 * through whatever translation layer the project settles on, so this module
 * stays testable without a DOM and unchanged when the i18n runtime lands.
 *
 * Role visibility follows BA's matrix in .claude/specs/shop-admin-brd.md §3
 * (Role-to-Module Navigation), which is the contract for `staff.me`. Only
 * `roles` arrays encode it: capability levels (read-only product access for
 * fulfillment/marketing, partial settings tabs for manager) are a separate
 * concern and are NOT modelled here yet.
 */
import type { ModuleId, StaffRole } from "@/orpc/rbac";
import { STAFF_ROLES as RBAC_STAFF_ROLES, ROLE_MODULES } from "@/orpc/rbac";

export type { StaffRole };

/**
 * Role visibility is **not** encoded here: it comes from the canonical
 * `ROLE_MODULES` map in `src/orpc/rbac.ts` (pure, zero imports), so the sidebar
 * and the server guards read one source of truth.
 */
const rolesFor = (moduleId: ModuleId): readonly StaffRole[] =>
  RBAC_STAFF_ROLES.filter((role) => ROLE_MODULES[role].includes(moduleId));

/** Every module URL the sidebar can point at; keeps `<Link to>` type-safe. */
export type NavPath =
  | "/admin"
  | "/admin/orders"
  | "/admin/products"
  | "/admin/collections"
  | "/admin/inventory"
  | "/admin/customers"
  | "/admin/discounts"
  | "/admin/campaigns"
  | "/admin/settings"
  | "/admin/audit-logs";

export interface NavItem {
  readonly id: string;
  readonly path: NavPath;
  /** i18n key, resolved by the shell; never a literal label here. */
  readonly labelKey: string;
  readonly roles: readonly StaffRole[];
}

export interface NavSection {
  readonly id: string;
  readonly labelKey: string;
  readonly items: readonly NavItem[];
}

export const STAFF_ROLES: readonly StaffRole[] = RBAC_STAFF_ROLES;

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    id: "overview",
    labelKey: "nav.section.overview",
    items: [
      {
        id: "dashboard",
        path: "/admin",
        labelKey: "nav.dashboard",
        roles: rolesFor("dashboard"),
      },
    ],
  },
  {
    id: "commerce",
    labelKey: "nav.section.commerce",
    items: [
      {
        id: "orders",
        path: "/admin/orders",
        labelKey: "nav.orders",
        roles: rolesFor("orders"),
      },
      {
        id: "products",
        path: "/admin/products",
        labelKey: "nav.products",
        roles: rolesFor("products"),
      },
      {
        id: "collections",
        path: "/admin/collections",
        labelKey: "nav.collections",
        roles: rolesFor("collections"),
      },
      {
        id: "inventory",
        path: "/admin/inventory",
        labelKey: "nav.inventory",
        roles: rolesFor("inventory"),
      },
      {
        id: "customers",
        path: "/admin/customers",
        labelKey: "nav.customers",
        roles: rolesFor("customers"),
      },
    ],
  },
  {
    id: "marketing",
    labelKey: "nav.section.marketing",
    items: [
      {
        id: "discounts",
        path: "/admin/discounts",
        labelKey: "nav.discounts",
        roles: rolesFor("discounts"),
      },
      {
        id: "campaigns",
        path: "/admin/campaigns",
        labelKey: "nav.campaigns",
        roles: rolesFor("campaigns"),
      },
    ],
  },
  {
    id: "system",
    labelKey: "nav.section.system",
    items: [
      {
        id: "settings",
        path: "/admin/settings",
        labelKey: "nav.settings",
        roles: rolesFor("settings"),
      },
      {
        id: "audit_logs",
        path: "/admin/audit-logs",
        labelKey: "nav.audit_logs",
        roles: rolesFor("audit_logs"),
      },
    ],
  },
];

const ALL_ITEMS: readonly NavItem[] = NAV_SECTIONS.flatMap(
  (section) => section.items,
);

export const canSeeItem = (item: NavItem, role: StaffRole): boolean =>
  item.roles.includes(role);

/**
 * Sections visible to `role`, with empty sections dropped so the sidebar never
 * renders a heading with nothing under it.
 */
export const visibleSectionsFor = (role: StaffRole): readonly NavSection[] =>
  NAV_SECTIONS.map((section): NavSection => ({
    ...section,
    items: section.items.filter((item) => canSeeItem(item, role)),
  })).filter((section) => section.items.length > 0);

export const visibleItemsFor = (role: StaffRole): readonly NavItem[] =>
  visibleSectionsFor(role).flatMap((section) => section.items);

export const findNavItem = (path: string): NavItem | undefined =>
  ALL_ITEMS.find((item) => item.path === path);

export const navModuleCount = (): number => ALL_ITEMS.length;

/**
 * A module is active when the current path is its own path or a descendant.
 * `/admin` (dashboard) is exact-only, otherwise it would light up everywhere.
 */
export const isActivePath = (
  itemPath: NavPath,
  currentPath: string,
): boolean =>
  itemPath === "/admin"
    ? currentPath === itemPath
    : currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);

/** Deepest nav item matching a path (`/admin/products/42` -> `/admin/products`). */
export const moduleForPath = (pathname: string): NavItem | undefined =>
  [...ALL_ITEMS]
    .sort((left, right) => right.path.length - left.path.length)
    .find((item) => isActivePath(item.path, pathname));

/**
 * Whether a role may open a path. Paths outside the admin tree are not owned by
 * the shell, so they are allowed here (their own route guards decide).
 */
export const canOpenPath = (role: StaffRole, pathname: string): boolean => {
  const item = moduleForPath(pathname);

  return item ? canSeeItem(item, role) : true;
};
